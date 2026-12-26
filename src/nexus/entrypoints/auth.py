"""OIDC/JWKS authentication and route-scope authorization."""

from __future__ import annotations

import os
from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated
from urllib.parse import urlparse

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient


@dataclass(frozen=True)
class Principal:
    subject: str
    tenant_id: str
    scopes: frozenset[str]
    development: bool = False


_bearer = HTTPBearer(auto_error=False)


@lru_cache(maxsize=8)
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(url, cache_keys=True)


def _unauthorized(detail: str = "Authentication is required") -> HTTPException:
    return HTTPException(
        status_code=401,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def require_principal(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Principal:
    mode = os.getenv("NEXUS_AUTH_MODE", "oidc").strip().lower()
    if mode == "development":
        return Principal(
            subject="local-development",
            tenant_id=os.getenv("NEXUS_DEV_TENANT_ID", "local"),
            scopes=frozenset(os.getenv("NEXUS_DEV_SCOPES", "*").split()),
            development=True,
        )
    if mode != "oidc":
        raise HTTPException(status_code=503, detail="Invalid NEXUS_AUTH_MODE")
    if credentials is None:
        raise _unauthorized()

    issuer = os.getenv("NEXUS_OIDC_ISSUER", "").strip()
    audience = os.getenv("NEXUS_OIDC_AUDIENCE", "").strip()
    jwks_url = os.getenv("NEXUS_OIDC_JWKS_URL", "").strip()
    if not issuer or not audience or not jwks_url:
        raise HTTPException(
            status_code=503,
            detail="OIDC issuer, audience, and JWKS URL must be configured",
        )
    parsed_jwks = urlparse(jwks_url)
    if parsed_jwks.scheme != "https" or not parsed_jwks.netloc:
        raise HTTPException(status_code=503, detail="OIDC JWKS URL must use HTTPS")

    algorithms = [
        item.strip()
        for item in os.getenv("NEXUS_OIDC_ALGORITHMS", "RS256").split(",")
        if item.strip()
    ]
    if not algorithms or any(item not in {"RS256", "ES256"} for item in algorithms):
        raise HTTPException(status_code=503, detail="Unsupported OIDC signing algorithm")

    try:
        signing_key = _jwks_client(jwks_url).get_signing_key_from_jwt(
            credentials.credentials
        ).key
        claims = jwt.decode(
            credentials.credentials,
            signing_key,
            algorithms=algorithms,
            audience=audience,
            issuer=issuer,
            options={"require": ["exp", "iss", "sub", "aud"]},
        )
    except (jwt.PyJWTError, OSError, ValueError) as exc:
        raise _unauthorized("Invalid or unverifiable bearer token") from exc

    tenant_claim = os.getenv("NEXUS_OIDC_TENANT_CLAIM", "tenant_id")
    tenant_id = claims.get(tenant_claim)
    subject = claims.get("sub")
    if not isinstance(tenant_id, str) or not tenant_id.strip():
        raise _unauthorized("Bearer token has no valid tenant identity")
    if not isinstance(subject, str) or not subject.strip():
        raise _unauthorized("Bearer token has no valid subject")

    raw_scopes = claims.get("scope", claims.get("scp", ""))
    if isinstance(raw_scopes, str):
        scopes = frozenset(raw_scopes.split())
    elif isinstance(raw_scopes, list) and all(
        isinstance(scope, str) for scope in raw_scopes
    ):
        scopes = frozenset(raw_scopes)
    else:
        raise _unauthorized("Bearer token has invalid scope claims")

    return Principal(subject=subject, tenant_id=tenant_id, scopes=scopes)


def require_scope(scope: str) -> Callable[..., Principal]:
    def dependency(
        principal: Annotated[Principal, Depends(require_principal)],
    ) -> Principal:
        if scope not in principal.scopes and not (
            principal.development and "*" in principal.scopes
        ):
            raise HTTPException(status_code=403, detail="Insufficient permission")
        return principal

    return dependency
