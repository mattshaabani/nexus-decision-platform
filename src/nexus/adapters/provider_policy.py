"""Strict, provider-owned policy snapshots for authenticated scoring."""

import hashlib
import json
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field

from nexus.domain.policy import PolicyConfig


def tenant_directory(tenant_id: str) -> Path:
    key = hashlib.sha256(tenant_id.encode("utf-8")).hexdigest()
    return Path("artifacts") / "tenants" / key


class PolicyDocument(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False, frozen=True)
    policy_version: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$")
    approve_max_pd: float = Field(ge=0, le=1)
    refer_max_pd: float = Field(ge=0, le=1)
    default_lgd: float = Field(ge=0, le=1)

    def snapshot(self) -> tuple[PolicyConfig, str]:
        if self.approve_max_pd >= self.refer_max_pd:
            raise ValueError("Approval threshold must be below referral threshold")
        return (
            PolicyConfig(self.approve_max_pd, self.refer_max_pd, self.default_lgd),
            self.policy_version,
        )


def _unique_fields(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate policy field")
    return result


def read_policy(path: Path) -> tuple[PolicyConfig, str]:
    data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=_unique_fields)
    return PolicyDocument.model_validate(data).snapshot()
