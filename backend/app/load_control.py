from __future__ import annotations

import asyncio
import math
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Any

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

WINDOW_SECONDS = 60.0
MAX_AI_JOBS = 2
COOLDOWN_SECONDS = 60.0

LIMIT_ANALYZE_PER_MIN = 5
LIMIT_FEEDBACK_PER_MIN = 20
LIMIT_DEFAULT_PER_MIN = 60


class LoadController:
    """In-memory rate limiter, concurrency cap, deduplication, and circuit breaker."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._ip_requests: dict[str, deque[float]] = defaultdict(deque)
        self._global_requests: deque[float] = deque()
        self._blocked_requests: int = 0

        self.max_ai_jobs: int = MAX_AI_JOBS
        self.semaphore = asyncio.Semaphore(MAX_AI_JOBS)
        self.active_ai_jobs: int = 0
        self.in_flight_products: set[str] = set()
        self.last_completed_at: dict[str, float] = {}
        self.shed_heavy_load: bool = False

    @staticmethod
    def _prune(bucket: deque[float], now: float, window: float = WINDOW_SECONDS) -> None:
        cutoff = now - window
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

    @staticmethod
    def _classify_route(method: str, path: str) -> tuple[str, int]:
        upper = method.upper()
        if upper == "POST" and path.startswith("/analyze/"):
            return "analyze", LIMIT_ANALYZE_PER_MIN
        if upper == "POST" and path == "/feedback":
            return "feedback", LIMIT_FEEDBACK_PER_MIN
        return "default", LIMIT_DEFAULT_PER_MIN

    def check_rate_limit(self, client_ip: str, method: str, path: str) -> tuple[bool, int]:
        """Record a request and enforce sliding-window limits.

        Returns (allowed, retry_after_seconds).
        """
        now = time.monotonic()
        route_key, limit = self._classify_route(method, path)
        bucket_key = f"{client_ip}:{route_key}"

        with self._lock:
            self._prune(self._global_requests, now)
            self._global_requests.append(now)

            bucket = self._ip_requests[bucket_key]
            self._prune(bucket, now)

            if len(bucket) >= limit:
                oldest = bucket[0]
                retry_after = max(1, math.ceil(WINDOW_SECONDS - (now - oldest)))
                self._blocked_requests += 1
                return False, retry_after

            bucket.append(now)
            return True, 0

    def increment_blocked(self) -> None:
        with self._lock:
            self._blocked_requests += 1

    def set_shed_heavy_load(self, enabled: bool) -> dict[str, Any]:
        with self._lock:
            self.shed_heavy_load = bool(enabled)
        return self.snapshot()

    async def acquire_analysis_slot(self, product_id: str, force: bool = False) -> None:
        """Guard /analyze/{product_id} with load shedding, dedup, cooldown, and semaphore."""
        now = time.monotonic()

        with self._lock:
            if self.shed_heavy_load:
                self._blocked_requests += 1
                raise HTTPException(
                    status_code=503,
                    detail="Load shedding active: heavy AI analysis paused",
                )

            if product_id in self.in_flight_products:
                self._blocked_requests += 1
                raise HTTPException(
                    status_code=409,
                    detail="Analysis already in progress for this product",
                )

            if not force:
                last_done = self.last_completed_at.get(product_id)
                if last_done is not None:
                    elapsed = now - last_done
                    if elapsed < COOLDOWN_SECONDS:
                        remaining = max(1, math.ceil(COOLDOWN_SECONDS - elapsed))
                        self._blocked_requests += 1
                        raise HTTPException(
                            status_code=429,
                            detail=(
                                f"Product was recently analyzed. Please wait "
                                f"{remaining}s or pass ?force=true."
                            ),
                            headers={"Retry-After": str(remaining)},
                        )

            if self.active_ai_jobs >= self.max_ai_jobs or self.semaphore.locked():
                self._blocked_requests += 1
                raise HTTPException(
                    status_code=503,
                    detail="AI pipeline at max capacity, please retry in a moment",
                )

            # Reserve slot synchronously inside the lock before awaiting semaphore.
            self.in_flight_products.add(product_id)
            self.active_ai_jobs += 1

        try:
            await self.semaphore.acquire()
        except Exception:
            with self._lock:
                self.in_flight_products.discard(product_id)
                self.active_ai_jobs = max(0, self.active_ai_jobs - 1)
            raise

    def release_analysis_slot(self, product_id: str, completed: bool = False) -> None:
        """Always release concurrency slot and optionally start the 60s cooldown."""
        with self._lock:
            self.in_flight_products.discard(product_id)
            self.active_ai_jobs = max(0, self.active_ai_jobs - 1)
            if completed:
                self.last_completed_at[product_id] = time.monotonic()

        try:
            self.semaphore.release()
        except ValueError:
            pass

    def snapshot(self) -> dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            self._prune(self._global_requests, now)
            req_last_min = len(self._global_requests)
            active_jobs = self.active_ai_jobs
            max_jobs = self.max_ai_jobs
            blocked = self._blocked_requests
            shedding = self.shed_heavy_load

        if shedding:
            status = "shedding"
        elif active_jobs >= max_jobs or req_last_min >= 40:
            status = "elevated"
        else:
            status = "healthy"

        return {
            "status": status,
            "active_ai_jobs": active_jobs,
            "max_ai_jobs": max_jobs,
            "requests_last_minute": req_last_min,
            "blocked_requests": blocked,
            "shed_heavy_load": shedding,
        }


load_controller = LoadController()


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Sliding-window IP rate limiter middleware."""

    async def dispatch(self, request: Request, call_next):
        if request.method.upper() == "OPTIONS":
            return await call_next(request)

        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()
        elif request.client:
            client_ip = request.client.host
        else:
            client_ip = "unknown"

        allowed, retry_after = load_controller.check_rate_limit(
            client_ip, request.method, request.url.path
        )
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Rate limit exceeded. Try again shortly.",
                    "retry_after": retry_after,
                },
                headers={"Retry-After": str(retry_after)},
            )

        return await call_next(request)
