from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

CragGrade = Literal["Correct", "Ambiguous", "Incorrect"]
Severity = Literal["low", "medium", "high", "critical"]


class RankedIssue(BaseModel):
    label: str
    severity: Severity = "medium"
    frequency: int = Field(ge=0, default=1)
    weighted_score: int = Field(ge=0, default=1)
    rationale: str = ""
    search_query: str = ""


class EvidenceItem(BaseModel):
    issue_label: str
    url: str
    title: str = ""
    snippet: str
    crag_grade: CragGrade
    grade_reason: str = ""
    attempt: int = Field(ge=0, le=2, default=0)


class FeedbackRequest(BaseModel):
    recommendation_id: str = Field(..., min_length=1)
    user_id: str = Field(..., min_length=1)
    helpful: bool
    comment: Optional[str] = Field(default=None, max_length=2000)


class FeedbackResponse(BaseModel):
    id: str
    recommendation_id: str
    user_id: str
    helpful: bool
    comment: Optional[str] = None
    created_at: str


class CragGradeCounts(BaseModel):
    Correct: int = 0
    Ambiguous: int = 0
    Incorrect: int = 0
    total: int = 0


class LatencyStats(BaseModel):
    runs_recorded: int = 0
    avg_ms: float = 0.0
    min_ms: float = 0.0
    max_ms: float = 0.0
    p95_ms: float = 0.0
    node_avg_ms: dict[str, float] = Field(default_factory=dict)


class MetricsResponse(BaseModel):
    total_feedback: int
    helpful_count: int
    not_helpful_count: int
    helpful_rate: float = Field(
        description="Fraction of helpful feedback between 0.0 and 1.0"
    )
    crag_grades: CragGradeCounts
    latency: LatencyStats
