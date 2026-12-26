import pytest
from fastapi.testclient import TestClient

from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.domain.models import Decision, DecisionOutcome
from nexus.domain.policy import PolicyConfig
from nexus.entrypoints import api


def test_threshold_preview_uses_fixed_probabilities_and_never_writes(tmp_path, monkeypatch):
    store = SqliteDecisionStore(tmp_path / "demo.db")
    monkeypatch.setattr(api, "_store", store)
    monkeypatch.setattr(api, "_active_policy", lambda _: (PolicyConfig(), "v1"))
    client = TestClient(api.app)
    assert client.post("/policy/preview", json={}).json()["count"] == 0
    for i, pd in enumerate([0.01, 0.08, 0.10, 0.18, 0.21, 0.50]):
        store.save(
            Decision(
                decision_id=f"case-{i}",
                person_id="private-ref",
                score=550,
                probability=pd,
                model_version="old" if i == 0 else "new",
                outcome=DecisionOutcome.DECLINE,
                tenant_id="other" if i == 5 else "local",
            )
        )
    before = store.db_path.read_bytes()
    response = client.post(
        "/policy/preview", json={"proposed": {"approve_max_pd": 0.1, "refer_max_pd": 0.21}}
    )
    result = response.raise_for_status().json()
    assert result["count"] == 5 and result["changed"] == 2
    assert result["model_count"] == 2 and result["version"] == "v1"
    assert result["transitions"] == {
        "approve": {"approve": 1, "refer": 0, "decline": 0},
        "refer": {"approve": 1, "refer": 1, "decline": 0},
        "decline": {"approve": 0, "refer": 1, "decline": 1},
    }
    assert "private-ref" not in response.text and "case-" not in response.text
    assert store.db_path.read_bytes() == before


@pytest.mark.parametrize(
    "body",
    [
        {"tenant_id": "other"},
        {"proposed": {"approve_max_pd": 0.2, "refer_max_pd": 0.2}},
        {"proposed": {"approve_max_pd": False, "refer_max_pd": 0.5}},
        {"proposed": {"approve_max_pd": 0.2, "refer_max_pd": 1.1}},
    ],
)
def test_preview_rejects_invalid_settings(body):
    assert TestClient(api.app).post("/policy/preview", json=body).status_code == 422
