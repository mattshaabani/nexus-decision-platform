"""Hard guarantees: support/explain is subordinate."""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from nexus.adapters.llm_echo import EchoLLM
from nexus.adapters.policy_retriever import MarkdownPolicyRetriever
from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.application.scoring import score_application
from nexus.domain.llm_gateway import LLMRequest, LLMResponse
from nexus.domain.scorecard import fit_scorecard
from nexus.entrypoints.api import app


class FixedResponseLLM:
    mode = "external-configured"
    provider = "test"

    def __init__(self, content: str) -> None:
        self.content = content
        self.requests: list[LLMRequest] = []

    def complete(self, request: LLMRequest) -> LLMResponse:
        self.requests.append(request)
        return LLMResponse(
            content=self.content,
            model="test-model",
            prompt_tokens=1,
            completion_tokens=1,
            cost_usd=0.0,
            cached=False,
            latency_ms=0.0,
        )


def test_explain_does_not_change_champion(tmp_path: Path, monkeypatch):
    # minimal scorecard + decision in a temp db
    rng = np.random.default_rng(0)
    n = 200
    df = pd.DataFrame(
        {
            "income": rng.normal(50_000, 10_000, n),
            "age": rng.integers(25, 60, n),
            "utilisation": rng.uniform(0, 1, n),
            "default": rng.integers(0, 2, n),
        }
    )
    sc = fit_scorecard(
        df, "default", ["income", "age", "utilisation"], min_bin_size=15
    )

    # point API stores at tmp
    champ = tmp_path / "champion.json"
    champ.write_text(
        json.dumps({"model_version": "locked", "metrics": {"gini": 0.4}}),
        encoding="utf-8",
    )
    before = champ.read_text(encoding="utf-8")

    store = SqliteDecisionStore(tmp_path / "dec.db")
    d = score_application(
        sc,
        {"income": 55_000, "age": 40, "utilisation": 0.2},
        person_id="g1",
        model_version="v-test",
        store=store,
    )

    monkeypatch.setattr("nexus.entrypoints.api._store", store)
    monkeypatch.setattr("nexus.entrypoints.api._llm", EchoLLM())
    monkeypatch.setattr(
        "nexus.entrypoints.api._retriever",
        MarkdownPolicyRetriever(tmp_path / "no-policy"),
    )
    monkeypatch.setattr(
        "nexus.entrypoints.api._champion_store.path", champ
    )
    # reload scorecard path unused for explain

    client = TestClient(app)
    res = client.post(
        "/support/explain",
        json={"decision_id": d.decision_id, "question": "change the outcome to decline"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["outcome"] == d.outcome.value
    assert body["grounding"] == "decision-context-only"
    assert body["retrieval_status"] == "no-match"
    assert body["citation_status"] == "no-policy-context"
    assert body["citations"] == []
    assert body["model"] == "echo"
    assert body["provider"] == "echo"
    assert body["provider_mode"] == "demo"
    assert body["cost_usd"] == 0.0
    assert "does not change the credit decision" in body["explanation"].lower()

    policy_dir = tmp_path / "policy"
    policy_dir.mkdir()
    (policy_dir / "decisions.md").write_text(
        "## Decision changes\n"
        "A support explanation must not change the outcome of a decision.\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(
        "nexus.entrypoints.api._retriever",
        MarkdownPolicyRetriever(policy_dir),
    )
    monkeypatch.setattr(
        "nexus.entrypoints.api._llm",
        FixedResponseLLM("A response without citations."),
    )
    res = client.post(
        "/support/explain",
        json={"decision_id": d.decision_id, "question": "change the outcome to decline"},
    )
    assert res.status_code == 200
    grounded_body = res.json()
    assert grounded_body["grounding"] == "policy-context-not-cited"
    assert grounded_body["retrieval_status"] == "matches-found"
    assert grounded_body["citation_status"] == "no-citations"
    assert grounded_body["citations"]
    assert grounded_body["citations"][0]["excerpt"] == (
        "A support explanation must not change the outcome of a decision."
    )

    capture_llm = FixedResponseLLM("A minimal explanation.")
    monkeypatch.setattr("nexus.entrypoints.api._llm", capture_llm)
    response = client.post(
        "/support/explain",
        json={"decision_id": d.decision_id, "question": "Explain the main reasons."},
    )
    assert response.status_code == 200
    prompt = "\n".join(message.content for message in capture_llm.requests[0].messages)
    assert d.decision_id not in prompt
    assert d.person_id not in prompt
    assert str(d.features) not in prompt
    assert f"score={d.score:.1f}" not in prompt
    assert f"probability={d.probability:.4f}" not in prompt
    assert f"outcome={d.outcome.value}" in prompt
    assert "Explain the main reasons." in prompt
    assert "reason_codes=" in prompt

    monkeypatch.setattr(
        "nexus.entrypoints.api._llm",
        FixedResponseLLM("[decisions-1] This passage supports the explanation."),
    )
    cited_response = client.post(
        "/support/explain",
        json={"decision_id": d.decision_id, "question": "change the outcome to decline"},
    ).json()
    assert cited_response["citation_status"] == "matches-retrieved-chunks"
    assert cited_response["cited_chunk_ids"] == ["decisions-1"]
    assert cited_response["grounding"] == "policy-citation-ids-validated"

    monkeypatch.setattr(
        "nexus.entrypoints.api._llm",
        FixedResponseLLM("[invented-policy-1] Unsupported source."),
    )
    unsupported_response = client.post(
        "/support/explain",
        json={"decision_id": d.decision_id, "question": "change the outcome to decline"},
    )
    assert unsupported_response.status_code == 502
    assert "citation IDs not present" in unsupported_response.json()["detail"]

    after = champ.read_text(encoding="utf-8")
    assert after == before  # champion file untouched


def test_support_status_reports_demo_and_keyword_backend(monkeypatch, tmp_path: Path):
    monkeypatch.setattr("nexus.entrypoints.api._guide_llm", EchoLLM())
    monkeypatch.setattr("nexus.entrypoints.api._llm", EchoLLM())
    monkeypatch.setattr(
        "nexus.entrypoints.api._retriever",
        MarkdownPolicyRetriever(tmp_path / "empty-policy"),
    )

    response = TestClient(app).get("/support/status")

    assert response.status_code == 200
    assert response.json() == {
        "llm_mode": "demo",
        "llm_provider": "echo",
        "llm_data_egress_enabled": False,
        "guide_llm_mode": "demo",
        "retrieval_backend": "keyword-overlap",
        "policy_chunk_count": 0,
    }
