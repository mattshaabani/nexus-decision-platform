# Nexus Decision Platform

**Credit decisioning and model governance for Iranian buy now, pay later (BNPL) providers.**

Nexus helps a risk team answer two questions about an application. **Why did the applicant receive this outcome? Would today's rules produce a different one?** The API records the decision, the inputs and the versions of the scorecard and policy. An operator can reconstruct the original decision or run the same case through the current model.

[Run locally](#run-locally) · [Score and replay](#score-and-replay) · [Model evaluation](#model-evaluation) · [Developer guide](#developer-guide) · [Pilot plan](docs/pitch-readiness.md)

> **Prototype for evaluation.** The local scorecard uses synthetic data. Its results do not establish predictive performance for Iranian applicants, fairness in deployment or readiness for live lending. Use fictional applicants throughout the demo.

## What you can try

| Audience | Workflow | Current boundary |
| --- | --- | --- |
| Applicant | Follow the Persian application flow at `/apply`, enter sample details and receive an API decision. | Verification uses a demo code. |
| Risk and operations | Open a decision by ID, inspect its reasons and compare outcomes. | The dashboard counts all saved decisions for the tenant and shows the latest six. Search all saved decisions by exact tracking or applicant reference at `/applications`. |
| Model team | Train a scorecard, evaluate it on a later period, inspect the model card and check promotion criteria. | The synthetic experiment and the separate UCI benchmark serve different purposes. Neither validates a local lending policy. |
| Support and finance | Try policy retrieval, decision explanations and FP&A variance investigation. | The default language model returns a canned response. Support tools cannot change a credit outcome. |

The [Iran market study](docs/iran-bnpl-market-research.md) motivates a future pilot around a practical support question: why does one installment plan require a guarantee while another does not? The [pilot plan](docs/pitch-readiness.md) describes the proposed two-plan walkthrough. In development mode, the applicant can choose a fictional four-installment plan without a guarantee or a twelve-installment plan with a guarantee. The API stores those terms separately from credit risk and returns the original terms in case detail and replay. No document is collected. Authenticated provider sessions reject these demo plans.

## Evaluate inside a provider environment

After installing the backend, run the local schema check against a fictional projection.

```sh
nexus provider-check tests/fixtures/provider-demo.csv
```

The checker emits counts and performs no scoring. The [provider integration guide](docs/provider-integration.md) covers read-only SQLite, CSV and provider-owned API clients, data boundaries and approval stages.

The applicant route accepts only demo features. Its response contains the outcome, tracking ID and relevant [Persian guide](data/applicant/guide-fa-v1.md) passages. Guided follow-ups retrieve fixed topics locally. An optional external model can select a sentence from that topic without receiving case details. Manager support uses a separate data path.

Send a fresh UUID in `Idempotency-Key` for each new submission to `/applications` or `/score`. Repeat it on a retry. A changed payload returns 409. Requests without a key remain independent. Both browser forms reuse the key after a failed attempt when resubmitting the same values on the same page. Confirmed submissions, submitting different values, or leaving the page start a new operation. If you lose the page after a timeout, check the decision history before submitting again.

## Run locally

### Isolated two-plan walkthrough

With dependencies installed, start `python scripts/preview_api.py` from the repository root and run `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` in `frontend`. Open `http://127.0.0.1:5173/apply` with frontend OIDC settings unset. This local preview uses an unpromoted synthetic scorecard, development access and a temporary database. It bypasses the regular model setup below. Never enter customer data.

Use the same fictional inputs for both plans (purchase 10000, income 98000, age 57, utilisation 5%). Compare the guarantee message, then look up each receipt in the manager queue. Select the guarantee question in the assistant, inspect the saved terms and replay the decision. Recognized guarantee questions use local rules and cite the recorded plan version. Missing terms produce an explicit unavailable answer. The dashboard links to approvals whose stored plans require a guarantee. The filter includes all such approvals, even after verification. Operators with both `decision:read` and `guarantee:review` can record simulated receipt, correction and verification. Each action appends a timestamped event with the authenticated subject. No file is collected and no credit decision is changed. The Playwright CLI walkthrough is in `tests/browser/plans.js`. Stopping the API ends this preview session.


Use **Python 3.12** to match CI and **Node.js 22.12+** with npm for the web app. Run backend commands from the repository root so relative paths resolve. The instructions use a local SQLite database for MLflow. No Docker services or external AI credentials are required.

### 1. Install the backend

```sh
git clone https://github.com/mattshaabani/nexus-decision-platform.git
cd nexus-decision-platform
python -m venv .venv
```

Activate the environment with `.\.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in Bash or Zsh. Then install the package and development tools.

```sh
python -m pip install -e ".[dev]"
```

### 2. Configure a local demo

Choose the block for your shell. Keep this terminal open for the API. **Development mode skips sign-in and permits all scopes by default.** Use it only on loopback with synthetic data.

**PowerShell**

```powershell
$env:NEXUS_AUTH_MODE = "development"
$env:MLFLOW_TRACKING_URI = "sqlite:///artifacts/mlflow.db"
$env:PYTHONUTF8 = "1"
```

**Bash or Zsh**

```bash
export NEXUS_AUTH_MODE=development
export MLFLOW_TRACKING_URI=sqlite:///artifacts/mlflow.db
export PYTHONUTF8=1
```

### 3. Generate the demo model and start the API

Use a fresh checkout for the first run. The experiment appends synthetic audit examples. If a champion is registered or the baseline bytes differ, the script uses a digest-based candidate version to preserve the original scorecard. Use `python scripts/run_scorecard_experiment.py --evaluate-only` to skip model files, audit writes, promotion and MLflow.

```sh
python scripts/run_scorecard_experiment.py
```

Read the gate result and any blockers. A completed experiment can exit with code 1 when the model fails the gate. In one clean run, Gini was 0.3493 against a minimum of 0.35. The script wrote a model card and scorecard but did not promote the candidate.

For a **local UI demonstration only**, development mode can load `artifacts/scorecard_scorecard-v0.1.0.pkl` when no champion is registered. A failed gate still means the model is ineligible for promotion. If the script raised an exception or the file is missing, resolve that error first.

```sh
python -m uvicorn nexus.entrypoints.api:app --host 127.0.0.1 --port 8000
```

Open [health](http://127.0.0.1:8000/health) to confirm the server responds. Health reports the service version. Scoring checks that a model can actually load.

### 4. Start the Persian web app

In a second terminal at the repository root, start Vite.

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open the [provider dashboard](http://127.0.0.1:5173/) or [applicant journey](http://127.0.0.1:5173/apply). The browser client defaults to `http://127.0.0.1:8000`. Set `VITE_API_BASE` before starting Vite to change it. The API allows browser requests from localhost and 127.0.0.1 on port 5173.

## Score and replay

With the API running, open Python in another activated environment and paste the following example. It creates a synthetic case, retrieves the saved record and runs both replay modes.

```python
import httpx

client = httpx.Client(base_url="http://127.0.0.1:8000", timeout=30)
case = {"person_id": "demo-1", "income": 62000, "age": 38, "utilisation": 0.28, "ead": 10000}
decision = client.post("/score", json=case).raise_for_status().json()
path = "/decisions/" + decision["decision_id"]
print("Open http://127.0.0.1:5173" + path)
print(client.get(path).raise_for_status().json())

for mode in ("historical", "counterfactual"):
    result = client.post(path + "/replay", json={"mode": mode}).raise_for_status().json()
    print(mode, result["score_delta"], result["outcome_changed"])

client.close()
```

- **Historical** loads the original model by version and SHA-256 digest and verifies the stored policy configuration. For an unchanged case, expect a score delta near zero and `outcome_changed=False`.
- **Counterfactual** scores the saved inputs with the current model and policy. This is the API default. The operator can choose either replay mode in the web app. It can give the same result when nothing has changed.

### How a decision is made

The scorecard uses income, age and credit utilisation to estimate probability of default (PD). Utilisation is a fraction between 0 and 1. The [demo policy](config/policy_v1.yaml) maps PD to an outcome independently of the support model.

| Estimated PD | Outcome |
| --- | --- |
| Below 8% | `approve` |
| 8% to below 18% | `refer` |
| 18% or higher | `decline` |

Expected loss equals PD × loss given default (45% in the demo) × exposure at default (`ead`). The example uses synthetic amounts. The API has no currency field or rial-to-toman conversion.

## Preview a policy change

Open [Policy preview](http://127.0.0.1:5173/policy) in the manager workspace. Enter both probability thresholds as percentages. Compare outcome counts and transfers between categories. Reset re-reads the active policy. No proposal is saved or deployed.

The preview applies the active and proposed rules to the **same** recent probability estimates, including repeated applicants. It compares rules, not actual historical actions or observed repayments. See [interpretation and limits](docs/provider-integration.md#policy-preview).

## Model evaluation

Run `python scripts/compare_calibration.py` to compare the original scorecard with an intercept-only adjustment. The experiment trains through June 2023, calibrates on August 2023 through July 2025 and evaluates from September 2025. It assumes synthetic outcomes are known when each window ends. A provider study must account for the actual time needed to observe defaults. The unseen group excludes people from both fitting windows.

The script reports paired means over synthetic seeds 42 through 51. Check the number of comparable pairs before interpreting fairness results. A missing comparison can reflect zero approvals. The experiment has no promotion or deployment step.


The [scorecard experiment](scripts/run_scorecard_experiment.py) fits a weight-of-evidence logistic scorecard and evaluates applications from a later period. It reports overlap between people in training and evaluation, estimates Gini uncertainty by resampling people and calculates group fairness metrics. Returning applicants can appear in both periods. The model card reports Gini, Brier score, expected calibration error, mean predicted risk and observed defaults by training membership and policy outcome. The constant baseline uses the training default rate. Observations are application-weighted. A person may appear in multiple policy bands. These synthetic checks cannot establish performance on provider data. The experiment uses the configured approval threshold for person-level fairness and the API scoring workflow for sample decisions. Missing comparison groups, no approvals or undefined opportunity rates prevent a complete fairness assessment.

The [promotion thresholds](config/gate_thresholds.yaml) cover Gini, uplift against an existing champion, Brier score, population stability and group fairness. [Promotion logic](src/nexus/application/promote.py) binds a passing result to the candidate artifact. The experiment also reports calibration and retraining signals.

| Local output | What to inspect |
| --- | --- |
| `artifacts/model_card_*.md` | Evaluation evidence and gate results |
| `artifacts/scorecard_*.pkl` | Serialized model. Load only trusted artifacts. |
| `artifacts/champion.json` | Registered model version and digest after promotion |
| `artifacts/decisions.db` | Saved inputs, outcomes, reasons and decision provenance |
| `artifacts/agent_audit.db` | Support activity recorded by the API |
| `artifacts/mlflow.db` and `mlruns/` | Local tracking data and experiment artifacts with the settings above |

The [investor script](scripts/run_investor_demo.py) runs the experiment again and stops if the gate fails. The [UCI experiment](scripts/run_uci_credit_experiment.py) produces separate research artifacts for the benchmark endpoints. See the [pilot data contract](docs/pilot-data-contract.md) for the evidence required from a provider.

## API and access

The [FastAPI entrypoint](src/nexus/entrypoints/api.py) disables Swagger, ReDoc and the OpenAPI URL. `GET /health` is public. Protected operations use these scopes in OIDC mode.

| Method and route | Required scope |
| --- | --- |
| `GET /session` | Verified identity |
| `POST /applications` and `POST /applications/guidance` | `application:create` |
| `GET /decisions?limit=100` | `decision:read` |
| `POST /decisions/search` | `decision:read` |
| `POST /score` | `decision:create` |
| `GET /decisions/{decision_id}` | `decision:read` |
| `POST /decisions/{decision_id}/replay` | `decision:replay` |
| `POST /policy/preview` | `policy:preview` |
| `GET /champion` | `model:read` |
| `GET /support/status` | `support:status` |
| `POST /support/explain` | `support:explain` |
| `POST /support/fpa-investigate` | `support:fpa` |
| `GET /research/credit-benchmark` and `POST /research/credit-benchmark/score` | `research:run` |

**Authenticated integration.** The [authentication module](src/nexus/entrypoints/auth.py) defaults to OIDC. Configure `NEXUS_OIDC_ISSUER`, `NEXUS_OIDC_AUDIENCE` and `NEXUS_OIDC_JWKS_URL`. Send a bearer token with a subject, tenant identity (default claim `tenant_id`) and permissions in `scope` or `scp`. The [browser sign-in guide](docs/provider-integration.md#browser-sign-in) covers the authorization code flow, callback, role scopes and deployment settings. Setting `NEXUS_ENV=development` alone does not enable local authentication bypass.

Authenticated scoring requires a validated [provider policy](docs/provider-integration.md#provider-policy), a registered champion and a matching scorecard under `artifacts/tenants/<SHA-256 of tenant ID>/`. The local demo registry is separate. A missing or mismatched registered artifact returns HTTP 503. Historical replay can return 409 when a record lacks the required provenance.

**Applicant guide pilot.** Set `NEXUS_LLM_SCOPE=guide-only` before configuring an approved OpenAI-compatible endpoint with `NEXUS_LLM_BASE_URL`, `NEXUS_LLM_MODEL` and a server-side `NEXUS_LLM_API_KEY`. Enable `NEXUS_ALLOW_LLM_DATA_EGRESS=true` only after review. Restart the API and check `/support/status` for `guide_llm_mode=external-configured` and `llm_mode=demo`. These indicate configuration, not connectivity. The guide sends fixed questions and published sentence choices. During provider errors or when three calls per process are busy, applicants receive the local passage. Manager LLM calls stay local in this mode. Jina retrieval has separate settings.

Existing installations that omit `NEXUS_LLM_SCOPE` retain the `all` setting. With external calls enabled this permits manager support prompts containing case information. The example environment selects `guide-only`.

**Support data.** The default retriever searches [sample policy text](data/policy/) by keyword. External LLM and Jina retrieval each require credentials and explicit data-egress opt-in. Review [the example environment](.env.example) and provider data permissions before enabling either. Keep real applicant data out of demos, logs and committed files.

## Developer guide

Run `python scripts/benchmark_api.py --workers 8 --cases 200` for a mixed HTTP workload. The script starts one loopback API process with a temporary database, synthetic scorecard, development authentication and local retrieval. Each case produces a submission and a review queue search. Every fifth submission is retried. The script compares receipts with committed rows and checks the final review queue across pages. It exits unsuccessfully on discrepancies. Client and server share one process. Timings exclude training, startup and the final audit. They do not measure production capacity.

Run `python scripts/benchmark_history.py --rows 100000 --repeats 30` to measure the manager history queries. It creates a temporary synthetic SQLite database and reports median and p95 read times including connection setup after one warm-up per query. These timings exclude HTTP, browser rendering and concurrent writes. The combined person and outcome index is created when the store opens. Allow time and disk space for that one-time upgrade on large histories.


| Location | Responsibility |
| --- | --- |
| [frontend/src](frontend/src/) | React, TypeScript and Vite application, API client and sample data |
| [entrypoints](src/nexus/entrypoints/) | FastAPI routes, authentication and the `nexus` CLI |
| [application](src/nexus/application/) | Scoring, replay, promotion and support use cases |
| [domain](src/nexus/domain/) | Scorecard, policy, evaluation, fairness, monitoring and interfaces |
| [adapters](src/nexus/adapters/) | SQLite, model loading, MLflow, policy retrieval and LLM clients |
| [scripts](scripts/) and [tests](tests/) | Experiments, evaluation utilities and regression tests |

Run the [backend CI checks](.github/workflows/ci.yml) from the repository root. The last command checks the gate against fixed demo metrics. It does not train or approve a model.

```sh
ruff check src tests scripts
pytest -q
lint-imports
python scripts/quality_gate.py --demo --first-model
```

After installing frontend dependencies, run these additional checks from the root.

```sh
npm --prefix frontend run lint
npm --prefix frontend run build
```

[Docker Compose](docker-compose.yml) defines the API, Redis and MLflow. It does not start the React app or mount the host's model artifacts. [Architecture decisions](docs/adr/) explain the dependency boundaries enforced by import-linter.

## Product documentation

- [Product brief](PRODUCT.md) and [design direction](DESIGN.md)
- [Iran BNPL market research](docs/iran-bnpl-market-research.md) and [pitch readiness](docs/pitch-readiness.md)
- [Pilot data contract](docs/pilot-data-contract.md) and [engineering roadmap](docs/ROADMAP.md)

## License

Proprietary. All rights reserved.
