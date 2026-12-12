"""Jina retrieval adapter tests use a mocked HTTP transport only."""

import json

import httpx
import pytest

from nexus.adapters.jina_retriever import (
    JinaEmbeddingRetriever,
    build_policy_retriever,
)
from nexus.adapters.policy_retriever import MarkdownPolicyRetriever


def test_jina_retriever_uses_task_embeddings_and_caches_passages(tmp_path):
    (tmp_path / "policy.md").write_text(
        "## Credit utilisation\nHigh utilisation may increase risk.\n"
        "## Income\nDocumented income supports affordability.\n",
        encoding="utf-8",
    )
    requests = []

    def handle(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1/embeddings"
        payload = json.loads(request.content)
        requests.append((request, payload))
        if payload["task"] == "retrieval.passage":
            vectors = [
                [1.0, 0.0] if "Credit utilisation" in text else [0.0, 1.0]
                for text in payload["input"]
            ]
        else:
            vectors = [[1.0, 0.0]]
        data = [
            {"index": index, "embedding": vector}
            for index, vector in reversed(list(enumerate(vectors)))
        ]
        return httpx.Response(200, json={"data": data})

    client = httpx.Client(
        base_url="https://api.jina.ai/v1/",
        transport=httpx.MockTransport(handle),
    )
    retriever = JinaEmbeddingRetriever(
        tmp_path,
        api_key="test-key",
        model="test-model",
        client=client,
    )
    try:
        hits = retriever.retrieve("Persian query", top_k=1)
        second_hits = retriever.retrieve("another query", top_k=1)
    finally:
        client.close()

    assert hits[0].chunk.chunk_id == "policy-1"
    assert second_hits[0].chunk.chunk_id == "policy-1"
    assert retriever.backend == "jina-embeddings:test-model"
    assert len(requests) == 3
    assert [payload["task"] for _, payload in requests] == [
        "retrieval.passage",
        "retrieval.query",
        "retrieval.query",
    ]
    assert all(request.headers["Authorization"] == "Bearer test-key" for request, _ in requests)


def test_retriever_factory_requires_explicit_jina_configuration(monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_RETRIEVER_BACKEND", "keyword")
    assert isinstance(build_policy_retriever(tmp_path), MarkdownPolicyRetriever)

    monkeypatch.setenv("NEXUS_RETRIEVER_BACKEND", "jina")
    monkeypatch.delenv("NEXUS_ALLOW_JINA_DATA_EGRESS", raising=False)
    with pytest.raises(RuntimeError, match="NEXUS_ALLOW_JINA_DATA_EGRESS=true"):
        build_policy_retriever(tmp_path)

    monkeypatch.setenv("NEXUS_ALLOW_JINA_DATA_EGRESS", "true")
    monkeypatch.delenv("NEXUS_JINA_API_KEY", raising=False)
    monkeypatch.delenv("NEXUS_JINA_EMBEDDING_MODEL", raising=False)
    with pytest.raises(RuntimeError, match="NEXUS_JINA_API_KEY"):
        build_policy_retriever(tmp_path)

    monkeypatch.setenv("NEXUS_JINA_API_KEY", "test-key")
    with pytest.raises(RuntimeError, match="NEXUS_JINA_EMBEDDING_MODEL"):
        build_policy_retriever(tmp_path)

    monkeypatch.setenv("NEXUS_JINA_EMBEDDING_MODEL", "test-model")
    retriever = build_policy_retriever(tmp_path)
    assert isinstance(retriever, JinaEmbeddingRetriever)
    retriever.close()
