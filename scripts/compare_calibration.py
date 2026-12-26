"""Compare calibration on synthetic future applications without changing served artifacts."""

import json
from statistics import mean

import numpy as np

from nexus.adapters.config_loader import load_policy_config
from nexus.adapters.provider_policy import PolicyDocument
from nexus.domain.cohorts import evaluate_cohorts
from nexus.domain.evaluation import out_of_time_split
from nexus.domain.fairness import four_fifths_and_eo
from nexus.domain.scorecard import fit_scorecard
from nexus.domain.scorecard.calibration import calibrate_intercept
from run_scorecard_experiment import make_synthetic


def compare(df, policy):
    train, later = out_of_time_split(
        df, "application_date", train_end="2023-06-30", oot_start="2023-08-01"
    )
    calibration, test = out_of_time_split(
        later, "application_date", train_end="2025-07-31", oot_start="2025-09-01"
    )
    original = fit_scorecard(
        train, "default", ["income", "age", "utilisation"], min_bin_size=40, max_bins=8
    )
    candidate = calibrate_intercept(original, calibration, "default")
    people = test["person_id"].to_numpy()
    labels = test["default"].to_numpy()
    # Use the same evaluation subsets for both models. Exclude calibration
    # participants as well as training participants from the unseen group.
    known = list(train["person_id"]) + list(calibration["person_id"])

    result = {}
    for name, model in [("original", original), ("calibrated", candidate)]:
        probabilities = model.predict_proba(test)
        rows = evaluate_cohorts(
            training_people=train["person_id"].to_numpy(),
            training_labels=train["default"].to_numpy(),
            people=people,
            labels=labels,
            probabilities=probabilities,
            policy=policy,
        )
        overall = rows[0]
        unseen = ~np.isin(people, known)
        fair = four_fifths_and_eo(
            people,
            labels,
            probabilities,
            test["protected"].to_numpy(),
            approve_threshold=policy.approve_max_pd,
        )
        result[name] = {
            "test_rows": len(labels),
            "unseen_rows": int(unseen.sum()),
            "observed": overall.observed,
            "predicted": overall.predicted,
            "brier": overall.brier,
            "unseen_brier": float(np.mean((labels[unseen] - probabilities[unseen]) ** 2))
            if unseen.any()
            else None,
            "ece": overall.ece,
            "gini": overall.gini,
            "approval_count": next(row.applications for row in rows if row.group == "approve"),
            "approval_ratio": fair.four_fifths_ratio if fair.reliable else None,
            "opportunity_gap": fair.eo_gap if fair.reliable else None,
        }
    return result


def main():
    policy, version = PolicyDocument.model_validate(load_policy_config()).snapshot()
    results = [compare(make_synthetic(seed=seed), policy) for seed in range(42, 52)]
    output = {"policy": version, "synthetic_runs": len(results), "seed_42": results[0]}
    for metric in results[0]["original"]:
        pairs = [(r["original"][metric], r["calibrated"][metric]) for r in results]
        pairs = [(a, b) for a, b in pairs if a is not None and b is not None]
        if pairs:
            output[metric] = {
                "pairs": len(pairs),
                "original_mean": round(mean(a for a, b in pairs), 6),
                "calibrated_mean": round(mean(b for a, b in pairs), 6),
                "lower_after": sum(b < a for a, b in pairs),
            }
    print(json.dumps(output, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
