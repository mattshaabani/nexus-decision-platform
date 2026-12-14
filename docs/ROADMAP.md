# Nexus Decision Platform – Roadmap

## Phase 0 – Foundation

- [x] Repository skeleton + hexagonal layout
- [x] Core ADRs (architecture, governance, person-level stats, evaluation)
- [x] Domain ports & models
- [x] Quality gate script (executable)
- [x] Docker Compose development stack (API, Redis, MLflow)
- [x] FastAPI health endpoint
- [x] Unit tests + GitHub Actions CI (green)

## Phase 1 – Credit Decision Core

- [x] WoE / monotonic binning + logistic scorecard (sign-constrained)
- [x] Reason codes
- [x] OOT split + embargo evaluation harness
- [x] Person-level fairness (four-fifths, equal opportunity)
- [x] Model card generation (Markdown)
- [x] Quality gate wired to real metrics (incl. real PSI)
- [x] End-to-end experiment script

## Phase 2 – Monitoring & MLOps loop

- [x] Offline experiment monitoring (PSI, Gini-drop alerts vs training baseline; no live windows)
- [x] MLflow experiment logging (params, metrics, artifacts)
- [x] Decision audit log (SQLite append-only store)
- [x] Champion–challenger promotion with Gini uplift
- [x] Configurable gate thresholds (YAML)
- [x] Decision API: `POST /score`, `GET /champion`, `GET /health`
- [x] Reproducibility metadata (seed, feature list, gate status in MLflow)
- [ ] Agree provider-approved monitoring-window contract, source lineage, and label maturity
- [ ] Retrain trigger policies (scheduled / drift-based)
- [ ] CSI / calibration drift depth

## Phase 3 – Agentic support layer (subordinate)

- [x] LLM gateway contracts (routing hint, cache key, cost estimate)
- [x] Echo adapter + in-memory semantic cache (offline-safe)
- [x] Unicode-aware keyword retriever for Markdown policy files (requires an approved corpus)
- [x] Retrieval evaluation harness and draft multilingual smoke set (Recall@k, Precision@k, MRR@k, HitRate@k, nDCG@k)
- [x] `POST /support/explain` with retrieved policy context and citation-ID validation
- [x] Provider decision detail for API-backed records: runtime status, custom questions, retrieved passages, and citation status
- [x] Opt-in Jina embedding backend (mock-verified; no live provider call)
- [ ] Add approved, versioned policy documents and benchmark Persian retrieval
- [ ] Select and validate Jina model against human-reviewed Persian relevance set
- [x] Expose provider mode and validate generated citation IDs
- [x] Agent turn audit log (prompt hash, tools, citations, cost)
- [ ] Production LLM adapter (API key via env; still no decision authority)
- [ ] MCP tool surface for agents (`get_decision`, `get_policy`, `get_model_card`)
- [x] Test that explanations cannot change outcomes or the champion model
- [ ] Validate grounding, abstention, and tenant access controls before pilot

## Phase 4 – FP&A surface + product hardening

- [ ] Scenario & variance investigation agents
- [ ] Investor demo path (full decision lifecycle with audit trail)
- [ ] Hardening, observability, security review
- [ ] Authentication, tenant isolation, and route-level authorization
- [ ] Packaging for pilot customers

---

**Success metric for Phase 1 (met):** a scorecard can be trained, evaluated OOT, fairness-audited, and either promoted or rejected by the quality gate with a complete model card — runnable from scripts and checked in CI.

**Success metric for Phase 2 (mostly met):** decisions are scored via API and audited; offline experiment windows exercise drift metrics, MLflow records experiments, and promotion requires measurable uplift over the champion. Authorized live monitoring windows and tenant-scoped operations are not implemented.