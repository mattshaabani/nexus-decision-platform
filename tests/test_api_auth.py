from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.domain.models import Decision, DecisionOutcome
from nexus.entrypoints import api, auth


class FixedJwksClient:
    def __init__(self, public_key):
        self.public_key = public_key

    def get_signing_key_from_jwt(self, _token):
        return SimpleNamespace(key=self.public_key)


def _token(private_key, tenant_id: str, scopes: str) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "iss": "https://issuer.example",
            "aud": "nexus-api",
            "sub": "client-1",
            "tenant_id": tenant_id,
            "scope": scopes,
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-key"},
    )


def _configure_oidc(monkeypatch, private_key):
    monkeypatch.setenv("NEXUS_AUTH_MODE", "oidc")
    monkeypatch.setenv("NEXUS_OIDC_ISSUER", "https://issuer.example")
    monkeypatch.setenv("NEXUS_OIDC_AUDIENCE", "nexus-api")
    monkeypatch.setenv("NEXUS_OIDC_JWKS_URL", "https://issuer.example/.well-known/jwks")
    monkeypatch.setattr(
        auth,
        "_jwks_client",
        lambda _url: FixedJwksClient(private_key.public_key()),
    )


def test_missing_bearer_token_is_rejected(monkeypatch):
    monkeypatch.setenv("NEXUS_AUTH_MODE", "oidc")

    response = TestClient(api.app).get("/support/status")

    assert response.status_code == 401


def test_decision_reads_are_tenant_scoped_and_require_scope(
    tmp_path, monkeypatch
):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    _configure_oidc(monkeypatch, private_key)
    store = SqliteDecisionStore(tmp_path / "decisions.db")
    store.save(
        Decision(
            decision_id="decision-a",
            person_id="person-a",
            tenant_id="tenant-a",
            model_version="v1",
            score=600,
            probability=0.1,
            outcome=DecisionOutcome.APPROVE,
        )
    )
    monkeypatch.setattr(api, "_store", store)
    client = TestClient(api.app)

    owner = client.get(
        "/decisions/decision-a",
        headers={"Authorization": f"Bearer {_token(private_key, 'tenant-a', 'decision:read')}"},
    )
    other_tenant = client.get(
        "/decisions/decision-a",
        headers={"Authorization": f"Bearer {_token(private_key, 'tenant-b', 'decision:read')}"},
    )
    insufficient_scope = client.get(
        "/decisions/decision-a",
        headers={"Authorization": f"Bearer {_token(private_key, 'tenant-a', 'model:read')}"},
    )

    assert owner.status_code == 200
    assert other_tenant.status_code == 404
    assert insufficient_scope.status_code == 403

    def queue(tenant, scope):
        return client.get(
            "/decisions", headers={"Authorization": f"Bearer {_token(private_key, tenant, scope)}"}
        )

    assert queue("tenant-b", "decision:read").json() == []
    assert queue("tenant-a", "model:read").status_code == 403
    assert queue("tenant-a", "decision:read").json()[0]["decision_id"] == "decision-a"


def test_applicant_cannot_fetch_internal_scores_or_operator_queue(monkeypatch):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    _configure_oidc(monkeypatch, key)
    client = TestClient(api.app)
    token = _token(key,"tenant-a","application:create")
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/decisions",headers=headers).status_code == 403
    data = {"person_id":"opaque","income":62000,"age":38,"utilisation":0.28}
    assert client.post("/score",headers=headers,json=data).status_code == 403
    response = client.post("/applications/guidance",headers=headers,json={"topic":"review"})
    assert response.status_code == 200
    assert client.post("/decisions/search", headers=headers, json={}).status_code == 403
    assert client.post("/policy/preview", headers=headers, json={}).status_code == 403


def test_session_is_derived_from_verified_identity(monkeypatch):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    _configure_oidc(monkeypatch, key)
    client = TestClient(api.app)
    assert client.get("/session").status_code == 401
    token = _token(key,"partner-a","decision:read policy:preview")
    response = client.get("/session",headers={"Authorization":f"Bearer {token}"})
    assert response.headers["cache-control"]=="no-store"
    assert response.json()=={
        "development":False, "tenant_id":"partner-a",
        "scopes":["decision:read","policy:preview"],
    }


def test_demo_session_is_explicit():
    response = TestClient(api.app).get("/session")
    assert response.json()=={"development":True,"tenant_id":"local","scopes":["*"]}


def test_restricted_demo_session(monkeypatch):
    monkeypatch.setenv("NEXUS_DEV_SCOPES", "application:create")
    client = TestClient(api.app)
    assert client.get("/session").json()["scopes"] == ["application:create"]
    assert client.get("/decisions").status_code == 403
    assert client.post("/policy/preview", json={}).status_code == 403
    assert client.post("/applications/guidance", json={"topic":"review"}).status_code == 200


def test_wildcard_is_not_an_oidc_permission(monkeypatch):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    _configure_oidc(monkeypatch, key)
    token = _token(key, "partner-a", "*")
    response = TestClient(api.app).get("/decisions",headers={"Authorization":f"Bearer {token}"})
    assert response.status_code == 403
