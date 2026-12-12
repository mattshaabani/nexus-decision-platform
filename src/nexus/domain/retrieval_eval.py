"""Retrieval evaluation — recall@k style helpers."""

from __future__ import annotations

from dataclasses import dataclass, field
from math import log2

from nexus.domain.rag import PolicyRetrieverPort


@dataclass(frozen=True)
class RetrievalCase:
    query: str
    relevant_chunk_ids: frozenset[str]
    language: str = "und"


@dataclass(frozen=True)
class RetrievalMetrics:
    n_cases: int
    recall_at_k: float
    precision_at_k: float
    mean_reciprocal_rank_at_k: float
    hit_rate_at_k: float
    ndcg_at_k: float
    mean_hits: float


@dataclass(frozen=True)
class RetrievalEvalResult(RetrievalMetrics):
    by_language: dict[str, RetrievalMetrics] = field(default_factory=dict)


def _summarize(
    results: list[tuple[list[str], frozenset[str]]],
    *,
    k: int,
) -> RetrievalMetrics:
    if not results:
        return RetrievalMetrics(
            n_cases=0,
            recall_at_k=0.0,
            precision_at_k=0.0,
            mean_reciprocal_rank_at_k=0.0,
            hit_rate_at_k=0.0,
            ndcg_at_k=0.0,
            mean_hits=0.0,
        )

    recalls: list[float] = []
    precisions: list[float] = []
    reciprocal_ranks: list[float] = []
    hit_rates: list[float] = []
    ndcgs: list[float] = []
    relevant_counts: list[int] = []
    for retrieved_ids, relevant_ids in results:
        relevant = set(relevant_ids)
        relevant_count = sum(chunk_id in relevant for chunk_id in retrieved_ids)
        relevant_counts.append(relevant_count)
        recalls.append(relevant_count / len(relevant) if relevant else 0.0)
        precisions.append(relevant_count / k)
        first_relevant_rank = next(
            (
                rank
                for rank, chunk_id in enumerate(retrieved_ids, start=1)
                if chunk_id in relevant
            ),
            None,
        )
        reciprocal_ranks.append(
            1.0 / first_relevant_rank if first_relevant_rank is not None else 0.0
        )
        hit_rates.append(float(relevant_count > 0))
        dcg = sum(
            1.0 / log2(rank + 1)
            for rank, chunk_id in enumerate(retrieved_ids, start=1)
            if chunk_id in relevant
        )
        ideal_dcg = sum(
            1.0 / log2(rank + 1)
            for rank in range(1, min(len(relevant), k) + 1)
        )
        ndcgs.append(dcg / ideal_dcg if ideal_dcg else 0.0)

    return RetrievalMetrics(
        n_cases=len(results),
        recall_at_k=float(sum(recalls) / len(recalls)),
        precision_at_k=float(sum(precisions) / len(precisions)),
        mean_reciprocal_rank_at_k=float(
            sum(reciprocal_ranks) / len(reciprocal_ranks)
        ),
        hit_rate_at_k=float(sum(hit_rates) / len(hit_rates)),
        ndcg_at_k=float(sum(ndcgs) / len(ndcgs)),
        mean_hits=float(sum(relevant_counts) / len(relevant_counts)),
    )


def evaluate_retriever(
    retriever: PolicyRetrieverPort,
    cases: list[RetrievalCase],
    *,
    k: int = 3,
) -> RetrievalEvalResult:
    if k < 1:
        raise ValueError("k must be at least 1")
    results_by_language: dict[str, list[tuple[list[str], frozenset[str]]]] = {}
    all_results: list[tuple[list[str], frozenset[str]]] = []
    for case in cases:
        hits = retriever.retrieve(case.query, top_k=k)
        result = (
            [hit.chunk.chunk_id for hit in hits],
            case.relevant_chunk_ids,
        )
        all_results.append(result)
        language = case.language.strip().lower()
        if language and language != "und":
            results_by_language.setdefault(language, []).append(result)
    overall = _summarize(all_results, k=k)
    return RetrievalEvalResult(
        n_cases=overall.n_cases,
        recall_at_k=overall.recall_at_k,
        precision_at_k=overall.precision_at_k,
        mean_reciprocal_rank_at_k=overall.mean_reciprocal_rank_at_k,
        hit_rate_at_k=overall.hit_rate_at_k,
        ndcg_at_k=overall.ndcg_at_k,
        mean_hits=overall.mean_hits,
        by_language={
            language: _summarize(results, k=k)
            for language, results in results_by_language.items()
        },
    )