# Evaluating Nexus inside a provider environment

A prospective partner can start with a fictional file and a locally reviewed report. The first meeting needs no customer export, upstream database password or access to a bank network. This guide describes an integration rehearsal. The [pilot contract](pilot-data-contract.md) governs the proposed next stage and remains a draft.

## What the provider can test today

Install the package in an isolated environment and run from the repository root.

```sh
nexus provider-check tests/fixtures/provider-demo.csv
```

Expect two rows, zero invalid rows and a pass. The tool does not call the scoring service, language model, embedding service or MLflow. It prints totals only. It does not write a row archive. Review even the aggregate counts locally before sharing, especially for small cohorts.

| Exit | Meaning | Next action |
| --- | --- | --- |
| 0 | A nonempty projection passed the checks | Compare field definitions with the proposed integration |
| 1 | Empty projection or invalid rows | Correct the source mapping locally and retry |
| 2 | CLI usage issue, unreadable source or incompatible header | Check arguments, file format and the projection name |

Rows can fail more than one check. Missing and unexpected counts can overlap. A pass says nothing about permission, label quality, ability to predict repayment or approval to deploy.

### Demo projection

Provide exactly these columns. Values are synthetic. A real partner must define the currency, magnitude, income period and source timestamps before connecting a real feed. Never infer rial versus toman from magnitude.

| Field | Expected value |
| --- | --- |
| schema_version | demo-v1 |
| income | Positive amount up to 10,000,000 |
| age | Years from 18 through 100 |
| utilisation | Fraction from 0 through 1 |
| ead | Positive exposure up to 50,000,000 |

No customer identifier is needed for this test. Exclude names, phones, national IDs, raw transactions and outcome labels at the source. Use a local, dedicated projection. The checker cannot detect sensitive information hidden in a valid numeric field.

### Choose a source

- **CSV** uses UTF-8 with a header. Duplicate or extra header names fail the check.
- **SQLite** uses a read-only connection and a fixed projection named `nexus_demo_v1`. Create a standalone synthetic database or view under provider control, then run `nexus provider-check demo.db --source sqlite`. Do not give Nexus a full production database.
- **API** accepts a callable yielding pages of mappings. The provider client owns transport, authentication, bounded page sizes, timeouts and pagination. This is a Python integration point. No vendor endpoint or credentials are built in.

```python
from nexus.adapters.provider_sources import ApiSource
from nexus.application.preflight import check_provider

def synthetic_pages():
    yield [dict(schema_version="demo-v1", income=62000, age=38, utilisation=0.28, ead=10000)]

print(check_provider(ApiSource(synthetic_pages)))
```

The [source interface](../src/nexus/domain/ports.py) separates upstream reads from decision storage. Implement a new source around a provider-owned read-only client and exercise the [same parity tests](../tests/test_provider_check.py). Keep field mapping at the adapter boundary. The [checker](../src/nexus/application/preflight.py) processes one row at a time and keeps counters. The API client controls how many pages it buffers. A transport exception should stop the check and prevent a partial report from being accepted.

## Browser sign-in

Register a public browser client with the partner identity service. Configure authorization code with PKCE and the exact redirect URI `https://<frontend-host>/auth/callback`. The frontend host needs SPA routing for that path. The identity service must support browser discovery and token exchange, issue access tokens for the configured API audience, and supply the tenant and permissions required by [the API](../README.md#api-and-access).

| Where | Setting | Purpose |
| --- | --- | --- |
| Frontend build | `VITE_OIDC_AUTHORITY` | HTTPS issuer URL |
| Frontend build | `VITE_OIDC_CLIENT_ID` | Public application identifier |
| Frontend build | `VITE_OIDC_SCOPE` | Space-separated scopes, including `openid` and the intended API permissions |
| Frontend build | `VITE_API_BASE` | HTTPS API base URL without a trailing slash |
| API runtime | `NEXUS_AUTH_MODE=oidc` | Use verified provider identities |
| API runtime | `NEXUS_OIDC_ISSUER`, `NEXUS_OIDC_AUDIENCE`, `NEXUS_OIDC_JWKS_URL` | Issuer, API audience and HTTPS signing-key endpoint |
| API runtime | `NEXUS_BROWSER_ORIGINS` | Comma-separated exact frontend origins including scheme and port |

Frontend build variables are public. Never put a client secret or service credential in them. The browser keeps the signed-in user in memory and uses tab storage for redirect state. Reloading requires a new sign-in. The exit button ends the current Nexus page session. It does not terminate the identity provider session or revoke access in other tabs. Verify expiry, logout behavior and account switching with the chosen provider before a pilot.

The browser requests `GET /session` before mounting an authorized workspace. It receives tenant ID, development mode and granted scopes. The API enforces access independently. Assign only the permissions needed for each job.

| Example profile | API scopes |
| --- | --- |
| Applicant | `application:create` |
| Read-only reviewer | `decision:read` |
| Reviewer with replay | `decision:read decision:replay` |
| Support with explanations | `decision:read support:status support:explain` |
| Policy analyst | `policy:preview` |
| Model reviewer | `model:read`, optionally `research:run` for the benchmark |

For synthetic loopback testing, leave frontend OIDC settings unset. Set `NEXUS_AUTH_MODE=development` and optionally `NEXUS_DEV_SCOPES=decision:read` before starting the API to rehearse a restricted reviewer. These settings simulate access and do not authenticate a person. The unrestricted development default is for fictional data only. Do not use development mode with a provider dataset.

### Repeatable browser checks

Use Playwright CLI with a local Chrome session. From the repository root, start an isolated frontend using the following PowerShell commands in a separate terminal. The reserved example domains are intercepted by the test. No identity provider credentials are needed.

```powershell
$env:VITE_OIDC_AUTHORITY = "https://identity.example.invalid"
$env:VITE_OIDC_CLIENT_ID = "nexus-browser-demo"
$env:VITE_OIDC_SCOPE = "openid decision:read"
$env:VITE_API_BASE = "https://api.example.invalid"
npm --prefix frontend run dev -- --host 127.0.0.1 --port 4181 --strictPort
```

In another terminal at the repository root, run the synthetic redirect and role checks.

```sh
npx @playwright/cli open http://127.0.0.1:4181/ --browser chrome
npx @playwright/cli run-code --filename=tests/browser/session.js
```

This fixture exercises the browser callback, route selection, local logout, API rejection of an expired session and browser storage. The simulated API and issuer are separate from the backend identity tests. It provides no evidence that a partner's live issuer accepts the registration.

For an end-to-end case check, start the standard synthetic API and frontend from the [local setup](../README.md#run-locally) on ports 8000 and 5173. Use a fresh terminal without the fixture environment variables above. Run `npx @playwright/cli run-code --filename=tests/browser/journey.js` in the open Chrome session. This second check intentionally saves one fictional application and follows it through manager search and historical replay.

## Provider policy

Authenticated scoring and current-policy simulations require a UTF-8 JSON document named `policy.json` next to that tenant's `champion.json` under `artifacts/tenants/<SHA-256 of UTF-8 tenant ID>/`. The tenant comes from the verified principal. Only local development uses the shared demo YAML. **Existing authenticated installations must provision the policy before upgrading.** A missing or invalid file returns HTTP 503 for new decisions and current-policy replay.

Validate a synthetic policy locally with the following command.

```sh
nexus policy-check tests/fixtures/provider-policy.json
```

The command reports a version and configuration fingerprint. It does not deploy the file or approve thresholds. The [example](../tests/fixtures/provider-policy.json) is fictional. Use a new version for each change. All three numeric values must be finite fractions in the inclusive range 0 to 1. The approval cutoff must be strictly below the referral cutoff. PD below the first cutoff means approve, PD between the cutoffs means refer, and PD at or above the second cutoff means decline. LGD affects expected loss.

Keep policy files under provider-controlled change management. Validate the exact candidate, obtain approval, retain the previous version and replace the file atomically. Nexus reads the active rules for each new submission. It does not enforce version uniqueness, sign-off or coordinated rollout across replicas. Verify all replicas before routing traffic. Restoring a previous policy affects subsequent decisions only.

Manager decision details show thresholds from the recorded snapshot when its fingerprint matches. An idempotent retry returns the stored outcome. Historical replay requires the original model artifact and recorded rules, even if the current policy has changed. Compare against the current policy separately. These controls do not establish model quality or regulatory approval.

## Policy preview

Authorize the manager separately with `policy:preview`. POST an empty JSON object to `/policy/preview` for the active baseline, or supply both cutoffs as fractions, for example `{"proposed":{"approve_max_pd":0.10,"refer_max_pd":0.20}}`. The manager page uses percentages. The endpoint returns aggregate counts, date range, number of model versions, the active policy version and both threshold pairs. In the transition matrix each row is the outcome under the current rules and each column is the outcome under the proposal.

Each call reads up to 100 recent records for the authenticated tenant. The set can change between calls. Both calculations within a call share the same records. The comparison holds recorded probabilities fixed, ignores overrides, uses no repayment labels and makes no new decisions. Mixed model versions may have different calibration. A change in approval volume does not establish better portfolio performance. Test a frozen, representative population with mature outcomes before proposing any policy for approval.

## Review a provider history

Submit two synthetic cases from `/decisioning` with the same opaque applicant reference, then open `/applications`. Select the applicant reference filter and enter the full ID. A history groups records only when the provider supplies the same reference within one tenant. The standalone `/apply` demo generates a separate reference per submission. The UI reserves the prefix `applicant-demo-` for these one-off cases. Do not use that prefix for provider identifiers.

With `decision:read`, `GET /dashboard` returns counts for all saved tenant decisions by outcome, the number of approvals requiring a guarantee at submission (including verified cases), and the latest six case summaries in one read transaction. Counts represent applications and can include repeat applicants. To page through all saved decisions, send `POST /decisions/search` with a JSON object such as `{"person_id":"demo-applicant-01","outcome":"refer","limit":25}`. All filters are optional, combined by intersection and matched exactly. Results contain summary fields only. Keep filters fixed and pass the returned `next` pair as `before` in the next request. Stop when `next` is null. The order is newest first, with decision ID breaking ties. Refresh the first page to see newly submitted cases. Treat request bodies as sensitive and exclude them from proxy logs.

## Plan for a commercial pilot

| Stage | Provider control | Evidence before advancing |
| --- | --- | --- |
| Discovery | Share a dictionary and synthetic examples | Named owners, data flow diagram, scope and buyer-defined success metrics |
| Offline evaluation | Run inside the approved environment with restricted, time-limited access | Signed field dictionary, permission and retention rules, mature labels, comparison to existing policy on later and new-applicant cohorts |
| Shadow traffic | Provider sends only approved decision-time features with an opaque reference | No effect on applicants, disagreement review, recorded latency, error rate, replay accuracy and tested stop procedure |
| Live pilot | Provider controls rollout and fallback | Approved operating limits, authenticated roles, tested restoration, redress process, model sign-off and rollback rehearsal |

## Integration boundaries and open work

- **Separate identities.** Applicant submissions use `application:create`. Provider scoring uses `decision:create`. Queue reads use `decision:read`, and replay requires `decision:replay`. Derive tenant identity from the service token. The development example bypasses identity verification. Test the browser callback and tenant mapping with each provider before deployment.
- **Retries.** Use a random UUID per submission in `Idempotency-Key`. Keep it stable across transport retries. The SQLite store enforces one persisted decision per tenant, operation and key. Changed inputs return 409. Simultaneous requests may compute twice. The demo browser retains its key only while the form is mounted. A real client must persist the key until reconciliation.
- **AI data boundary.** Keep external providers disabled for the initial pilot. Applicant questions use fixed topics. Manager support can include case details when external processing is enabled. Review these two flows separately before authorizing any egress.
- **Storage and scale.** The local store is SQLite. A managed SQL implementation must preserve scoped reads, atomic key uniqueness, ordering and audit history. Test concurrent writers, migration, backups, recovery and deletion obligations with the provider before adopting it. The dashboard aggregates the full tenant history on each refresh. Benchmark it against expected tenant volumes. History search reads at most 100 results per page and does not compute portfolio-wide metrics.
- **Exit.** Agree who revokes access, removes derived copies, handles backups and records completion. The current append-only demo store has no production expiry workflow. Keep real data out until this is addressed.
