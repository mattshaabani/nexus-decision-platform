import pytest


@pytest.fixture(autouse=True)
def local_development_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("NEXUS_AUTH_MODE", "development")
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "local")
    monkeypatch.delenv("NEXUS_DEV_SCOPES", raising=False)
