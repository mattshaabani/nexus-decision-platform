"""Run an isolated loopback API workload against synthetic credit decisions."""

import argparse
import json
import os
import pickle
import shutil
import socket
import sqlite3
import sys
import tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from contextlib import chdir, closing
from pathlib import Path
from statistics import median, quantiles
from threading import Thread
from time import perf_counter, sleep
from uuid import uuid4

import httpx
import uvicorn

from nexus.domain.scorecard import fit_scorecard
from run_scorecard_experiment import make_synthetic

ROOT = Path(__file__).resolve().parents[1]


def exercise(client, cases, workers):
    jobs = []
    for i in range(cases):
        key = str(uuid4())
        body = {
            "age": 20 + i % 50,
            "income": 30000 + i % 100 * 500,
            "utilisation": i % 101 / 100,
            "ead": 5000 + i,
        }
        path = "/applications" if i % 2 else "/score"
        if path == "/score":
            body["person_id"] = f"synthetic-{i}"
        jobs.append((path, body, key))
        if i % 5 == 0:
            jobs.append((path, body, key))
        jobs.append(("/decisions/search", {"outcome": "refer"}, None))

    def run(job):
        path, body, key = job
        started = perf_counter()
        try:
            res = client.post(path, json=body, headers={"Idempotency-Key": key} if key else {})
            elapsed = (perf_counter() - started) * 1000
            if res.status_code != 200:
                return elapsed, None, str(res.status_code)
            return elapsed, res.json(), None
        except (httpx.HTTPError, ValueError) as exc:
            return (perf_counter() - started) * 1000, None, type(exc).__name__

    with ThreadPoolExecutor(max_workers=workers) as pool:
        start = perf_counter()
        results = list(pool.map(run, jobs))
        duration = perf_counter() - start
    timings = defaultdict(list)
    failures = defaultdict(int)
    receipts = {}
    seen = []
    for (path, _body, key), (ms, data, error) in zip(jobs, results, strict=True):
        timings[path].append(ms)
        if error:
            failures[f"{path} {error}"] += 1
        elif key:
            if receipts.setdefault(key, data) != data:
                failures["inconsistent retry"] += 1
            if path == "/applications" and set(data) != {"decision_id", "outcome", "guidance"}:
                failures["applicant response fields"] += 1
        else:
            seen.extend(data["items"])

    with closing(sqlite3.connect("artifacts/decisions.db")) as db:
        rows = db.execute("SELECT request_key,decision_id,outcome,ead FROM decisions").fetchall()
    records = {key: (ref, outcome, amount) for key, ref, outcome, amount in rows}
    if len(records) != cases or len(rows) != cases:
        failures["stored count"] += 1
    for path, body, key in jobs:
        if key and key in receipts:
            receipt = receipts[key]
            prefix = "application:" if path == "/applications" else "score:"
            if records.get(prefix + key) != (
                receipt["decision_id"],
                receipt["outcome"],
                body["ead"],
            ):
                failures["receipt mismatch"] += 1
    referred = {ref for _, ref, status, _ in rows if status == "refer"}
    if any(row["outcome"] != "refer" or row["decision_id"] not in referred for row in seen):
        failures["search mismatch"] += 1
    # Check every page against the final committed state outside the timed interval.
    found = []
    cursor = None
    for _ in range(cases // 25 + 1):
        page = (
            client.post("/decisions/search", json={"outcome": "refer", "before": cursor})
            .raise_for_status()
            .json()
        )
        found.extend(row["decision_id"] for row in page["items"])
        cursor = page["next"]
        if cursor is None:
            break
    if cursor or set(found) != referred or len(found) != len(referred):
        failures["incomplete or duplicate review queue"] += 1
    report = {
        "referred": len(referred),
        "workers": workers,
        "requests": len(jobs),
        "stored": len(rows),
        "requests_per_second": round(len(jobs) / duration, 1),
        "failures": dict(failures),
        "latency_ms": {
            path: {
                "count": len(times),
                "median": round(median(times), 2),
                "p95": round(quantiles(times, n=100, method="inclusive")[94], 2),
                "max": round(max(times), 2),
            }
            for path, times in timings.items()
        },
    }
    print(json.dumps(report, indent=2))
    return int(bool(failures))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cases", type=int, default=200)
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    if not 10 <= args.cases <= 10000 or not 1 <= args.workers <= 64:
        parser.error("Choose 10 to 10000 cases and 1 to 64 workers")
    os.environ.update(
        NEXUS_AUTH_MODE="development",
        NEXUS_DEV_TENANT_ID="benchmark",
        NEXUS_DEV_SCOPES="*",
        NEXUS_RETRIEVER_BACKEND="keyword",
        NEXUS_LLM_API_KEY="",
        NEXUS_LLM_SCOPE="guide-only",
        NEXUS_ENV="development",
    )
    with tempfile.TemporaryDirectory() as tmp, chdir(tmp), socket.socket() as sock:
        shutil.copytree(ROOT / "data/applicant", "data/applicant")
        Path("config").mkdir()
        shutil.copyfile(ROOT / "config/policy_v1.yaml", "config/policy_v1.yaml")
        from nexus.entrypoints import api

        model = fit_scorecard(make_synthetic(), "default", ["income", "age", "utilisation"])
        api.SCORECARD_PATH.write_bytes(pickle.dumps(model))
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(api.app, log_level="error", access_log=False))
        thread = Thread(target=server.run, kwargs={"sockets": [sock]})
        thread.start()
        try:
            deadline = perf_counter() + 10
            while not server.started:
                if not thread.is_alive() or perf_counter() > deadline:
                    raise RuntimeError("API did not start")
                sleep(0.01)
            print(f"Testing {url} with {args.workers} clients", file=sys.stderr, flush=True)
            with httpx.Client(base_url=url, trust_env=False, timeout=15) as client:
                client.get("/session").raise_for_status()
                return exercise(client, args.cases, args.workers)
        finally:
            server.should_exit = True
            thread.join()


if __name__ == "__main__":
    raise SystemExit(main())
