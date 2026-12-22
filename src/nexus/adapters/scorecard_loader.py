"""Load scorecards as versioned, fingerprint-verified snapshots."""

from __future__ import annotations

import hashlib
import pickle
import re
from dataclasses import dataclass
from pathlib import Path

from nexus.adapters.champion_store import ChampionStore
from nexus.domain.scorecard.scorecard import Scorecard


@dataclass(frozen=True)
class ScorecardSnapshot:
    model_version: str
    artifact_sha256: str
    scorecard: Scorecard


class ScorecardLoader:
    def __init__(
        self,
        champion_store: ChampionStore,
        baseline_path: str | Path,
        baseline_version: str,
        *,
        allow_baseline: bool = True,
    ) -> None:
        self._champion_store = champion_store
        self._baseline_path = Path(baseline_path)
        self._baseline_version = baseline_version
        self._allow_baseline = allow_baseline
        self._cache: dict[tuple[str, str], Scorecard] = {}

    def load_current(self) -> ScorecardSnapshot:
        champion = self._champion_store.get()
        if champion is None:
            if not self._allow_baseline:
                raise FileNotFoundError("No tenant champion has been registered")
            version = self._baseline_version
            expected_hash = None
        else:
            version = champion.get("model_version")
            expected_hash = champion.get("artifact_hash")
            if not isinstance(version, str) or not version.strip():
                raise ValueError("Champion registry has no valid model_version")
            if re.fullmatch(r"[A-Za-z0-9._-]+", version) is None:
                raise ValueError("Champion registry model_version contains invalid characters")
            if (
                not isinstance(expected_hash, str)
                or re.fullmatch(r"[0-9a-f]{64}", expected_hash) is None
            ):
                raise ValueError("Champion registry has no valid SHA-256 artifact_hash")
            return self.load_version(version, expected_hash)

        return self._load(version, self._baseline_path, expected_hash)

    def load_version(self, version: str, expected_hash: str) -> ScorecardSnapshot:
        if re.fullmatch(r"[A-Za-z0-9._-]+", version) is None:
            raise ValueError("Model version contains invalid characters")
        if re.fullmatch(r"[0-9a-f]{64}", expected_hash) is None:
            raise ValueError("Expected artifact hash must be a SHA-256 hex digest")
        path = self._baseline_path.with_name(f"scorecard_{version}.pkl")
        return self._load(version, path, expected_hash)

    def _load(
        self, version: str, path: Path, expected_hash: str | None
    ) -> ScorecardSnapshot:
        try:
            artifact = path.read_bytes()
        except FileNotFoundError as exc:
            raise FileNotFoundError(
                f"Scorecard artifact for model {version!r} not found at {path}"
            ) from exc

        actual_hash = hashlib.sha256(artifact).hexdigest()
        if expected_hash is not None and actual_hash != expected_hash:
            raise ValueError(
                f"Scorecard artifact hash mismatch for model {version!r}"
            )

        cache_key = (version, actual_hash)
        scorecard = self._cache.get(cache_key)
        if scorecard is None:
            try:
                loaded = pickle.loads(artifact)
            except (
                pickle.UnpicklingError,
                EOFError,
                AttributeError,
                ImportError,
                ModuleNotFoundError,
            ) as exc:
                raise ValueError(f"Unable to load scorecard artifact at {path}") from exc
            if not isinstance(loaded, Scorecard):
                raise ValueError(f"Artifact at {path} is not a Nexus Scorecard")
            scorecard = loaded
            self._cache[cache_key] = scorecard

        return ScorecardSnapshot(
            model_version=version,
            artifact_sha256=actual_hash,
            scorecard=scorecard,
        )
