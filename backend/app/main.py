from __future__ import annotations

import asyncio
import json
import threading
import time
from typing import Any, AsyncGenerator

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from app.config import get_settings
from app.graph import analysis_graph
from app.load_control import RateLimitMiddleware, load_controller
from app.metrics import latency_tracker
from app.models import (
    CragGradeCounts,
    FeedbackRequest,
    FeedbackResponse,
    MetricsResponse,
)
from app.persistence import save_analysis_results
from app.supabase_client import get_supabase_client

NODE_SEQUENCE = [
    "review_analyst",
    "design_research",
    "design_advisor",
    "solution_agent",
]

NODE_LABELS = {
    "review_analyst": "Clustering and weighting review complaints",
    "design_research": "Searching Tavily and grading fixes with CRAG",
    "design_advisor": "Writing structured designer report",
    "solution_agent": "Generating plain-language user summary",
}

settings = get_settings()

app = FastAPI(
    title="DesignPulse API",
    version="0.1.0",
    description="LangGraph + CRAG product design analysis backend for DesignPulse.",
)

# Register rate limiter before CORSMiddleware so CORS wraps 429 responses too.
app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoadControlRequest(BaseModel):
    shed_heavy_load: bool


def _sse_event(event: str, data: dict[str, Any]) -> dict[str, str]:
    return {"event": event, "data": json.dumps(data, default=str)}


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/analyze/{product_id}")
async def analyze_product(
    product_id: str,
    force: bool = Query(default=False, description="Bypass 60s product cooldown"),
) -> EventSourceResponse:
    """Stream live LangGraph node progress via SSE and persist final results."""
    await load_controller.acquire_analysis_slot(product_id, force=force)

    async def event_stream() -> AsyncGenerator[dict[str, str], None]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[tuple[str, Any] | None] = asyncio.Queue()
        run_start = time.perf_counter()
        completed_successfully = False

        try:
            yield _sse_event(
                "status",
                {
                    "product_id": product_id,
                    "message": "Starting analysis pipeline",
                    "steps": NODE_SEQUENCE,
                },
            )
            yield _sse_event(
                "node_start",
                {
                    "node": NODE_SEQUENCE[0],
                    "message": NODE_LABELS[NODE_SEQUENCE[0]],
                },
            )

            def run_pipeline() -> None:
                final_state: dict[str, Any] = {"product_id": product_id}
                try:
                    for update in analysis_graph.stream(
                        {"product_id": product_id},
                        stream_mode="updates",
                    ):
                        for node_name, node_output in update.items():
                            if isinstance(node_output, dict):
                                final_state.update(node_output)
                            loop.call_soon_threadsafe(
                                queue.put_nowait,
                                ("node_update", (node_name, node_output)),
                            )
                    loop.call_soon_threadsafe(queue.put_nowait, ("done", final_state))
                except Exception as exc:
                    loop.call_soon_threadsafe(queue.put_nowait, ("error", str(exc)))
                finally:
                    loop.call_soon_threadsafe(queue.put_nowait, None)

            worker = threading.Thread(target=run_pipeline, daemon=True)
            worker.start()

            completed_nodes = 0
            while True:
                item = await queue.get()
                if item is None:
                    break

                kind, payload = item
                if kind == "error":
                    yield _sse_event(
                        "error",
                        {"product_id": product_id, "message": str(payload)},
                    )
                    break

                if kind == "node_update":
                    node_name, node_output = payload
                    completed_nodes += 1
                    timings = (
                        node_output.get("node_timings_ms", {})
                        if isinstance(node_output, dict)
                        else {}
                    )
                    node_payload: dict[str, Any] = {
                        "node": node_name,
                        "duration_ms": timings.get(node_name),
                        "step_index": completed_nodes,
                        "total_steps": len(NODE_SEQUENCE),
                    }

                    if node_name == "review_analyst" and isinstance(node_output, dict):
                        node_payload["product_name"] = node_output.get("product_name")
                        node_payload["review_count"] = len(node_output.get("reviews") or [])
                        node_payload["issues_count"] = len(node_output.get("issues") or [])
                        node_payload["issues"] = node_output.get("issues") or []
                    elif node_name == "design_research" and isinstance(node_output, dict):
                        node_payload["evidence_count"] = len(
                            node_output.get("evidence") or []
                        )
                        node_payload["verified_count"] = len(
                            node_output.get("verified_evidence") or []
                        )
                        node_payload["crag_summary"] = node_output.get("crag_summary") or {}
                    elif node_name == "design_advisor" and isinstance(node_output, dict):
                        node_payload["report_chars"] = len(
                            node_output.get("designer_report") or ""
                        )
                    elif node_name == "solution_agent" and isinstance(node_output, dict):
                        node_payload["summary_chars"] = len(
                            node_output.get("user_summary") or ""
                        )

                    yield _sse_event("node_complete", node_payload)

                    if completed_nodes < len(NODE_SEQUENCE):
                        next_node = NODE_SEQUENCE[completed_nodes]
                        yield _sse_event(
                            "node_start",
                            {
                                "node": next_node,
                                "message": NODE_LABELS.get(next_node, f"Running {next_node}"),
                            },
                        )

                elif kind == "done":
                    final_state = payload
                    total_ms = round((time.perf_counter() - run_start) * 1000, 2)
                    latency_tracker.record_run(total_ms)

                    try:
                        saved = await asyncio.to_thread(
                            save_analysis_results,
                            product_id=product_id,
                            issues=final_state.get("issues") or [],
                            evidence=final_state.get("evidence") or [],
                            designer_report=final_state.get("designer_report") or "",
                            user_summary=final_state.get("user_summary") or "",
                        )
                    except Exception as save_exc:
                        yield _sse_event(
                            "error",
                            {
                                "product_id": product_id,
                                "message": f"Analysis finished but failed to save: {save_exc}",
                            },
                        )
                        break

                    completed_successfully = True
                    yield _sse_event(
                        "complete",
                        {
                            "product_id": product_id,
                            "product_name": final_state.get("product_name"),
                            "total_duration_ms": total_ms,
                            "node_timings_ms": final_state.get("node_timings_ms") or {},
                            "crag_summary": final_state.get("crag_summary") or {},
                            "recommendation": saved["recommendation"],
                            "issues": saved["issues"],
                            "evidence": saved["evidence"],
                        },
                    )
        finally:
            load_controller.release_analysis_slot(
                product_id, completed=completed_successfully
            )

    return EventSourceResponse(event_stream())


@app.post("/feedback", response_model=FeedbackResponse)
def submit_feedback(payload: FeedbackRequest) -> FeedbackResponse:
    """Save a helpful / not-helpful rating and optional comment for a recommendation."""
    supabase = get_supabase_client()
    try:
        resp = (
            supabase.table("feedback")
            .insert(
                {
                    "recommendation_id": payload.recommendation_id,
                    "user_id": payload.user_id,
                    "helpful": payload.helpful,
                    "comment": payload.comment.strip() if payload.comment else None,
                }
            )
            .execute()
        )
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Failed to save feedback: {exc}"
        ) from exc

    if not resp.data:
        raise HTTPException(status_code=500, detail="Feedback insert returned no row.")

    row = resp.data[0]
    return FeedbackResponse(
        id=row["id"],
        recommendation_id=row["recommendation_id"],
        user_id=row["user_id"],
        helpful=row["helpful"],
        comment=row.get("comment"),
        created_at=row["created_at"],
    )


@app.get("/metrics", response_model=MetricsResponse)
def get_metrics() -> MetricsResponse:
    """Return helpful rate, CRAG grade counts, and pipeline latency stats."""
    supabase = get_supabase_client()

    try:
        fb_resp = supabase.table("feedback").select("helpful").execute()
        fb_rows = fb_resp.data or []
        ev_resp = supabase.table("evidence").select("crag_grade").execute()
        ev_rows = ev_resp.data or []
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to load metrics from Supabase: {exc}"
        ) from exc

    total_feedback = len(fb_rows)
    helpful_count = sum(1 for row in fb_rows if row.get("helpful") is True)
    not_helpful_count = total_feedback - helpful_count
    helpful_rate = (
        round(helpful_count / total_feedback, 4) if total_feedback > 0 else 0.0
    )

    counts = {"Correct": 0, "Ambiguous": 0, "Incorrect": 0}
    for row in ev_rows:
        raw_grade = str(row.get("crag_grade") or "").strip().lower()
        if raw_grade == "correct":
            counts["Correct"] += 1
        elif raw_grade == "ambiguous":
            counts["Ambiguous"] += 1
        elif raw_grade == "incorrect":
            counts["Incorrect"] += 1

    crag_grades = CragGradeCounts(
        Correct=counts["Correct"],
        Ambiguous=counts["Ambiguous"],
        Incorrect=counts["Incorrect"],
        total=sum(counts.values()),
    )

    return MetricsResponse(
        total_feedback=total_feedback,
        helpful_count=helpful_count,
        not_helpful_count=not_helpful_count,
        helpful_rate=helpful_rate,
        crag_grades=crag_grades,
        latency=latency_tracker.snapshot(),
    )


@app.get("/load-status")
def get_load_status() -> dict[str, Any]:
    """Return live load telemetry and circuit breaker status."""
    return load_controller.snapshot()


@app.post("/load-control")
def update_load_control(payload: LoadControlRequest) -> dict[str, Any]:
    """Toggle load-shedding mode for heavy AI analysis jobs."""
    return load_controller.set_shed_heavy_load(payload.shed_heavy_load)
