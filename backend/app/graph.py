from __future__ import annotations

import json
import re
import time
from collections import defaultdict
from typing import Any, TypedDict

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from langgraph.graph import END, START, StateGraph
from tavily import TavilyClient

from app.config import get_settings
from app.metrics import latency_tracker
from app.supabase_client import get_supabase_client

MAX_ISSUES = 4
MAX_CRAG_RETRIES = 2
TAVILY_MAX_RESULTS = 4


class AnalysisState(TypedDict, total=False):
    product_id: str
    product_name: str
    product_category: str
    reviews: list[dict[str, Any]]
    issues: list[dict[str, Any]]
    evidence: list[dict[str, Any]]
    verified_evidence: list[dict[str, Any]]
    crag_summary: dict[str, int]
    designer_report: str
    user_summary: str
    node_timings_ms: dict[str, float]


def _get_llm(temperature: float = 0.2) -> ChatGroq:
    settings = get_settings()
    if not settings.groq_api_key:
        raise RuntimeError("Missing GROQ_API_KEY in backend/.env")
    return ChatGroq(
        api_key=settings.groq_api_key,
        model=settings.groq_model,
        temperature=temperature,
    )


def _get_tavily() -> TavilyClient:
    settings = get_settings()
    if not settings.tavily_api_key:
        raise RuntimeError("Missing TAVILY_API_KEY in backend/.env")
    return TavilyClient(api_key=settings.tavily_api_key)


def _extract_json(text: str) -> Any:
    """Safely parse JSON from LLM output, stripping markdown code fences if present."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        obj_match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", cleaned)
        if obj_match:
            return json.loads(obj_match.group(1))
        raise


def _normalize_grade(raw: str) -> str:
    lowered = (raw or "").strip().lower()
    if "correct" in lowered and "incorrect" not in lowered:
        return "Correct"
    if "ambiguous" in lowered:
        return "Ambiguous"
    return "Incorrect"


def _normalize_severity(raw: str) -> str:
    lowered = (raw or "").strip().lower()
    if lowered in {"low", "medium", "high", "critical"}:
        return lowered
    return "medium"


def _fallback_issues_from_reviews(
    product_name: str, reviews: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Deterministic fallback grouping by quick_tag when LLM JSON parsing fails."""
    grouped: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"frequency": 0, "weighted_score": 0, "quotes": []}
    )
    for review in reviews:
        tag = (review.get("quick_tag") or "General Design").strip()
        same_feel = int(review.get("same_feel_count") or 0)
        entry = grouped[tag]
        entry["frequency"] += 1
        entry["weighted_score"] += 1 + same_feel
        if len(entry["quotes"]) < 2 and review.get("issue_text"):
            entry["quotes"].append(review["issue_text"])

    ranked = sorted(
        grouped.items(), key=lambda item: item[1]["weighted_score"], reverse=True
    )[:MAX_ISSUES]

    results: list[dict[str, Any]] = []
    for tag, stats in ranked:
        score = stats["weighted_score"]
        severity = (
            "critical" if score >= 20 else "high" if score >= 10 else "medium" if score >= 4 else "low"
        )
        results.append(
            {
                "label": f"{tag} issue",
                "severity": severity,
                "frequency": stats["frequency"],
                "weighted_score": score,
                "rationale": "; ".join(stats["quotes"]),
                "search_query": f"{product_name} industrial design fix {tag.lower()} engineering solution",
            }
        )
    return results


# -----------------------------------------------------------------------------
# Node 1: review_analyst
# -----------------------------------------------------------------------------
def review_analyst_node(state: AnalysisState) -> dict[str, Any]:
    start = time.perf_counter()
    product_id = state["product_id"]
    supabase = get_supabase_client()

    product_resp = (
        supabase.table("products")
        .select("id, name, category")
        .eq("id", product_id)
        .limit(1)
        .execute()
    )
    if not product_resp.data:
        raise ValueError(f"Product not found for id={product_id}")

    product = product_resp.data[0]
    product_name = product.get("name", "Product")
    product_category = product.get("category", "General")

    reviews_resp = (
        supabase.table("review_posts")
        .select("id, issue_text, quick_tag, same_feel_count, photo_url, created_at")
        .eq("product_id", product_id)
        .order("same_feel_count", desc=True)
        .execute()
    )
    reviews = reviews_resp.data or []

    if not reviews:
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        latency_tracker.record_node("review_analyst", duration_ms)
        timings = dict(state.get("node_timings_ms") or {})
        timings["review_analyst"] = duration_ms
        return {
            "product_name": product_name,
            "product_category": product_category,
            "reviews": [],
            "issues": [],
            "node_timings_ms": timings,
        }

    formatted_reviews = []
    for idx, r in enumerate(reviews, start=1):
        same_feel = int(r.get("same_feel_count") or 0)
        weight = 1 + same_feel
        formatted_reviews.append(
            f"{idx}. [tag={r.get('quick_tag') or 'General'} | same_feel_count={same_feel} | weight={weight}] "
            f"{r.get('issue_text', '').strip()}"
        )

    llm = _get_llm(temperature=0.1)
    system_prompt = (
        "You are a senior product quality and industrial design analyst. "
        "Cluster customer complaints into distinct, actionable physical design issues, "
        "weighted heavily by each complaint's weight (1 + same_feel_count). "
        "Return ONLY valid JSON with key 'issues' containing up to 4 items ranked by "
        "weighted impact. Each item must have: "
        "label (short concrete name, e.g. 'Silicone Grip Slip When Wet'), "
        "severity ('low' | 'medium' | 'high' | 'critical'), "
        "frequency (integer count of matching reviews), "
        "weighted_score (integer sum of weights for matching reviews), "
        "rationale (1 concise sentence summarizing why it matters), "
        "search_query (specific industrial design / engineering search query to find real fixes)."
    )
    user_prompt = (
        f"Product: {product_name} (Category: {product_category})\n"
        f"Total review posts: {len(reviews)}\n\n"
        "Reviews (sorted by weight):\n" + "\n".join(formatted_reviews)
    )

    try:
        response = llm.invoke(
            [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
        )
        parsed = _extract_json(str(response.content))
        raw_issues = parsed.get("issues", []) if isinstance(parsed, dict) else parsed
        issues: list[dict[str, Any]] = []
        for item in raw_issues[:MAX_ISSUES]:
            if not isinstance(item, dict) or not item.get("label"):
                continue
            issues.append(
                {
                    "label": str(item["label"]).strip(),
                    "severity": _normalize_severity(str(item.get("severity", "medium"))),
                    "frequency": max(1, int(item.get("frequency", 1))),
                    "weighted_score": max(1, int(item.get("weighted_score", 1))),
                    "rationale": str(item.get("rationale", "")).strip(),
                    "search_query": str(
                        item.get("search_query")
                        or f"{product_name} {item['label']} industrial design fix"
                    ).strip(),
                }
            )
        if not issues:
            issues = _fallback_issues_from_reviews(product_name, reviews)
    except Exception:
        issues = _fallback_issues_from_reviews(product_name, reviews)

    issues.sort(key=lambda i: i.get("weighted_score", 0), reverse=True)

    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    latency_tracker.record_node("review_analyst", duration_ms)
    timings = dict(state.get("node_timings_ms") or {})
    timings["review_analyst"] = duration_ms

    return {
        "product_name": product_name,
        "product_category": product_category,
        "reviews": reviews,
        "issues": issues,
        "node_timings_ms": timings,
    }


# -----------------------------------------------------------------------------
# Node 2: design_research (Tavily + CRAG grading + up to 2 query rewrites)
# -----------------------------------------------------------------------------
def _grade_results_crag(
    llm: ChatGroq,
    product_name: str,
    issue_label: str,
    query: str,
    results: list[dict[str, Any]],
) -> list[dict[str, str]]:
    if not results:
        return []

    items_text = []
    for i, r in enumerate(results):
        items_text.append(
            f"[{i}] Title: {r.get('title', '')}\n"
            f"URL: {r.get('url', '')}\n"
            f"Snippet: {(r.get('content') or '')[:500]}"
        )

    system_prompt = (
        "You are a strict Corrective RAG (CRAG) grader evaluating search results "
        "for industrial design engineering fixes.\n"
        "Grade each result strictly as:\n"
        "- 'Correct': Contains actionable industrial design, material, ergonomics, "
        "tolerance, sealing, or manufacturing fix relevant to the issue.\n"
        "- 'Ambiguous': Partially related or general guidance, not clearly a direct fix.\n"
        "- 'Incorrect': Off-topic, purely marketing/sales, unrelated product, or no fix.\n"
        "Return ONLY valid JSON: {\"grades\": [{\"index\": 0, \"grade\": \"Correct\", \"reason\": \"...\"}]}"
    )
    user_prompt = (
        f"Product: {product_name}\n"
        f"Issue: {issue_label}\n"
        f"Query: {query}\n\n"
        "Results:\n" + "\n\n".join(items_text)
    )

    try:
        resp = llm.invoke(
            [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
        )
        parsed = _extract_json(str(resp.content))
        grade_list = parsed.get("grades", []) if isinstance(parsed, dict) else []
        by_idx = {
            int(g["index"]): {
                "grade": _normalize_grade(str(g.get("grade", "Incorrect"))),
                "reason": str(g.get("reason", "")).strip(),
            }
            for g in grade_list
            if isinstance(g, dict) and "index" in g
        }
    except Exception:
        by_idx = {}

    graded = []
    for i, r in enumerate(results):
        meta = by_idx.get(i, {"grade": "Ambiguous", "reason": "Automatic fallback grade."})
        graded.append(
            {
                "url": str(r.get("url", "")).strip(),
                "title": str(r.get("title", "")).strip(),
                "snippet": str(r.get("content", "")).strip()[:600],
                "crag_grade": meta["grade"],
                "grade_reason": meta["reason"],
            }
        )
    return graded


def _rewrite_query(
    llm: ChatGroq,
    product_name: str,
    issue_label: str,
    previous_query: str,
    attempt: int,
) -> str:
    system_prompt = (
        "Rewrite the search query to find authoritative industrial design, materials "
        "engineering, DFM, or ergonomics fixes for the physical product defect. "
        "Return ONLY the rewritten search query string, no quotes or commentary."
    )
    user_prompt = (
        f"Product: {product_name}\n"
        f"Issue: {issue_label}\n"
        f"Previous query that returned poor results (attempt {attempt}): {previous_query}\n"
        "Focus on technical terms like elastomer hardness, knurling, gasket compression, "
        "wall thickness, draft angle, tolerance, or ergonomic grip geometry."
    )
    try:
        resp = llm.invoke(
            [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
        )
        rewritten = str(resp.content).strip().strip('"').strip("'")
        return rewritten or f"{issue_label} DFM material ergonomics fix"
    except Exception:
        return f"{issue_label} industrial design engineering material solution"


def design_research_node(state: AnalysisState) -> dict[str, Any]:
    start = time.perf_counter()
    product_name = state.get("product_name", "Product")
    issues = state.get("issues") or []

    if not issues:
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        latency_tracker.record_node("design_research", duration_ms)
        timings = dict(state.get("node_timings_ms") or {})
        timings["design_research"] = duration_ms
        return {
            "evidence": [],
            "verified_evidence": [],
            "crag_summary": {"Correct": 0, "Ambiguous": 0, "Incorrect": 0},
            "node_timings_ms": timings,
        }

    llm = _get_llm(temperature=0.0)
    tavily = _get_tavily()

    all_evidence: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    grade_counts = {"Correct": 0, "Ambiguous": 0, "Incorrect": 0}

    for issue in issues:
        issue_label = issue["label"]
        query = issue.get("search_query") or f"{product_name} {issue_label} design fix"
        issue_has_correct = False

        for attempt in range(MAX_CRAG_RETRIES + 1):
            try:
                search_resp = tavily.search(
                    query=query,
                    search_depth="basic",
                    max_results=TAVILY_MAX_RESULTS,
                )
                raw_results = search_resp.get("results", []) if isinstance(search_resp, dict) else []
            except Exception:
                raw_results = []

            graded_results = _grade_results_crag(
                llm, product_name, issue_label, query, raw_results
            )

            for item in graded_results:
                url = item["url"]
                if not url or url in seen_urls:
                    continue
                seen_urls.add(url)
                grade = item["crag_grade"]
                grade_counts[grade] = grade_counts.get(grade, 0) + 1
                all_evidence.append(
                    {
                        "issue_label": issue_label,
                        "url": url,
                        "title": item["title"],
                        "snippet": item["snippet"],
                        "crag_grade": grade,
                        "grade_reason": item["grade_reason"],
                        "attempt": attempt,
                    }
                )
                if grade == "Correct":
                    issue_has_correct = True

            # Retry with rewritten query if no Correct result yet and retries remain.
            if issue_has_correct or attempt >= MAX_CRAG_RETRIES:
                break

            query = _rewrite_query(llm, product_name, issue_label, query, attempt + 1)

    verified = [e for e in all_evidence if e["crag_grade"] == "Correct"]
    if not verified:
        # Never include 'Incorrect' sources; only fall back to 'Ambiguous' if zero 'Correct'.
        verified = [e for e in all_evidence if e["crag_grade"] == "Ambiguous"]

    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    latency_tracker.record_node("design_research", duration_ms)
    timings = dict(state.get("node_timings_ms") or {})
    timings["design_research"] = duration_ms

    return {
        "evidence": all_evidence,
        "verified_evidence": verified,
        "crag_summary": grade_counts,
        "node_timings_ms": timings,
    }


# -----------------------------------------------------------------------------
# Node 3: design_advisor
# -----------------------------------------------------------------------------
def design_advisor_node(state: AnalysisState) -> dict[str, Any]:
    start = time.perf_counter()
    product_name = state.get("product_name", "Product")
    product_category = state.get("product_category", "General")
    issues = state.get("issues") or []
    verified_evidence = state.get("verified_evidence") or []

    if not issues:
        report = (
            f"## Design Report: {product_name}\n\n"
            "No review posts are available for this product yet. "
            "Collect user reviews before running a design recommendation."
        )
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        latency_tracker.record_node("design_advisor", duration_ms)
        timings = dict(state.get("node_timings_ms") or {})
        timings["design_advisor"] = duration_ms
        return {"designer_report": report, "node_timings_ms": timings}

    issues_block = "\n".join(
        f"- **{i['label']}** (severity: {i['severity']}, frequency: {i['frequency']}, "
        f"weighted_score: {i['weighted_score']}): {i.get('rationale', '')}"
        for i in issues
    )

    if verified_evidence:
        sources_block = "\n".join(
            f"[{idx}] ({e['crag_grade']}) Issue: {e['issue_label']}\n"
            f"URL: {e['url']}\n"
            f"Excerpt: {e['snippet']}"
            for idx, e in enumerate(verified_evidence, start=1)
        )
    else:
        sources_block = (
            "No CRAG-verified external sources were found. Clearly state this limitation "
            "and do NOT invent or fabricate external URLs or citations."
        )

    llm = _get_llm(temperature=0.25)
    system_prompt = (
        "You are a principal industrial designer producing an engineering-grade design "
        "recommendation report. Use clean Markdown with these exact sections:\n"
        "1. Executive Summary\n"
        "2. Material Recommendations\n"
        "3. Ergonomics & Human Factors\n"
        "4. Dimensions & Tolerances\n"
        "5. Cost & Manufacturing Trade-offs\n"
        "6. Cited CRAG-Verified Sources\n\n"
        "Strict grounding rules:\n"
        "- Cite ONLY the provided CRAG-verified sources by their bracketed number [1], [2], etc. and URL.\n"
        "- Never fabricate URLs, standards, or citations.\n"
        "- Prioritize fixes matching the highest weighted_score issues.\n"
        "- Keep prose crisp, practical, and free of buzzwords."
    )
    user_prompt = (
        f"Product: {product_name} ({product_category})\n\n"
        f"Ranked Design Issues:\n{issues_block}\n\n"
        f"CRAG-Verified Evidence:\n{sources_block}"
    )

    response = llm.invoke(
        [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
    )
    designer_report = str(response.content).strip()

    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    latency_tracker.record_node("design_advisor", duration_ms)
    timings = dict(state.get("node_timings_ms") or {})
    timings["design_advisor"] = duration_ms

    return {"designer_report": designer_report, "node_timings_ms": timings}


# -----------------------------------------------------------------------------
# Node 4: solution_agent
# -----------------------------------------------------------------------------
def solution_agent_node(state: AnalysisState) -> dict[str, Any]:
    start = time.perf_counter()
    product_name = state.get("product_name", "Product")
    issues = state.get("issues") or []
    designer_report = state.get("designer_report", "")

    if not issues:
        summary = (
            f"We don't have enough feedback for {product_name} yet to suggest fixes. "
            "Share a review to help prioritize improvements."
        )
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        latency_tracker.record_node("solution_agent", duration_ms)
        timings = dict(state.get("node_timings_ms") or {})
        timings["solution_agent"] = duration_ms
        return {"user_summary": summary, "node_timings_ms": timings}

    llm = _get_llm(temperature=0.3)
    system_prompt = (
        "Translate the technical industrial design report into a short, friendly, "
        "plain-language summary for everyday product users. "
        "Rules: 3–5 concise bullet points or 2 short paragraphs max, zero engineering "
        "jargon, no markdown URLs, focus directly on what users complained about and "
        "how the planned improvements make the product better to use."
    )
    user_prompt = (
        f"Product: {product_name}\n\n"
        f"Designer Report:\n{designer_report}"
    )

    response = llm.invoke(
        [SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)]
    )
    user_summary = str(response.content).strip()

    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    latency_tracker.record_node("solution_agent", duration_ms)
    timings = dict(state.get("node_timings_ms") or {})
    timings["solution_agent"] = duration_ms

    return {"user_summary": user_summary, "node_timings_ms": timings}


def build_analysis_graph():
    builder = StateGraph(AnalysisState)

    builder.add_node("review_analyst", review_analyst_node)
    builder.add_node("design_research", design_research_node)
    builder.add_node("design_advisor", design_advisor_node)
    builder.add_node("solution_agent", solution_agent_node)

    builder.add_edge(START, "review_analyst")
    builder.add_edge("review_analyst", "design_research")
    builder.add_edge("design_research", "design_advisor")
    builder.add_edge("design_advisor", "solution_agent")
    builder.add_edge("solution_agent", END)

    return builder.compile()


analysis_graph = build_analysis_graph()
