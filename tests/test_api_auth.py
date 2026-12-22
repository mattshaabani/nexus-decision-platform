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
