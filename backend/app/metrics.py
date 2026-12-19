from __future__ import annotations

import math
from collections import defaultdict, deque
from threading import Lock

from app.models import LatencyStats


class LatencyTracker:
    """Thread-safe in-memory tracker for pipeline and per-node latencies."""

    def __init__(self, max_samples: int = 200) -> None:
        self._lock = Lock()
        self._run_durations_ms: deque[float] = deque(maxlen=max_samples)
        self._node_durations_ms: dict[str, deque[float]] = defaultdict(
            lambda: deque(maxlen=max_samples)
        )

    def record_node(self, node_name: str, duration_ms: float) -> None:
        with self._lock:
            self._node_durations_ms[node_name].append(max(0.0, duration_ms))

    def record_run(self, duration_ms: float) -> None:
        with self._lock:
            self._run_durations_ms.append(max(0.0, duration_ms))

    def snapshot(self) -> LatencyStats:
        with self._lock:
            runs = list(self._run_durations_ms)
            nodes = {k: list(v) for k, v in self._node_durations_ms.items()}

        if not runs:
            node_avgs = {
                name: round(sum(vals) / len(vals), 2)
                for name, vals in nodes.items()
                if vals
            }
            return LatencyStats(node_avg_ms=node_avgs)

        sorted_runs = sorted(runs)
        p95_index = min(
            len(sorted_runs) - 1, max(0, math.ceil(0.95 * len(sorted_runs)) - 1)
        )
        node_avgs = {
            name: round(sum(vals) / len(vals), 2)
            for name, vals in nodes.items()
            if vals
        }

        return LatencyStats(
            runs_recorded=len(runs),
            avg_ms=round(sum(runs) / len(runs), 2),
            min_ms=round(sorted_runs[0], 2),
            max_ms=round(sorted_runs[-1], 2),
            p95_ms=round(sorted_runs[p95_index], 2),
            node_avg_ms=node_avgs,
        )


latency_tracker = LatencyTracker()
