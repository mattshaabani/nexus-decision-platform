import hashlib
import json
import pickle

import numpy as np
from fastapi.testclient import TestClient
from sklearn.dummy import DummyClassifier

from nexus.domain.uci_credit_benchmark import RAW_FEATURES
from nexus.entrypoints import api


def _register_test_model(tmp_path, monkeypatch):
    features = np.zeros((2, len(RAW_FEATURES)))
    model = DummyClassifier(strategy="constant", constant=1).fit(features, [0, 1])
    artifact = pickle.dumps(model)
    artifact_path = tmp_path / "test-model.pkl"
    artifact_path.write_bytes(artifact)
    summary_path = tmp_path / "summary.json"
    summary_path.write_text(
        json.dumps(
            {
                "available": True,
                "research_only": True,
                "target_description": "Default payment next month",
                "models": {
                    "hist_gradient_boosting": {
                        "artifact": artifact_path.name,
                        "artifact_sha256": hashlib.sha256(artifact).hexdigest(),
                        "model_version": "test-model-v1",
                    }
                },
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(api, "BENCHMARK_DIR", tmp_path)
    monkeypatch.setattr(api, "BENCHMARK_SUMMARY_PATH", summary_path)


def _benchmark_features():
    return {name: 0.0 for name in RAW_FEATURES}


def test_research_score_is_separate_from_credit_decision_api(tmp_path, monkeypatch):
    _register_test_model(tmp_path, monkeypatch)

    with TestClient(api.app) as client:
        response = client.post(
            "/research/credit-benchmark/score",
            json={
                "model_key": "hist_gradient_boosting",
                "features": _benchmark_features(),
            },
        )

    assert response.status_code == 200
    assert response.json() == {
        "research_only": True,
        "decision_created": False,
        "model_key": "hist_gradient_boosting",
        "model_version": "test-model-v1",
        "probability": 1.0,
        "target_description": "Default payment next month",
    }


def test_research_score_rejects_missing_or_unexpected_features(tmp_path, monkeypatch):
    _register_test_model(tmp_path, monkeypatch)
    features = _benchmark_features()
    features["unapproved_feature"] = 1.0
    features.pop("PAY_0")

    with TestClient(api.app) as client:
        response = client.post(
            "/research/credit-benchmark/score",
            json={"model_key": "hist_gradient_boosting", "features": features},
        )

    assert response.status_code == 422
    assert response.json()["detail"]["missing_features"] == ["PAY_0"]
    assert response.json()["detail"]["unexpected_features"] == ["unapproved_feature"]


def test_research_score_rejects_artifact_checksum_mismatch(tmp_path, monkeypatch):
    _register_test_model(tmp_path, monkeypatch)
    (tmp_path / "test-model.pkl").write_bytes(b"tampered")

    with TestClient(api.app) as client:
        response = client.post(
            "/research/credit-benchmark/score",
            json={
                "model_key": "hist_gradient_boosting",
                "features": _benchmark_features(),
            },
        )

    assert response.status_code == 503
    assert "checksum mismatch" in response.json()["detail"]
