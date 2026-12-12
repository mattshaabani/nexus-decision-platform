"""Retrieval eval harness tests."""

from math import log2

import pytest

from nexus.adapters.policy_retriever import MarkdownPolicyRetriever
from nexus.domain.rag import PolicyChunk, RetrievalHit
from nexus.domain.retrieval_eval import (
    RetrievalCase,
    RetrievalEvalResult,
    evaluate_retriever,
)


def test_recall_on_policy_corpus():
    r = MarkdownPolicyRetriever("data/policy")
    cases = [
        RetrievalCase(
            query="high utilisation risk",
            relevant_chunk_ids=frozenset({"underwriting_basics-1"}),
        ),
        RetrievalCase(
            query="income and default risk",
            relevant_chunk_ids=frozenset({"underwriting_basics-2"}),
        ),
    ]
    result = evaluate_retriever(r, cases, k=3)
    assert result.n_cases == 2
    assert result.recall_at_k >= 0.5


class RankedRetriever:
    def retrieve(self, query: str, top_k: int = 3) -> list[RetrievalHit]:
        ranked_chunks = {
            "first": ["irrelevant", "target", "other"],
            "second": ["miss"],
        }[query]
        return [
            RetrievalHit(
                chunk=PolicyChunk(
                    chunk_id=chunk_id,
                    title=chunk_id,
                    text="",
                    source="test",
                ),
                score=1.0 / rank,
            )
            for rank, chunk_id in enumerate(ranked_chunks[:top_k], start=1)
        ]


def test_retrieval_metrics_include_rank_and_misses():
    cases = [
        RetrievalCase(query="first", relevant_chunk_ids=frozenset({"target"})),
        RetrievalCase(query="second", relevant_chunk_ids=frozenset({"target"})),
    ]

    result = evaluate_retriever(RankedRetriever(), cases, k=3)

    assert result == RetrievalEvalResult(
        n_cases=2,
        recall_at_k=0.5,
        precision_at_k=1 / 6,
        mean_reciprocal_rank_at_k=0.25,
        hit_rate_at_k=0.5,
        ndcg_at_k=1 / (2 * log2(3)),
        mean_hits=0.5,
        by_language={},
    )


def test_retrieval_evaluator_handles_empty_cases_and_invalid_k():
    empty = evaluate_retriever(RankedRetriever(), [], k=3)
    assert empty.n_cases == 0
    assert empty.hit_rate_at_k == 0.0

    with pytest.raises(ValueError, match="k must be at least 1"):
        evaluate_retriever(RankedRetriever(), [], k=0)


def test_persian_retrieval_metrics_smoke(tmp_path):
    (tmp_path / "policy.md").write_text(
        "## اعتبار کارت\nسقف‌اعتبار مشتری باید ثبت شود.\n"
        "## بازپرداخت اقساط\nبازپرداخت اقساطى به‌موقع بررسی شود.\n",
        encoding="utf-8",
    )
    retriever = MarkdownPolicyRetriever(tmp_path)
    cases = [
        RetrievalCase(
            query="اعتبار كارت سقف اعتبار",
            relevant_chunk_ids=frozenset({"policy-1"}),
            language="fa",
        ),
        RetrievalCase(
            query="بازپرداخت اقساطی به موقع",
            relevant_chunk_ids=frozenset({"policy-2"}),
            language="fa",
        ),
    ]

    result = evaluate_retriever(retriever, cases, k=1)

    assert result.recall_at_k == 1.0
    assert result.precision_at_k == 1.0
    assert result.mean_reciprocal_rank_at_k == 1.0
    assert result.hit_rate_at_k == 1.0
    assert result.ndcg_at_k == 1.0
    assert result.by_language["fa"].recall_at_k == 1.0