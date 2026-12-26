import json
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from typer.testing import CliRunner

from nexus.adapters.provider_policy import read_policy, tenant_directory
from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.entrypoints import api, auth
from nexus.entrypoints.cli import app

DEFAULT = dict(policy_version="demo-1", approve_max_pd=0.08, refer_max_pd=0.18, default_lgd=0.45)


@pytest.mark.parametrize(
    "invalid",
    [
        {"approve_max_pd": True},
        {"refer_max_pd": 0.08},
        {"approve_max_pd": -0.1},
        {"refer_max_pd": 1.1},
        {"default_lgd": float("nan")},
        {"default_lgd": "0.5"},
        {"policy_version": " "},
        {"unknown": 1},
    ],
)
def test_strict_policy(tmp_path, invalid):
    path = tmp_path / "policy.json"
    path.write_text(json.dumps({**DEFAULT, **invalid}))
    with pytest.raises(ValueError):
        read_policy(path)


def test_cli_rejects_duplicates_and_incomplete_documents(tmp_path):
    path = tmp_path / "policy.json"
    for content in ["{}", json.dumps(DEFAULT)[:-1] + ', "default_lgd":0.1}']:
        path.write_text(content)
        assert CliRunner().invoke(app, ["policy-check", str(path)]).exit_code == 2
    path.write_text(json.dumps(DEFAULT))
    result = CliRunner().invoke(app, ["policy-check", str(path)])
    assert result.exit_code == 0
    assert json.loads(result.stdout)["policy_version"] == "demo-1"


def test_tenant_policy_replay_and_retry(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    tenant = "alpha"

    def principal():
        return auth.Principal(
            "test",
            tenant,
            frozenset(
                {"decision:create", "decision:read", "decision:replay", "application:create"}
            ),
        )

    monkeypatch.setitem(api.app.dependency_overrides, auth.require_principal, principal)
    monkeypatch.setattr(api, "_store", SqliteDecisionStore(tmp_path / "db"))
    scorecard = SimpleNamespace(
        score_one=lambda _: SimpleNamespace(
            score=550, probability=0.12, reason_codes=["RC:LOW_INCOME"]
        )
    )
    snapshot = SimpleNamespace(scorecard=scorecard, model_version="fixed", artifact_sha256="a" * 64)
    loader = SimpleNamespace(load_current=lambda: snapshot, load_version=lambda *_: snapshot)
    monkeypatch.setattr(api, "_tenant_model_loader", lambda _: loader)
    client = TestClient(api.app)
    case = dict(income=55000, age=34, utilisation=0.2, ead=10000)
    body = dict(case, person_id="person")
    headers = {"Idempotency-Key": str(uuid4())}

    def submit():
        return client.post("/score", json=body, headers=headers)

    assert submit().status_code == 503
    assert client.get("/decisions").json() == []
    path = tenant_directory(tenant) / "policy.json"
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps(DEFAULT))
    first = submit().raise_for_status().json()
    assert first["outcome"] == "refer"
    assert first["expected_loss"] == pytest.approx(540)
    tenant = "beta"
    assert submit().status_code == 503
    other = tenant_directory(tenant) / "policy.json"
    other.parent.mkdir(parents=True)
    other.write_text(json.dumps(dict(DEFAULT, approve_max_pd=0.14, policy_version="beta-1")))
    assert submit().json()["outcome"] == "approve"
    tenant = "alpha"
    path.write_text(json.dumps(dict(DEFAULT, refer_max_pd=0.11, policy_version="demo-2")))
    assert client.post("/applications", json=case).json()["outcome"] == "decline"
    assert submit().json() == first
    url = "/decisions/" + first["decision_id"]
    assert client.get(url).json()["policy_config"]["refer_max_pd"] == 0.18
    current = client.post(url + "/replay", json={"mode": "counterfactual"}).json()
    assert current["replay_outcome"] == "decline" and current["policy_version"] == "demo-2"
    path.write_text("{}")
    original = client.post(url + "/replay", json={"mode": "historical"}).json()
    assert original["replay_outcome"] == "refer" and original["policy_version"] == "demo-1"
    assert client.post(url + "/replay").status_code == 503
    assert client.post("/applications", json=case).status_code == 503
