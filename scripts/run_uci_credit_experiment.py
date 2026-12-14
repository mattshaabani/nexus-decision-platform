#!/usr/bin/env python3
"""Train and evaluate local-only research models on UCI credit-card data."""

from __future__ import annotations

import hashlib
import json
import pickle
import sys
from pathlib import Path
from typing import Any

import mlflow
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from nexus.adapters.mlflow_registry import start_run
from nexus.domain.evaluation import bootstrap_gini_person_clustered
from nexus.domain.scorecard import fit_scorecard
from nexus.domain.uci_credit_benchmark import (
    MODEL_FEATURES,
    RAW_FEATURES,
    engineer_features,
)

DATA_PATH = ROOT / "data/research/uci-credit-card-clients/default of credit card clients.xls"
ARTIFACT_DIR = ROOT / "artifacts/research/uci-credit-card-clients"
TARGET = "default payment next month"
ID_COLUMN = "ID"
AUDIT_COLUMN = "SEX"
MODEL_NAMES = {
    "woe_scorecard": "uci-credit-card-woe-scorecard-v1",
    "hist_gradient_boosting": "uci-credit-card-hist-gradient-boosting-v1",
}
SEED = 42


def load_dataset(path: Path = DATA_PATH) -> pd.DataFrame:
    if not path.is_file():
        raise FileNotFoundError(
            f"UCI dataset not found at {path}. Download the official archive first."
        )
    frame = pd.read_excel(path, engine="calamine", header=1)
    required = {ID_COLUMN, TARGET, AUDIT_COLUMN, *RAW_FEATURES}
    missing = sorted(required - set(frame.columns))
    if missing:
        raise ValueError(f"UCI workbook is missing required columns: {missing}")
    if frame[list(required)].isna().any().any():
        raise ValueError("UCI dataset contains missing values in required columns")
    if frame[ID_COLUMN].duplicated().any():
        raise ValueError("Expected one row per unique UCI client ID")
    if not set(frame[TARGET].unique()).issubset({0, 1}):
        raise ValueError(f"Target {TARGET!r} must contain only 0 and 1")
    return frame


def metrics_for(y_true: pd.Series, probabilities: np.ndarray) -> dict[str, float]:
    clipped = np.clip(probabilities, 1e-12, 1 - 1e-12)
    auc = roc_auc_score(y_true, clipped)
    return {
        "gini": float(2 * auc - 1),
        "brier": float(brier_score_loss(y_true, clipped)),
        "log_loss": float(log_loss(y_true, clipped, labels=[0, 1])),
    }


def main() -> int:
    frame = load_dataset()
    y = frame[TARGET].astype(int)

    train_validation, test = train_test_split(
        frame,
        test_size=0.2,
        random_state=SEED,
        stratify=y,
    )
    train, validation = train_test_split(
        train_validation,
        test_size=0.25,
        random_state=SEED + 1,
        stratify=train_validation[TARGET],
    )

    train_features = engineer_features(train)
    scorecard_train = train_features.copy()
    scorecard_train[TARGET] = train[TARGET].astype(int)
    scorecard = fit_scorecard(
        scorecard_train,
        target=TARGET,
        features=list(MODEL_FEATURES),
        min_bin_size=100,
        max_bins=8,
    )

    gradient_boosting = HistGradientBoostingClassifier(
        learning_rate=0.06,
        max_iter=160,
        max_leaf_nodes=15,
        min_samples_leaf=80,
        l2_regularization=2.0,
        early_stopping=False,
        random_state=SEED,
    )
    gradient_boosting.fit(train_features, train[TARGET].astype(int))

    models: dict[str, Any] = {
        "woe_scorecard": scorecard,
        "hist_gradient_boosting": gradient_boosting,
    }

    def predict(model_key: str, rows: pd.DataFrame) -> np.ndarray:
        model = models[model_key]
        features = engineer_features(rows)
        if model_key == "woe_scorecard":
            return model.predict_proba(features)
        return model.predict_proba(features)[:, 1]

    validation_metrics = {
        key: metrics_for(validation[TARGET].astype(int), predict(key, validation))
        for key in models
    }
    test_metrics = {
        key: metrics_for(test[TARGET].astype(int), predict(key, test))
        for key in models
    }
    training_default_rate = float(train[TARGET].mean())
    baseline_validation_metrics = metrics_for(
        validation[TARGET].astype(int),
        np.full(len(validation), training_default_rate),
    )
    baseline_test_metrics = metrics_for(
        test[TARGET].astype(int),
        np.full(len(test), training_default_rate),
    )
    selected_model = min(
        models,
        key=lambda key: (
            validation_metrics[key]["brier"],
            -validation_metrics[key]["gini"],
        ),
    )
    selected_probabilities = predict(selected_model, test)
    selected_bootstrap = bootstrap_gini_person_clustered(
        test[TARGET].to_numpy(dtype=int),
        selected_probabilities,
        test[ID_COLUMN].to_numpy(),
        n_boot=200,
        seed=SEED,
    )

    fairness_by_sex: dict[str, dict[str, float | int]] = {}
    for sex_value, group in test.groupby(AUDIT_COLUMN, sort=True):
        group_probabilities = predict(selected_model, group)
        fairness_by_sex[str(int(sex_value))] = {
            "n": int(len(group)),
            "observed_default_rate": float(group[TARGET].mean()),
            "mean_predicted_probability": float(group_probabilities.mean()),
            **metrics_for(group[TARGET].astype(int), group_probabilities),
        }

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    model_paths: dict[str, Path] = {}
    for key, model in models.items():
        path = ARTIFACT_DIR / f"{key}.pkl"
        path.write_bytes(pickle.dumps(model))
        model_paths[key] = path

    raw_hash = hashlib.sha256(DATA_PATH.read_bytes()).hexdigest()
    summary: dict[str, Any] = {
        "available": True,
        "research_only": True,
        "source": "UCI Machine Learning Repository",
        "source_url": "https://archive.ics.uci.edu/dataset/350/default+of+credit+card+clients",
        "doi": "10.24432/C55S3H",
        "citation": (
            "Yeh, I. (2009). Default of Credit Card Clients. "
            "UCI Machine Learning Repository."
        ),
        "license": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/legalcode",
        "data_sha256": raw_hash,
        "target": TARGET,
        "target_description": "Default payment next month",
        "geography": "Taiwan",
        "observation_period": "2005",
        "temporal_holdout": False,
        "split_method": "stratified random split; one unique client per row",
        "seed": SEED,
        "raw_input_features": list(RAW_FEATURES),
        "features": list(MODEL_FEATURES),
        "feature_engineering": {
            "DELINQUENCY_MONTHS_6M": "Count of monthly repayment statuses greater than zero.",
            "WORST_DELINQUENCY_6M": (
                "Maximum positive monthly repayment delay; "
                "non-positive codes map to zero."
            ),
            "RECENT_DELINQUENCY_FLAG": "Whether the latest repayment status is greater than zero.",
            "AVG_BILL_TO_LIMIT_6M": "Mean monthly bill divided by credit limit.",
            "MAX_BILL_TO_LIMIT_6M": "Maximum monthly bill divided by credit limit.",
            "AVG_LOG_PAYMENT_TO_BILL_6M": (
                "Mean log1p(payment / positive bill) over months with positive bills."
            ),
        },
        "excluded_from_scoring": [ID_COLUMN, "AGE", "EDUCATION", "MARRIAGE", AUDIT_COLUMN],
        "audit_only_features": [AUDIT_COLUMN],
        "counts": {
            "total": int(len(frame)),
            "train": int(len(train)),
            "validation": int(len(validation)),
            "test": int(len(test)),
            "train_defaults": int(train[TARGET].sum()),
            "validation_defaults": int(validation[TARGET].sum()),
            "test_defaults": int(test[TARGET].sum()),
        },
        "feature_defaults": {
            name: float(value) for name, value in train[list(RAW_FEATURES)].median().items()
        },
        "models": {
            key: {
                "model_version": MODEL_NAMES[key],
                "artifact": model_paths[key].name,
                "artifact_sha256": hashlib.sha256(model_paths[key].read_bytes()).hexdigest(),
                "validation_metrics": validation_metrics[key],
                "test_metrics": test_metrics[key],
            }
            for key in models
        },
        "constant_prevalence_baseline": {
            "probability": training_default_rate,
            "validation_metrics": baseline_validation_metrics,
            "test_metrics": baseline_test_metrics,
        },
        "selected_model_key": selected_model,
        "selection_metric": "lowest validation Brier score; test set not used for selection",
        "selected_test_gini_ci_95": {
            "low": float(selected_bootstrap.low),
            "high": float(selected_bootstrap.high),
            "n_boot": int(selected_bootstrap.n_boot),
        },
        "fairness_by_sex_audit_only": fairness_by_sex,
        "limitations": [
            "Historical Taiwanese credit-card data; not Iranian BNPL data.",
            "Random holdout only; no application-time temporal holdout is available.",
            "Metrics are research benchmarks, not production validation or approval thresholds.",
            "Sex is excluded from scoring and reported only as a research audit variable.",
        ],
    }

    tracking_db = ROOT / "artifacts/research/mlflow.db"
    tracking_uri = f"sqlite:///{tracking_db.as_posix()}"

    summary_path = ARTIFACT_DIR / "summary.json"
    with start_run(
        experiment_name="nexus-public-credit-benchmark",
        run_name="uci-credit-card-clients-seed-42",
        tracking_uri=tracking_uri,
    ):
        active_run = mlflow.active_run()
        if active_run is None:
            raise RuntimeError("MLflow did not create an active experiment run")
        summary["mlflow_run_id"] = active_run.info.run_id
        summary_path.write_text(
            json.dumps(summary, indent=2, sort_keys=True, allow_nan=False),
            encoding="utf-8",
        )
        mlflow.log_params(
            {
                "dataset": "UCI Default of Credit Card Clients",
                "dataset_doi": summary["doi"],
                "dataset_license": summary["license"],
                "data_sha256": raw_hash,
                "target": TARGET,
                "seed": SEED,
                "split_method": summary["split_method"],
                "temporal_holdout": False,
                "excluded_from_scoring": ",".join(summary["excluded_from_scoring"]),
                "features": ",".join(MODEL_FEATURES),
                "selected_model_key": selected_model,
                "selection_metric": summary["selection_metric"],
            }
        )
        logged_metrics = {
                f"{key}_{split}_{metric}": value
                for split, results in (
                    ("validation", validation_metrics),
                    ("test", test_metrics),
                )
                for key, values in results.items()
                for metric, value in values.items()
            }
        logged_metrics.update(
            {
                f"constant_prevalence_{split}_{metric}": value
                for split, results in (
                    ("validation", baseline_validation_metrics),
                    ("test", baseline_test_metrics),
                )
                for metric, value in results.items()
            }
        )
        mlflow.log_metrics(logged_metrics)
        mlflow.log_metric("test_selected_gini_ci_95_low", selected_bootstrap.low)
        mlflow.log_metric("test_selected_gini_ci_95_high", selected_bootstrap.high)
        mlflow.log_artifact(str(summary_path))
        for path in model_paths.values():
            mlflow.log_artifact(str(path), artifact_path="models")

    print(json.dumps(summary, indent=2, sort_keys=True))
    print(f"MLflow tracking URI: {tracking_uri}")
    print(f"Local model summary: {summary_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
