#!/usr/bin/env python3
"""Evaluate a configured policy retriever against a labeled JSON dataset."""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from nexus.adapters.jina_retriever import build_policy_retriever
from nexus.domain.retrieval_eval import RetrievalCase, evaluate_retriever


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dataset",
        type=Path,
        default=ROOT / "tests" / "fixtures" / "policy_retrieval_smoke.json",
    )
    parser.add_argument("--policy-root", type=Path, default=ROOT / "data" / "policy")
    parser.add_argument("--k", type=int)
    args = parser.parse_args()

    dataset: dict[str, Any] = json.loads(args.dataset.read_text(encoding="utf-8"))
    cases = [
        RetrievalCase(
            query=case["query"],
            relevant_chunk_ids=frozenset(case["relevant_chunk_ids"]),
            language=case.get("language", "und"),
        )
        for case in dataset["cases"]
    ]
    k = args.k if args.k is not None else int(dataset["k"])
    retriever = build_policy_retriever(args.policy_root)
    try:
        metrics = evaluate_retriever(retriever, cases, k=k)
        report = {
            "dataset_id": dataset["dataset_id"],
            "dataset_status": dataset["status"],
            "retriever": retriever.backend,
            "k": k,
            "metrics": asdict(metrics),
        }
        print(json.dumps(report, ensure_ascii=False, indent=2))
    finally:
        retriever.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
