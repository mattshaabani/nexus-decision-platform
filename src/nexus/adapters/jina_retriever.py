"""Opt-in Jina embedding retriever for approved policy corpora."""

from __future__ import annotations

import math
import os
from pathlib import Path
from threading import Lock

import httpx

from nexus.adapters.policy_retriever import MarkdownPolicyRetriever
from nexus.domain.rag import RetrievalHit


class JinaEmbeddingRetriever:
    def __init__(
        self,
        root: str | Path,
        *,
        api_key: str,
        model: str,
        client: httpx.Client | None = None,
    ) -> None:
        if not api_key.strip():
            raise ValueError("A Jina API key is required for embedding retrieval")
        if not model.strip():
            raise ValueError("A Jina embedding model must be selected explicitly")

        corpus = MarkdownPolicyRetriever(root)
        self.chunks = corpus.chunks
        self.backend = f"jina-embeddings:{model}"
        self.model = model
        self._api_key = api_key
        self._client = client or httpx.Client(
            base_url="https://api.jina.ai/v1/",
            timeout=30.0,
        )
        self._owns_client = client is None
        self._document_embeddings: list[list[float]] | None = None
        self._document_embedding_lock = Lock()

    def _embed(self, texts: list[str], task: str) -> list[list[float]]:
        response = self._client.post(
            "embeddings",
            headers={"Authorization": f"Bearer {self._api_key}"},
            json={
                "model": self.model,
                "task": task,
                "input": texts,
                "normalized": True,
            },
        )
        response.raise_for_status()
        data = response.json().get("data")
        if not isinstance(data, list) or len(data) != len(texts):
            raise ValueError("Jina response must contain one embedding per input")

        ordered: list[list[float] | None] = [None] * len(texts)
        for item in data:
            index = item.get("index")
            embedding = item.get("embedding")
            if not isinstance(index, int) or not 0 <= index < len(texts):
                raise ValueError("Jina response contains an invalid embedding index")
            if ordered[index] is not None:
                raise ValueError("Jina response contains a duplicate embedding index")
            if not isinstance(embedding, list) or not embedding:
                raise ValueError("Jina response contains an empty embedding")
            if not all(
                isinstance(value, (int, float)) and math.isfinite(value)
                for value in embedding
            ):
                raise ValueError("Jina response contains a non-finite embedding value")
            ordered[index] = [float(value) for value in embedding]

        if any(embedding is None for embedding in ordered):
            raise ValueError("Jina response is missing an embedding index")
        dimensions = {len(embedding) for embedding in ordered if embedding is not None}
        if len(dimensions) != 1:
            raise ValueError("Jina embeddings have inconsistent dimensions")
        return [embedding for embedding in ordered if embedding is not None]

    def _get_document_embeddings(self) -> list[list[float]]:
        if self._document_embeddings is None:
            with self._document_embedding_lock:
                if self._document_embeddings is None:
                    embeddings: list[list[float]] = []
                    passages = [
                        f"{chunk.title}\n{chunk.text}" for chunk in self.chunks
                    ]
                    for start in range(0, len(passages), 64):
                        embeddings.extend(
                            self._embed(
                                passages[start : start + 64],
                                task="retrieval.passage",
                            )
                        )
                    self._document_embeddings = embeddings
        return self._document_embeddings

    @staticmethod
    def _cosine(left: list[float], right: list[float]) -> float:
        if len(left) != len(right):
            raise ValueError("Jina query and passage embedding dimensions differ")
        left_norm = math.sqrt(sum(value * value for value in left))
        right_norm = math.sqrt(sum(value * value for value in right))
        if left_norm == 0.0 or right_norm == 0.0:
            return 0.0
        return sum(a * b for a, b in zip(left, right, strict=True)) / (
            left_norm * right_norm
        )

    def retrieve(self, query: str, top_k: int = 3) -> list[RetrievalHit]:
        if not query.strip() or top_k <= 0 or not self.chunks:
            return []

        document_embeddings = self._get_document_embeddings()
        query_embedding = self._embed([query], task="retrieval.query")[0]
        hits = [
            RetrievalHit(
                chunk=chunk,
                score=self._cosine(query_embedding, embedding),
            )
            for chunk, embedding in zip(
                self.chunks,
                document_embeddings,
                strict=True,
            )
        ]
        hits.sort(key=lambda hit: (-hit.score, hit.chunk.chunk_id))
        return hits[:top_k]

    def close(self) -> None:
        if self._owns_client:
            self._client.close()


def build_policy_retriever(
    root: str | Path = "data/policy",
) -> MarkdownPolicyRetriever | JinaEmbeddingRetriever:
    backend = os.environ.get("NEXUS_RETRIEVER_BACKEND", "keyword").strip().lower()
    if backend == "keyword":
        return MarkdownPolicyRetriever(root)
    if backend != "jina":
        raise ValueError(
            "NEXUS_RETRIEVER_BACKEND must be either 'keyword' or 'jina'"
        )

    allow_egress = os.environ.get("NEXUS_ALLOW_JINA_DATA_EGRESS", "").strip().lower()
    if allow_egress != "true":
        raise RuntimeError(
            "Set NEXUS_ALLOW_JINA_DATA_EGRESS=true only after approving Jina data egress"
        )
    api_key = os.environ.get("NEXUS_JINA_API_KEY", "")
    model = os.environ.get("NEXUS_JINA_EMBEDDING_MODEL", "")
    if not api_key:
        raise RuntimeError(
            "NEXUS_JINA_API_KEY is required when NEXUS_RETRIEVER_BACKEND=jina"
        )
    if not model:
        raise RuntimeError(
            "Set NEXUS_JINA_EMBEDDING_MODEL explicitly before enabling Jina retrieval"
        )
    return JinaEmbeddingRetriever(root, api_key=api_key, model=model)
