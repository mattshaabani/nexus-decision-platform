#!/usr/bin/env python3
"""Train scorecard → evaluate OOT → quality gate (Phase 1 demo)."""

from __future__ import annotations

import argparse
import hashlib
import os
import pickle
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from nexus.adapters.champion_store import ChampionStore
from nexus.adapters.config_loader import load_gate_thresholds, load_policy_config
from nexus.adapters.provider_policy import PolicyDocument
from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.application.promote import evaluate_challenger, promote_if_passed
from nexus.application.scoring import score_application
from nexus.domain.cohorts import evaluate_cohorts, render_cohorts
from nexus.domain.evaluation import (
    bootstrap_gini_person_clustered,
    evaluate_predictions,
    out_of_time_split,
    person_split_overlap,
)
from nexus.domain.fairness import four_fifths_and_eo
from nexus.domain.model_card import build_model_card, render_model_card_markdown
from nexus.domain.monitoring import monitor_scores
from nexus.domain.scorecard import fit_scorecard


def make_synthetic(n: int = 3000, seed: int = 42, n_persons: int = 1000) -> pd.DataFrame:
    """Person-consistent panel: each person has stable traits; multiple apps over time."""
    rng = np.random.default_rng(seed)
    dates = pd.date_range("2022-01-01", periods=n, freq="D")

    # Stable person attributes
    base_income = rng.normal(55_000, 15_000, n_persons).clip(12_000, 180_000)
    base_age = rng.integers(22, 60, n_persons)
    base_util = rng.uniform(0.05, 0.85, n_persons)
    protected = rng.integers(0, 2, n_persons)

    person_id = rng.integers(0, n_persons, n)
    # Mild time noise around person baseline (not a new person each row)
    income = (base_income[person_id] + rng.normal(0, 2_000, n)).clip(12_000, 200_000)
    age = (base_age[person_id] + ((dates.year - 2022) * 0 + 0)).astype(int)  # age fixed in demo
    util = np.clip(base_util[person_id] + rng.normal(0, 0.05, n), 0.0, 1.0)

    logit = (
        -1.8
        - 0.000035 * (income - 55_000)
        - 0.025 * (age - 40)
        + 1.4 * util
        + 0.15 * protected[person_id]  # small group effect for fairness demos
    )
    p = 1 / (1 + np.exp(-logit))
    y = rng.binomial(1, p)

    return pd.DataFrame(
        {
            "person_id": person_id,
            "application_date": dates,
            "income": income,
            "age": age,
            "utilisation": util,
            "default": y,
            "protected": protected[person_id],
        }
    )


def save_candidate(path: Path, payload: bytes) -> None:
    """Never replace a previously published version with different bytes."""
    try:
        with path.open("xb") as stream:
            stream.write(payload)
    except FileExistsError:
        if path.read_bytes() != payload:
            raise ValueError(
                f"Different model already exists at {path}. Use a new version."
            ) from None


seed = 42


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--evaluate-only",
        action="store_true",
        help="Evaluate without writing artifacts, promotion, audit logs or MLflow",
    )
    args = parser.parse_args()
    policy, version = PolicyDocument.model_validate(load_policy_config()).snapshot()

    print("1. Generate synthetic data")
    df = make_synthetic(seed=seed)

    print("2. OOT split (train ≤ 2023-06, OOT ≥ 2023-08 — embargo July)")
    train, oot = out_of_time_split(
        df,
        "application_date",
        train_end="2023-06-30",
        oot_start="2023-08-01",
    )
    print(f"   train={len(train)}  oot={len(oot)}")
    ov = person_split_overlap(train["person_id"].values, oot["person_id"].values)
    print(
        f"   persons train={ov.n_train_persons} oot={ov.n_oot_persons} "
        f"overlap={ov.n_overlap_persons} ({ov.overlap_rate_oot:.1%} of OOT)"
    )

    features = ["income", "age", "utilisation"]
    print(f"3. Fit scorecard on train ({features})")
    sc = fit_scorecard(
        train,
        target="default",
        features=features,
        min_bin_size=40,
        max_bins=8,
    )
    for f, c in sc.coefficients.items():
        print(f"   coef[{f}] = {c:.4f}")

    print("4. Score OOT")
    proba = sc.predict_proba(oot)
    scores = sc.score(oot)
    y_oot = oot["default"].values
    pids = oot["person_id"].values

    ev = evaluate_predictions(y_oot, proba, person_ids=pids)
    print(
        f"   Gini={ev.gini:.4f}  Brier={ev.brier:.4f}  n_obs={ev.n_obs}  n_persons={ev.n_persons}"
    )
    print(f"   score range: {scores.min():.1f} – {scores.max():.1f}")

    print("4b. Monitoring (train scores vs OOT scores)")
    train_scores = sc.score(train)
    mon = monitor_scores(
        baseline_scores=train_scores,
        live_scores=scores,
        live_y=y_oot,
        live_proba=proba,
        baseline_gini=evaluate_predictions(train["default"].values, sc.predict_proba(train)).gini,
        psi_threshold=0.20,
        gini_drop_max=0.08,
    )
    print(
        f"   PSI={mon.psi_score:.4f}  gini_live={mon.gini_live:.4f}  "
        f"gini_base={mon.gini_baseline:.4f}   ECE={mon.ece:.4f}"
    )
    if mon.alerts:
        for a in mon.alerts:
            print(f"   ALERT: {a}")
    else:
        print("   no alerts")

    print("4c. Retrain policy")
    from nexus.domain.retrain_policy import evaluate_retrain_triggers

    retrain = evaluate_retrain_triggers(mon, psi_trigger=0.20, gini_drop_trigger=0.08)
    print(f"   should_retrain={retrain.should_retrain}")
    for r in retrain.reasons:
        print(f"   reason: {r}")

    boot = bootstrap_gini_person_clustered(y_oot, proba, pids, n_boot=200, seed=seed)
    print(
        f"   Gini 95% CI (person bootstrap)=[{boot.low:.4f}, {boot.high:.4f}]  n_boot={boot.n_boot}"
    )

    print(
        f"5. Policy {version} approval < {policy.approve_max_pd:.2%}, "
        f"referral < {policy.refer_max_pd:.2%}"
    )
    diagnostics = render_cohorts(
        evaluate_cohorts(
            training_people=train["person_id"].to_numpy(),
            training_labels=train["default"].to_numpy(),
            people=pids,
            labels=y_oot,
            probabilities=proba,
            policy=policy,
        )
    )
    print(diagnostics)
    print("5b. Fairness (person-level)")
    fair = four_fifths_and_eo(
        pids,
        y_oot,
        proba,
        oot["protected"].values,
        approve_threshold=policy.approve_max_pd,
    )
    print(
        f"   four_fifths={fair.four_fifths_ratio:.3f}  eo_gap={fair.eo_gap:.3f}  "
        f"n_a={fair.n_persons_a} n_b={fair.n_persons_b}  reliable={fair.reliable}"
    )
    if fair.note:
        print(f"   note: {fair.note}")

    print("6. Quality gate (champion–challenger)")
    # Serialize the exact model artifact before evaluation and bind promotion to its digest.
    out = Path("artifacts")
    artifact_bytes = pickle.dumps(sc)
    artifact_hash = hashlib.sha256(artifact_bytes).hexdigest()

    metrics = {
        "gini": ev.gini,
        "brier": ev.brier,
        "psi": mon.psi_score,
    }
    if fair.reliable:
        metrics.update(four_fifths_ratio=fair.four_fifths_ratio, eo_gap=fair.eo_gap)
    thresholds = load_gate_thresholds()
    store = ChampionStore("artifacts/champion.json")
    model_version = "scorecard-v0.1.0"
    baseline = out / f"scorecard_{model_version}.pkl"
    if store.get() or (baseline.exists() and baseline.read_bytes() != artifact_bytes):
        model_version = f"scorecard-{artifact_hash}"
    pkl_path = out / f"scorecard_{model_version}.pkl"
    gate = evaluate_challenger(
        model_version,
        metrics,
        store,
        thresholds=thresholds,
        artifact_hash=artifact_hash,
    )
    print(f"   gate={gate.status.value.upper()}")
    for m in gate.metrics:
        flag = "OK" if m.passed else "FAIL"
        print(f"   [{flag}] {m.name}={m.value:.4f}")
    if gate.blockers:
        for b in gate.blockers:
            print(f"   blocker: {b}")

    if args.evaluate_only:
        return 0 if gate.passed else 1

    out.mkdir(exist_ok=True)
    save_candidate(pkl_path, artifact_bytes)
    promoted = promote_if_passed(
        model_version,
        metrics,
        gate,
        store,
        artifact_hash=artifact_hash,
        extra={
            "n_oot": len(oot),
            "policy_version": version,
            "approve_max_pd": policy.approve_max_pd,
        },
    )
    print(f"   promoted={promoted}  champion_file=artifacts/champion.json")

    print("7. Model card")
    card = build_model_card(
        model_version,
        gate,
        training_window="2022-01-01 → 2023-06-30",
        evaluation_window="2023-08-01 → end",
        features=features,
    )
    md = render_model_card_markdown(card)
    out = Path("artifacts")
    out.mkdir(exist_ok=True)
    card_path = out / f"model_card_{model_version}.md"
    md += (
        f"\n## Policy used for evaluation\n\n{version} approves below "
        f"{policy.approve_max_pd:.4%} and refers up to but excluding "
        f"{policy.refer_max_pd:.4%}.\n"
    )
    md += "\n" + diagnostics
    card_path.write_text(md, encoding="utf-8")
    print(f"   written → {card_path}")

    print(f"   scorecard artifact sha256={artifact_hash} → {pkl_path}")

    print("8. Sample reason codes:", sc.score_one(oot.iloc[0]).reason_codes)
    print("8b. Audit log (sample 20 OOT decisions)")
    store = SqliteDecisionStore("artifacts/decisions.db")
    for _, row in oot.head(20).iterrows():
        score_application(
            sc,
            {f: float(row[f]) for f in features},
            person_id=str(row["person_id"]),
            model_version=model_version,
            model_artifact_sha256=artifact_hash,
            policy=policy,
            policy_version=version,
            store=store,
        )
    print("   stored 20 decisions → artifacts/decisions.db")

    from nexus.adapters.mlflow_registry import log_scorecard_run, start_run

    print("9. MLflow logging")
    tracking = os.environ.get("MLFLOW_TRACKING_URI", "http://localhost:5000")
    with start_run(
        experiment_name="nexus-scorecard",
        run_name=model_version,
        tracking_uri=tracking,
    ):
        run_id = log_scorecard_run(
            scorecard=sc,
            metrics=metrics,
            gate=gate,
            model_card_markdown=md,
            params={
                "policy_version": version,
                "approve_max_pd": policy.approve_max_pd,
                "n_train": len(train),
                "n_oot": len(oot),
                "n_persons_oot": ev.n_persons,
                "seed": seed,
                "n_rows_total": len(df),
                "feature_list": ",".join(features),
                "model_version": model_version,
                "gate_status": gate.status.value,
                "promoted": str(promoted),
            },
            artifact_dir=out,
        )
        print(f"   run_id={run_id}")
        print(f"   tracking={tracking}")

    return 0 if gate.passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
