# Iran BNPL and Credit Decisioning: Research and Readiness

**Research snapshot:** 12 December 2026, with a SnappPay and Digipay update on 22 December 2026

**Purpose:** Inform Nexus product direction, model readiness, and work required before a real-provider pilot.
**Scope note:** This is product research, not legal advice, a market-size estimate, or evidence that Nexus is ready to make live credit decisions.

## Executive summary

Nexus should be positioned as a **decision operations platform for BNPL providers**, not as another consumer credit score or an autonomous AI lender. Its potential advantage is connecting deterministic policy and scorecard decisions to a provider's integration, risk operations, audit trail, and applicant-facing explanations.

Publicly accessible competitor material shows different parts of that workflow:

- Digipay's product page presents a broad merchant network, online credit/loan application, digital guarantees, eligibility checks, and repayment/cost details. These are provider claims and page content, not independently verified performance.
- Rade exposes a paid credit-report flow and discusses report contents, insufficient credit history, stale or disputed information, and support escalation. Its FAQ is useful as a source of **test scenarios**, but does not establish that the problems are frequent.
- SnappPay presents separate four-installment and bank credit products. The distinction matters when explaining what applicants need to do next. iCS24 remains unverified.

### Iran pitch demo recommendation · 22 December 2026

**Evidence.** [SnappPay](https://snapppay.ir/) advertises four-installment purchases without a cheque or promissory note. Its separate bank credit offer describes a cheque or electronic promissory note. [Digipay](https://www.mydigipay.com/credit/c-credit/) also describes a guarantee step for its loan flow. These public pages describe applicant journeys. Neither reveals internal decision rules or demand for third-party software.

**Demo hypothesis.** Show a provider risk lead how to answer “Why did this applicant see a guarantee request?” Use two fictional plans and the same synthetic applicant. Show each plan’s version and required steps in the provider workspace. In the Persian right-to-left applicant view, label amounts explicitly in تومان and distinguish a pending guarantee from a rejection. Example copy for the secured plan is «برای تکمیل درخواست، چک یا سفته الکترونیکی ثبت کنید.» Verify that the other plan never displays that prompt. Keep the plan requirement separate from the model score.

**Buyer test.** Ask a risk lead and a support lead to reconstruct a recent anonymized case using their current tools. Compare time to identify the applicable plan, rule and next action with the Nexus walkthrough. If their own system already answers this quickly, investigate where handoffs actually fail before investing in a new workflow. Treat willingness to pay and time savings as open questions for the pitch.

The current Nexus scorecard is a **synthetic-data demonstration**, not a trained or validated credit-risk model. Before any real pilot, Nexus needs a provider-defined repayment target, authorized and well-documented data, matured outcomes, out-of-time and new-applicant evaluation, calibrated decision thresholds, and a documented fairness and governance review.

The initial repository review found that Persian queries could not be tokenized. That bug has since been fixed with Unicode-aware normalization, but retrieval is still keyword overlap rather than semantic/Jina retrieval and cannot bridge Persian queries to English-only passages. The working tree contains generic English Markdown policy samples, but no source, owner, or approval metadata; do not treat them as a provider-approved corpus. The default LLM is a fixed Echo adapter unless an external provider is explicitly configured. The explanation path remains a demo scaffold, not an operating AI feature.

**Recommended sequence:** validate provider workflows and legal/data access first; build a safe sandbox and data contract; evaluate against real, mature outcomes offline; then run a monitored shadow evaluation before any decision can affect applicants.

## 1. Research method and confidence

This snapshot reviewed the official product pages reachable for Digipay and Rade, the WIPO Lex English translation of Iran's Electronic Commerce Law, the Central Bank of Iran's regulations index, Jina AI's `jina-embeddings-v3` model card and current embeddings overview, and Nexus's current source and product documentation.

Source confidence is intentionally separated:

- **Primary product pages** describe what a vendor markets or currently displays, not independently audited service performance.
- **Rade support/FAQ material** documents scenarios the provider addresses; it does not prove incidence or severity.
- **WIPO Lex** is a useful English translation, not a substitute for the authoritative Persian text or legal advice.
- **Source access was limited** for iCS24. The SnappPay update covers only its public product descriptions.
- No reliable, attributable set of independent customer complaints or reviews was established in this pass. No complaint is presented as a verified competitor bug.
- No defensible market-size, market-share, default-rate, or competitor-performance estimate was found in the accessible primary material; none is invented here.

## 2. Competitor and adjacent-product observations

| Product | What was directly observed | Product implication for Nexus | Evidence limit |
|---|---|---|---|
| [Digipay credit](https://www.mydigipay.com/credit/c-credit/) | Its page markets online credit/loans usable across 2,800+ online and physical stores, an online application and eligibility check, digital cheque/e-promissory-note guarantees for some plans, and plan details including installments, costs, and final repayment. The page also says approval depends on credit assessment. | A provider's proposition includes the full path—eligibility, funding/security steps, where credit can be spent, repayment, and cost disclosure—not just a score. Nexus should make decision evidence and policy operations easy to integrate into that path. Show total payable, schedule, fees, and required security clearly when relevant. | Counts, offers, and wording are company-provided and can change. Some page copy says “without guarantor” while describing a cheque or e-promissory note for particular plans; do not conflate no personal guarantor with no security requirement. |
| [Rade credit scoring](https://www.rade.ir/credit-scoring/) | The consumer flow asks for national ID and a phone number registered to the same person, then SMS verification. The page describes a report with loan repayment, guarantees, inquiries, returned cheques, tax/customs liabilities, and other records. It says “no credit rank” can mean insufficient history, not necessarily poor repayment. Its help topics cover missing/delayed reports, payment/result visibility, stale information, and complaints/corrections. | Preserve a distinct “insufficient evidence” state rather than treating a thin file as a bad score. Give applicants clear status, report provenance/date, correction or appeal route, and a human-support path. Make identity/phone matching and consent explicit. | These are descriptions and support topics on a vendor page, not evidence of error rates or the completeness/accuracy of source data. Any stated timelines or regulatory claims need primary-source/legal verification. |
| [SnappPay](https://snapppay.ir/) | Advertises four-installment, monthly and bank credit products. | Record the applicable plan with each decision and show plan-specific next steps. | Internal policies, approval rates and integration capabilities remain unknown. |
| [iCS24](https://ics24.ir/) | The domain could not be fetched because of a transport/DNS/TLS failure. | If bureau or credit-file data is a dependency, request a vendor walkthrough, data dictionary, source/update cadence, correction path, commercial terms, permitted-use terms, and service levels. | No service capability, coverage, or score-quality claim is verified in this report. |

### Useful product hypotheses to test—not established market facts

1. Thin-file applicants need a better outcome than a misleading “bad credit” label: clarify that evidence is insufficient, explain what evidence is missing where legally and operationally appropriate, and offer a permitted next step or manual review.
2. Risk teams need to answer “why did this decision happen?” across data, score, policy, version, and override—not just see a score value.
3. Provider integrations need predictable schemas, fast sandbox feedback, idempotency, clear failure states, and a safe fallback when an external data source is unavailable.
4. Applicants benefit from seeing the actual repayment schedule, fees, security requirements, decision reason, and correction/support route in Persian before and after applying.
5. A useful B2B product may win on deployment speed and operational trust rather than claiming a universally superior score.

Validate these through interviews and workflow observation with providers, applicants, merchants, and credit-data partners. Do not market the hypotheses as proven pain points.

## 3. Iran legal and data diligence

The WIPO Lex English translation of the [Electronic Commerce Law of Iran](https://www.wipo.int/wipolex/en/legislation/details/7711) is a starting point, not a complete legal assessment:

- Articles 33–35 concern electronic-transaction disclosures, including supplier identity, material transaction terms, price/cost, payment arrangements, and related information.
- Article 42 says the consumer protections in that section do not apply to specified cases, including financial services whose list is to be determined under Article 79. Do **not** assume all e-commerce consumer provisions apply to a BNPL/credit product without establishing the transaction's legal classification and applicable rules.
- Articles 58–59 address private/personal electronic data messages. Article 58 restricts handling specified sensitive data without explicit consent. Article 59 describes consent, specified purpose, collection limited to that purpose, accuracy/updating, and subject access/correction/removal.

These translated provisions make purpose limitation, minimization, accuracy, access/correction, deletion handling, and explicit consent important design questions. They do **not** by themselves settle which additional banking, credit-information, consumer, cybersecurity, outsourcing, retention, or cross-border requirements apply to Nexus or a provider.

The [CBI regulations section](https://www.cbi.ir/section/1453.aspx) links to laws, circulars, supervisory rules, draft regulations, and payment-system rules. The accessible pages did not establish a definitive, current BNPL-specific circular or resolve which entity may lawfully obtain or use each data source. This is an **unresolved diligence item**, not evidence that no such rules exist.

Before any real-data integration, obtain Iranian legal/compliance advice and a written source-by-source matrix covering:

- Which entity is the lender/credit provider, decision controller, processor, and data recipient.
- Whether a provider or Nexus needs authorization, registration, or a specific contractual role.
- Permitted data sources, purposes, consent language, applicant access/correction/appeal rights, and retention/deletion periods.
- Consumer disclosures, total cost, repayment/late-fee language, adverse-decision explanations, and complaint handling.
- Hosting, access, subcontractors, data transfers, incident notification, and security obligations.
- Whether external LLM, embedding, analytics, or observability providers may receive any data—and under what approved controls.

Do not treat this report as approval to export applicant information or to call a credit bureau.

## 4. Model readiness: current state and required improvement

### What the current repository demonstrates

The product documentation correctly identifies the experience as a local demonstration with synthetic data and no live customer or provider connector ([`PRODUCT.md`](../PRODUCT.md)). The scorecard experiment ([`run_scorecard_experiment.py`](../scripts/run_scorecard_experiment.py)) generates synthetic records and labels using a hand-authored formula; it does not learn from observed repayment performance. It uses three synthetic features (`income`, `age`, and `utilisation`) and intentionally introduces a protected-group effect for fairness testing. This is useful for exercising evaluation and governance code, but **not** evidence of predictive power or fair real-world decisions.

A separate public-data benchmark is available through [`run_uci_credit_experiment.py`](../scripts/run_uci_credit_experiment.py). It uses the UCI [Default of Credit Card Clients](https://archive.ics.uci.edu/dataset/350/default+of+credit+card+clients) dataset (30,000 Taiwanese credit-card clients; target is default payment next month; CC BY 4.0). The raw workbook is stored locally under the ignored `data/research/uci-credit-card-clients/` directory and is not committed. Reproduce the local experiment after downloading the UCI workbook with `conda activate nexus` followed by `python scripts/run_uci_credit_experiment.py`. MLflow tracking is local-only in `artifacts/research/mlflow.db`; the run records the dataset hash and attribution, split, features, validation/test metrics, model artifacts, and a 95% person-bootstrap Gini interval.

On Windows PowerShell, download and extract it from the official UCI archive:

```powershell
New-Item -ItemType Directory -Force data\research\uci-credit-card-clients
curl.exe -L "https://archive.ics.uci.edu/static/public/350/default+of+credit+card+clients.zip" -o data\research\uci-credit-card-clients\default-credit-card-clients.zip
Expand-Archive data\research\uci-credit-card-clients\default-credit-card-clients.zip -DestinationPath data\research\uci-credit-card-clients
```

The benchmark excludes ID, age, education, marital status, and sex from model inputs; sex is used only for a descriptive subgroup audit. It compares a WoE scorecard with a histogram gradient-boosting classifier, using a constant-prevalence baseline, 60/20/20 stratified train/validation/test splits, and six-month repayment-derived features. On the fixed seed-42 split, the selected gradient-boosting model has test Gini 0.5590 and Brier 0.1349, versus 0.5055/0.1437 for the scorecard and 0.0000/0.1723 for the constant baseline. The selected-model test Gini 95% person-bootstrap interval is [0.5326, 0.5894] (200 replicates). These are reproducible public-benchmark metrics, not evidence that the model transfers to Iran or BNPL. The dataset has no application-time cohort suitable for temporal validation, and no provider economics or operational cutoff is defined.

The synthetic experiment still has evaluation limitations to resolve before real validation:

- Synthetic observations can include the same person across temporal splits; person overlap is reported but the cohorts are not made disjoint by person.
- The target label is generated from the same synthetic rules that create the data, not a matured repayment outcome.
- The scorecard now fits non-negative coefficients under constraints rather than clipping fitted coefficients after the fact; its monotonicity and calibration still need validation on appropriate provider data.
- Existing promotion thresholds, two-group fairness measures, and a fixed 0.5 approval threshold are scaffolding until justified by provider economics, operating policy, legal review, and representative data.

### Required sequence for a credible model

1. **Agree the business outcome.** Define the product, repayment horizon, observation window, delinquency or loss event, treatment of restructures/charge-offs, repeat applications, and what decision the model is meant to improve. A “30+ days past due” target may be a candidate, not a universal answer.
2. **Prove data rights and lineage.** For every feature, record source, timestamp, consent/permission, missingness, refresh cadence, permitted purpose, and how an applicant can correct an error. Exclude features without a defensible purpose and lawful basis.
3. **Build a mature cohort.** Avoid labels whose repayment window has not elapsed. Document selection effects, missing outcomes, provider policy changes, channel/merchant effects, and repeat-customer leakage.
4. **Use credible holdouts.** Evaluate on later originations and a customer-disjoint cohort; keep feature timestamps strictly before the decision. Report uncertainty and sample counts, not only point estimates.
5. **Compare against a baseline and economics.** Evaluate calibration, discrimination, approval rate, bad rate/loss at policy thresholds, expected contribution after funding/fraud/servicing costs, and manual-review volume. Select cutoffs with the provider; do not inherit generic thresholds.
6. **Validate explanations and fairness.** Test reason codes against the actual score/policy path, assess relevant groups with confidence intervals and adequate sample sizes, document proxy risks and data exclusions, and provide human review and correction routes.
7. **Govern every release.** Version data, features, model, and policy; log decision inputs and outputs subject to retention rules; monitor drift, calibration, loss, approval, overrides, and subgroup outcomes; define rollback and challenger/shadow procedures.

### Recommendation

Do not spend the next model cycle tuning the current synthetic scorecard to a higher headline metric. Use it as a demo/test harness. First secure a design partner and lawful access to de-identified or otherwise approved historical data, agree target economics, and produce a reproducible baseline evaluation. Only then decide whether to improve the scorecard, add a thin-file path, or compare alternatives.

## 5. LLM, RAG, and “JEV”

I assume “JEV” means **Jina Embeddings v3**. If it means another model or service, this assessment does not apply.

### Current implementation in Nexus

- The default adapter is [`EchoLLM`](../src/nexus/adapters/llm_echo.py), which returns a fixed demo-style response and reports mode `demo` with zero external-provider cost. An OpenAI-compatible adapter requires both `NEXUS_LLM_API_KEY` and the explicit `NEXUS_ALLOW_LLM_DATA_EGRESS=true` opt-in; setting a key without the flag fails closed instead of silently falling back to Echo. The API prompt omits decision IDs, raw feature values, scores, and probabilities, but still includes the caller's question, outcome/reason codes, and retrieved policy passages. The endpoint has no authentication or tenant isolation, so this opt-in is for reviewed synthetic/local testing only—not real applicant data. Provider initialization errors are not hidden by an Echo fallback; configuration does not make the feature production-ready.
- [`MarkdownPolicyRetriever`](../src/nexus/adapters/policy_retriever.py) tokenizes Persian/Arabic Unicode text, normalizes common Arabic/Persian character variants and numerals, removes diacritics, and handles half-spaces. It remains a simple keyword-overlap retriever, not an embedding index. The test corpus is synthetic and is only a tokenizer/retrieval smoke test, not a human-reviewed Persian benchmark.
- [`evaluate_retrieval.py`](../scripts/evaluate_retrieval.py) compares retrievers on Recall@k, Precision@k, MRR@k, HitRate@k, and nDCG@k. Its draft [fixture](../tests/fixtures/policy_retrieval_smoke.json) includes Persian queries against English demo passages to expose cross-language gaps; the queries and labels are synthetic and unreviewed. On this smoke set, keyword Recall@3 is 1.0 for English (4 cases) and 0.0 for Persian-to-English (2 cases), overall 0.667. Run `python scripts/evaluate_retrieval.py` for the baseline. This is diagnostic only, not a model-selection result.
- An opt-in [`JinaEmbeddingRetriever`](../src/nexus/adapters/jina_retriever.py) is now available behind `NEXUS_RETRIEVER_BACKEND=jina`, `NEXUS_ALLOW_JINA_DATA_EGRESS=true`, `NEXUS_JINA_API_KEY`, and an explicit `NEXUS_JINA_EMBEDDING_MODEL`. It makes no calls in the default `keyword` mode. When enabled, it sends policy passages and support queries to Jina; enable it only after provider approval, data-residency review, and a human-reviewed benchmark. Its behavior has only been verified with a mocked HTTP API, not a live Jina service.
- The configured `data/policy` directory contains generic English sample documents but no source, owner, version, or approval metadata. The API can retrieve those samples; they must not be represented as provider-approved policy. Explanation responses now distinguish retrieved context from generated citations, reject unsupported citation IDs, and expose configured provider mode at `/support/status` (configuration status, not a connectivity check).

### Safe scope and evaluation plan

Keep the decision deterministic: scorecard and policy decide; a language model may only explain a completed decision using approved evidence. It must not approve, decline, change limits, invent reasons, or make up a path to appeal. Require citations to the source policy/reason, abstention when evidence is missing, and tests for prompt injection, irrelevant retrieval, stale policy, and conflicting sources.

Start retrieval over **approved, versioned policy documents, model cards, and support procedures**, not identity documents, raw bureau files, or full application records. Keep PII out of prompts and logs by default. If a provider later proposes an external API, first approve data residency, subprocessors, retention/training terms, access controls, and legal basis; API keys belong in a local secret manager/environment, never in chat or source control.

The Jina adapter is opt-in and requires `NEXUS_ALLOW_JINA_DATA_EGRESS=true`, `NEXUS_JINA_API_KEY`, and an explicitly selected `NEXUS_JINA_EMBEDDING_MODEL`. It sends the query and indexed policy passages to the external Jina API. The API adapter does not detect or redact PII; keep the default keyword backend until an authorized data-flow review and evaluation are complete.

The [Jina v3 model card](https://huggingface.co/jinaai/jina-embeddings-v3) described a 100-language foundation model and listed 30 specifically tuned languages, excluding Persian. Jina's [current embeddings overview](https://jina.ai/embeddings/) now highlights v5-text small/nano models, so v3 should not be assumed to be the candidate. This does not prove any version performs poorly in Persian; it means **benchmark before selection**. Compare candidate versions against a small, human-reviewed set of policy questions and expected passages; measure Recall@k, Precision@k, MRR/nDCG, citation correctness, abstention, and performance on Persian script variants, half-spaces, Arabic/Persian character variants, numerals, and code-switching. Compare local inference with hosted options before sending any text externally.

## 6. Work to complete before a first customer pilot

### Phase A — Validate the problem and partner

- Interview a small cross-functional set at 2–3 potential BNPL providers: risk, operations, product, engineering, collections/support, and compliance. Include applicant research for consent, status, explanation, and dispute needs.
- Map the current application-to-settlement journey and exception paths: no bureau file, provider timeout, mismatched identity/phone, stale data, duplicate request, policy override, payment/repayment issue, and report correction.
- Identify one design partner with a named risk owner, technical counterpart, lawful data access, a sandbox, and willingness to run shadow decisions.
- Deliver: a validated workflow, problem statement, first integration boundary, and pilot success measures. Do not claim a competitor defect based only on FAQ content.

### Phase B — Close policy, data, and commercial questions

- Obtain legal/compliance review for the exact provider arrangement, data sources, consent text, user disclosures, retention, and complaint process.
- Agree a written data dictionary and data contract: fields, purpose, source, timestamp, null semantics, identifiers, security, retention, deletion, and permitted use.
- Define the commercial model and the economic measure the provider wants to improve (for example, loss-adjusted approval or manual-review effort), plus constraints such as latency and cost.
- Deliver: approved data map, draft DPA/processing terms, API contract, and explicit go/no-go decisions for every external data or model provider.

### Phase C — Make the sandbox operationally honest

- Implement tenant identity/isolation, authentication and role permissions, secret management, encryption, audit controls, backups, rate limits, idempotency, observability, and tested failure/retry behavior before handling real applicant data.
- Build synthetic-data sandbox credentials, sample requests/responses, API documentation, versioning, webhook/replay guidance, and a provider integration test kit.
- Make demo/live modes unmistakable. The current UI and scorecard are demonstrations; do not imply SMS, identity verification, bureau access, or production hosting until actually integrated and tested.
- Deliver: a provider can integrate and exercise the end-to-end flow without production data, while failures and unsupported capabilities are explicit.

### Phase D — Validate offline, then shadow

- Agree outcome maturity and cohort definitions; run baseline, out-of-time, and new-applicant evaluation with uncertainty, calibration, business economics, and subgroup review.
- Replay decisions with versioned inputs and policy. Have the partner review reason codes, exceptions, and manual overrides.
- Run shadow mode first: Nexus produces a logged recommendation alongside the provider's existing process, with no Nexus output changing an applicant outcome.
- Define stop conditions, access review, incident contact, monitoring, rollback, retention, and an independent sign-off before any limited live influence is considered.

### Suggested pilot scorecard

Decide the actual targets with the partner before the pilot. At minimum track:

- Data completeness, source freshness, and external dependency availability.
- Decision latency and end-to-end error/timeout rate.
- Agreement and disagreement with the current process, segmented by reason and policy version.
- Matured repayment/loss outcomes when sufficient observation time has elapsed.
- Approval, manual-review, override, and appeal/correction rates.
- Calibration and group-level results with sample sizes and uncertainty.
- Applicant comprehension/support contacts and the time to resolve a disputed input.
- Integration effort, operational workload, and estimated unit economics.

Do not declare success on model AUC alone or on an unseasoned pilot cohort.

## 7. Priority order

1. **Now:** conduct provider discovery; ask Snapp Pay and iCS24 for current official product materials; validate the legal/data-access path with Iranian counsel.
2. **Next:** choose one design partner, write the data/API contract, define the outcome and unit economics, and agree shadow-pilot gates.
3. **Then:** harden tenant/security and sandbox foundations; supply approved, versioned policy documents; benchmark Persian retrieval; and validate LLM provider status and explanation quality before considering Jina or another embedding model.
4. **Only with approved, mature outcomes:** run a real-data baseline, model comparison, fairness/calibration assessment, and monitored shadow evaluation.
5. **After all gates pass:** consider a tightly limited live pilot with human oversight, explicit rollback, applicant support, and partner approval.

The nearest milestone is therefore **a design-partner and data-readiness package**, not a promise of autonomous AI decisioning. No API key is needed for this research or for that milestone.

## Sources

### Product and market

- Digipay, [Credit and installment purchase](https://www.mydigipay.com/credit/c-credit/) — operator product page, observed 12 Dec 2026.
- Rade, [Bank credit scoring](https://www.rade.ir/credit-scoring/) — operator product page and FAQs, observed 12 Dec 2026.
- SnappPay, [Persian product overview](https://snapppay.ir/) — reviewed 22 Dec 2026.
- Iran Credit Scoring, [iCS24](https://ics24.ir/) — direct fetch failed at transport/DNS/TLS level; no product claims used.

### Law and regulation

- WIPO Lex, [Iran: Electronic Commerce Law (English translation)](https://www.wipo.int/wipolex/en/legislation/details/7711) — Articles 33–35, 42, and 58–59; confirm against official Persian text and counsel.
- Central Bank of Iran, [Laws and regulations index](https://www.cbi.ir/section/1453.aspx) — index of legal/regulatory materials; this research pass did not establish a definitive BNPL-specific rule.

### Model and retrieval

- Jina AI, [jina-embeddings-v3 model card](https://huggingface.co/jinaai/jina-embeddings-v3) — model language/tuning description.
- Jina AI, [current Embeddings API and model overview](https://jina.ai/embeddings/) — current model family overview and API endpoint.
- Nexus source: [`PRODUCT.md`](../PRODUCT.md), [`run_scorecard_experiment.py`](../scripts/run_scorecard_experiment.py), [`scorecard.py`](../src/nexus/domain/scorecard/scorecard.py), [`evaluation.py`](../src/nexus/domain/evaluation.py), [`fairness.py`](../src/nexus/domain/fairness.py), [`quality_gate.py`](../src/nexus/domain/quality_gate.py), [`policy_retriever.py`](../src/nexus/adapters/policy_retriever.py), [`llm_echo.py`](../src/nexus/adapters/llm_echo.py), and [`api.py`](../src/nexus/entrypoints/api.py).
