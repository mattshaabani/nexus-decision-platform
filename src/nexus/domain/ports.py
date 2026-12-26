"""Ports (interfaces) that adapters must implement."""

from __future__ import annotations

from collections.abc import Iterator, Mapping
from typing import Any, Protocol, runtime_checkable

from nexus.domain.models import Decision, GateResult, ModelCard


@runtime_checkable
class ModelRegistryPort(Protocol):
    def get_champion(self) -> str | None: ...
    def register_candidate(
        self, model_version: str, artifact_uri: str, metrics: dict[str, Any]
    ) -> None: ...
    def promote_to_champion(self, model_version: str) -> None: ...


@runtime_checkable
class ChampionStorePort(Protocol):
    """Persistence port for the current champion snapshot."""

    def get(self) -> dict[str, Any] | None: ...

    def set(
        self,
        model_version: str,
        metrics: dict[str, float],
        *,
        artifact_hash: str,
        extra: dict[str, Any] | None = None,
    ) -> None: ...


@runtime_checkable
class DecisionStorePort(Protocol):
    def guarantee_history(self, tenant_id: str, decision_id: str) -> list[dict]: ...
    def record_guarantee(
        self, tenant_id: str, decision_id: str, actor: str, status: str, revision: int
    ) -> bool: ...
    def save(self, decision: Decision) -> None: ...
    def get_request(self, tenant_id: str, key: str) -> Decision | None: ...
    def save_once(self, decision: Decision, key: str | None) -> Decision: ...
    def search(
        self,
        tenant_id: str,
        limit: int,
        *,
        person_id: str | None = None,
        decision_id: str | None = None,
        outcome: str | None = None,
        guarantee_required: bool | None = None,
        before: tuple[str, str] | None = None,
    ) -> list[dict]: ...
    def dashboard(self, tenant_id: str) -> dict: ...
    def recent(self, tenant_id: str, limit: int) -> list[dict]: ...
    def get(self, decision_id: str, tenant_id: str) -> Decision | None: ...
    def list_by_person(self, person_id: str, limit: int, tenant_id: str) -> list[Decision]: ...


@runtime_checkable
class QualityGatePort(Protocol):
    def evaluate(self, model_version: str, metrics: dict[str, float]) -> GateResult: ...
    def produce_model_card(self, model_version: str, gate_result: GateResult) -> ModelCard: ...


class ProviderSource(Protocol):
    """One provider-controlled stream. Each implementation owns connection cleanup."""

    def rows(self) -> Iterator[Mapping[str, object]]: ...
