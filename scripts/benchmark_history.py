"""Measure manager history queries on an isolated synthetic SQLite database."""

import argparse
import json
import statistics
import tempfile
from contextlib import closing
from pathlib import Path
from time import perf_counter

from nexus.adapters.sqlite_decision_store import SqliteDecisionStore


def benchmark(rows: int, repeats: int) -> dict:
    with tempfile.TemporaryDirectory() as directory:
        store = SqliteDecisionStore(Path(directory) / "history.db")
        with closing(store._connect()) as conn, conn:
            conn.executemany(
                """INSERT INTO decisions
                (decision_id,person_id,tenant_id,model_version,score,probability,outcome,
                 reason_codes,features,created_at)
                VALUES (?, ?, 'pilot', 'synthetic', 520, 0.2, ?, '[]', '{}', ?)""",
                (
                    (
                        f"id-{i:09}",
                        f"user-{i % 5000}",
                        "refer" if i % 3 else "approve",
                        f"2026-01-01T00:00:00.{i // 10:06}+00:00",
                    )
                    for i in range(rows)
                ),
            )
        report = {}
        for name, filters in [
            ("overview", {}),
            ("review_queue", {"outcome": "refer"}),
            ("person", {"person_id": "user-42"}),
            ("person_review", {"person_id": "user-42", "outcome": "refer"}),
            ("missing_person_review", {"person_id": "absent", "outcome": "refer"}),
        ]:
            limit = 100 if name == "overview" else 26
            expected = store.search("pilot", limit, **filters)
            times = []
            for _ in range(repeats):
                start = perf_counter()
                result = store.search("pilot", limit, **filters)
                times.append((perf_counter() - start) * 1000)
                if result != expected:
                    raise RuntimeError(f"Unstable results for {name}")
            report[name] = {
                "returned": len(expected),
                "median_ms": round(statistics.median(times), 3),
                "p95_ms": round(statistics.quantiles(times, n=100, method="inclusive")[94], 3),
            }
        return {"rows": rows, "repeats": repeats, "queries": report}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rows", type=int, default=100_000)
    parser.add_argument("--repeats", type=int, default=30)
    args = parser.parse_args()
    if not 1 <= args.rows <= 1_000_000 or args.repeats < 2:
        parser.error("Use 1–1000000 rows and at least two repeats")
    print(json.dumps(benchmark(args.rows, args.repeats), indent=2))
