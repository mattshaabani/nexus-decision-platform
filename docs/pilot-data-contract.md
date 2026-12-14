# Pilot data and monitoring contract

## Status

**Draft proposal for partner and legal review.** No provider has approved this contract, and it does not authorize production data use.

## Purpose and boundaries

Define the minimum data needed to score an application and evaluate monitoring in an authorized pilot. Keep application decisioning separate from monitoring outcomes:

- The scoring request contains only fields needed by the approved model and policy at decision time.
- Monitoring uses a versioned decision-time feature snapshot and separately matured outcomes.
- Raw identity, contact, bureau documents, and bank records are not part of this contract. A provider may resolve an opaque applicant reference on its own systems.
- Every record is scoped to a tenant established by authenticated service identity, not a caller-supplied tenant field.
- External LLM or embedding egress is not required for scoring or monitoring and must remain disabled unless separately approved.

The current demonstration features (`income`, `age`, and `utilisation`) are synthetic examples, not an accepted production schema.

## Required data dictionary

Before any real-data test, the provider and Nexus must agree a field-level data dictionary. For every field, record:

| Attribute | Required definition |
|---|---|
| Name and type | Stable schema name, type, units, allowed range, and serialization |
| Purpose | Decision, audit, monitoring, or support purpose; no secondary use by default |
| Source and authority | System of record, responsible party, and any upstream provider |
| Decision-time availability | Capture timestamp and proof the value was available before scoring |
| Permission | Consent or other approved basis, permitted purpose, and any use restriction |
| Missingness | Distinguish absent, unavailable, not applicable, invalid, and withheld values |
| Refresh and corrections | Update cadence, late-arriving data behavior, correction route, and replay policy |
| Retention | Approved retention period, deletion/expiry behavior, and backup treatment |

Fields without a documented source, purpose, decision-time availability, and approved permission are excluded.

## Application and decision references

- The authenticated integration supplies the tenant context; the API derives `tenant_id` from the verified principal.
- Requests use an idempotency key scoped to that tenant. Retries must not create duplicate decisions.
- Applicant references are opaque and tenant-specific. Use a provider-held mapping or keyed pseudonym; do not use national ID, phone number, or a globally reusable hash as the Nexus reference.
- All timestamps are RFC 3339 UTC. Preserve both the source event time and the time Nexus received the record.
- A decision record must bind tenant, request/application reference, decision ID, model version, policy version, feature-schema version, and decision time.
- The provider owns consent capture, applicant notices, correction/appeal workflow, and the mapping from the opaque reference to an identified person unless a signed agreement says otherwise.

## Monitoring-window envelope

Each immutable monitoring submission has a unique `window_id` and includes:

| Field | Meaning |
|---|---|
| `contract_version` | Version of this exchange schema |
| `tenant_id` | Tenant derived from authenticated integration identity |
| `window_id` | Unique, immutable ID for this tenant and window |
| `window_start` / `window_end` | UTC interval; start inclusive, end exclusive |
| `generated_at` | UTC time the provider assembled the window |
| `model_version` | Exact model version that produced the included decisions |
| `policy_version` | Exact decision-policy version |
| `feature_schema_version` | Versioned feature definitions and transformations |
| `baseline_id` | Approved reference population and frozen bin definitions |
| `record_count` | Number of eligible decision records in the submitted window |
| `data_quality` | Counts for missing, invalid, late, duplicate, and excluded records |

One record per eligible decision contains:

- Tenant-scoped opaque applicant reference and decision ID.
- Decision timestamp and the exact feature values used at that decision, not refreshed values.
- Model score/probability and policy outcome, bound to the versions in the envelope.
- Optional outcome label, label definition/version, outcome timestamp, observation horizon, and `observed_through` timestamp.
- Explicit label state: `pending`, `matured`, `corrected`, or `unavailable`, with a reason where applicable.

Do not silently treat an immature or unavailable outcome as a non-default. Corrected labels must be traceable to a superseded value and correction timestamp. Re-submissions use a new immutable window/version and identify the replaced submission.

The following is a structural example only; field names and target definitions require partner approval:

```json
{
  "contract_version": "draft-0.1",
  "tenant_id": "derived-from-authenticated-principal",
  "window_id": "provider-window-2026-01",
  "window_start": "2026-01-01T00:00:00Z",
  "window_end": "2026-02-01T00:00:00Z",
  "generated_at": "2026-02-02T10:00:00Z",
  "model_version": "provider-approved-model-version",
  "policy_version": "provider-approved-policy-version",
  "feature_schema_version": "provider-approved-feature-schema",
  "baseline_id": "approved-baseline-id",
  "record_count": 1,
  "data_quality": {
    "missing": 0,
    "invalid": 0,
    "late": 0,
    "duplicate": 0,
    "excluded": 0
  },
  "records": [
    {
      "decision_id": "tenant-scoped-opaque-id",
      "applicant_ref": "tenant-specific-pseudonym",
      "decision_at": "2026-01-14T09:30:00Z",
      "decision_outcome": "refer",
      "score": 612.4,
      "probability": 0.18,
      "features": {
        "<approved_feature_name>": "<decision-time value>"
      },
      "label": {
        "definition": "provider-approved-target-version",
        "value": null,
        "state": "pending",
        "outcome_at": null,
        "observed_through": "2026-02-02T00:00:00Z",
        "reason": "observation horizon not complete"
      }
    }
  ]
}
```

## Monitoring semantics

- **Score PSI:** Compare the submitted score distribution with the matching approved baseline for the same model/policy definition.
- **Feature CSI:** Compute per-feature CSI only from decision-time values using bin edges frozen in the matching baseline. Represent missingness explicitly; define categorical levels and unknown-category handling in the schema. Do not mix model or feature-schema versions.
- **Calibration and performance:** Compute ECE, Brier, Gini, and outcome-based metrics only for matured, eligible labels. Report sample/person counts, label coverage, cohort dates, and uncertainty. Before label maturity, report these metrics as unavailable—not zero.
- **Window integrity:** Reject mismatched versions, invalid intervals, duplicate IDs, malformed values, and windows with insufficient required fields. Surface excluded-record counts and reasons.
- **No automatic action:** Monitoring may create an auditable recommendation for human review. It does not start training, change policy, or promote a model. Promotion remains a separate governed action.
- **Thresholds:** PSI/CSI/ECE/Gini thresholds, minimum sample sizes, cohort definitions, and escalation owners require provider approval and must be versioned. Repository demo defaults are not pilot policy.

## Approval checklist before real data

- [ ] Provider workflow, decision target, outcome horizon, label maturity, and operating owner agreed.
- [ ] Field dictionary, source lineage, permissions, consent notices, and correction path approved.
- [ ] Retention, deletion, incident response, hosting, and subprocessors approved by legal/security.
- [ ] Tenant identity, authorization scopes, and tenant-scoped storage verified.
- [ ] Baseline, feature schema, frozen bins, window cadence, and data-quality rules versioned.
- [ ] Shadow-mode acceptance criteria, monitoring owners, human escalation, rollback, and stop conditions signed off.
- [ ] External LLM/embedding data flow separately approved or disabled.
