from __future__ import annotations

from typing import Any

from app.supabase_client import get_supabase_client


def save_analysis_results(
    *,
    product_id: str,
    issues: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
    designer_report: str,
    user_summary: str,
) -> dict[str, Any]:
    """Persist issues, CRAG-graded evidence, and recommendation to Supabase."""
    supabase = get_supabase_client()

    # 1. Insert ranked issues and build label -> issue_id mapping
    saved_issues: list[dict[str, Any]] = []
    issue_id_by_label: dict[str, str] = {}

    if issues:
        issue_rows = [
            {
                "product_id": product_id,
                "label": item["label"],
                "severity": item.get("severity", "medium"),
                "frequency": int(item.get("frequency", 0)),
            }
            for item in issues
        ]
        issue_resp = supabase.table("issues").insert(issue_rows).execute()
        saved_issues = issue_resp.data or []
        for row in saved_issues:
            issue_id_by_label[row["label"].strip().lower()] = row["id"]

    # 2. Insert CRAG-graded evidence linked to each saved issue
    saved_evidence: list[dict[str, Any]] = []
    fallback_issue_id = saved_issues[0]["id"] if saved_issues else None

    if evidence and fallback_issue_id:
        evidence_rows = []
        for item in evidence:
            issue_id = issue_id_by_label.get(
                item.get("issue_label", "").strip().lower(), fallback_issue_id
            )
            evidence_rows.append(
                {
                    "issue_id": issue_id,
                    "url": item["url"],
                    "snippet": item["snippet"],
                    "crag_grade": item["crag_grade"],
                }
            )
        if evidence_rows:
            ev_resp = supabase.table("evidence").insert(evidence_rows).execute()
            saved_evidence = ev_resp.data or []

    # 3. Insert designer report and plain-language user summary
    rec_resp = (
        supabase.table("recommendations")
        .insert(
            {
                "product_id": product_id,
                "designer_report": designer_report,
                "user_summary": user_summary,
            }
        )
        .execute()
    )
    saved_rec = rec_resp.data[0] if rec_resp.data else {}

    return {
        "issues": saved_issues,
        "evidence": saved_evidence,
        "recommendation": saved_rec,
    }
