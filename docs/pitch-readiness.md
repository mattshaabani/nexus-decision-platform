# Nexus pitch readiness for Iran

22 December 2026 · Initial product audit and proposed delivery plan

## Implementation update

The applicant now uses a limited response, Persian guidance and a retry key. The provider queue reads recent tenant decisions, and operators can choose either replay mode. [Local provider checks](provider-integration.md) are available for synthetic integration rehearsals. The table below records the initial audit. The development preview offers two fictional installment plans with separate guarantee terms. Live provider sign-in validation, provider approval and a timed pitch rehearsal remain open.

## Decision

Pitch a provider pilot around one question. Can a support lead explain a guarantee request from the exact decision that an applicant received? Start with Iranian BNPL providers operating multiple plans. Risk owns the rules, support handles questions and engineering must approve integration. Applicants need a clear next step in Persian. Defer expansion into bank lending and FP&A until a provider confirms this problem is worth solving.

The [Iran research](iran-bnpl-market-research.md) documents different public plan requirements. It leaves the value of buying software open. Compare Nexus against a provider's own admin console and manual escalation process. A provider with fast, reliable case reconstruction may have little reason to switch.

## Seven workstreams and acceptance criteria

| Area | Evidence in this checkout | Next deliverable and test |
| --- | --- | --- |
| Product strategy | PRODUCT.md identifies buyers and applicants. No signed pilot is assumed. | Ask risk and support to walk through a recent anonymized case. Record time, handoffs, missing evidence and who owns budget. Pursue a pilot if a buyer identifies a recurring gap and agrees to an evaluation. |
| Product definition | ApplicantJourney.tsx calls score. Applications.tsx lists demoQueue. | Write the first PRD around a shared decision ID. A submitted case must appear after refresh in the correct provider queue. A second tenant must never see it. |
| Design | Persian applicant screens include a demo verification code and internal model details. | Separate applicant and operator views. Test mobile RTL, explicit toman amounts, pending guarantee, rejection and retry. Applicants should be able to state their next action unaided. |
| Data science | The scorecard, evaluation and fairness modules support experiments. Synthetic examples cannot establish Iranian repayment performance. | Follow the [pilot contract](pilot-data-contract.md). Agree on outcome horizon, cohort and thresholds before evaluation. Compare against provider policy on mature, out-of-time records, separately reporting new applicants, calibration and uncertainty. |
| Engineering | The API defaults to OIDC. The frontend request helper has no bearer token handling. Replay from the UI requests a counterfactual. | Connect sign-in, scope the queue and distinguish historical reconstruction from a current-policy simulation. Show an explicit error if the original artifact is unavailable. Verify with two tenants and a browser test. |
| Business | Public product descriptions establish plan variety. Pricing, eligible buyer count and savings remain unknown. | Obtain a named list of reachable providers, procurement feedback and integration cost estimates. Model low, base and high cases with dated toman assumptions. |
| Pitch | The [demo guide](DEMO.md) and investor script provide starting material. | Rehearse a three-minute browser walkthrough twice from clean state. Show the same case ID throughout, label synthetic data, and close with an ask for an offline pilot. |

## Delivery order

1. **First demo.** Use synthetic records. Submit the same fictional applicant to two fictional plans, one requiring a guarantee. Keep the credit outcome separate from the pending document step. Open the saved record in the provider queue, explain the difference in Persian and replay the original decision. Never substitute a sample record after an API failure.
2. **Buyer validation.** In parallel, compare time to a correct answer using existing tools and Nexus on comparable cases. Track median time and incorrect answers separately. Stop or change focus if provider tools already perform as well. The longer-term metric is the share of reviewed cases correctly resolved without escalation.
3. **Pilot and economics.** Test a paid integration plus annual subscription through direct sales. Estimate annual recurring revenue as contracted providers times annual fee. Subtract hosting, support and recurring integration costs for contribution. Track onboarding separately. Size the reachable market from verified eligible providers and plausible contracts, avoiding consumer transaction volume as a proxy for software revenue.
4. **Investment case.** Present problem, workflow, alternatives, measured results, economics and pilot ask. Integration depth and reliable historical evidence could support retention. Test that hypothesis against the cost of internal development. Keep any live deployment contingent on authorized data access, local legal review, offline validation and monitored shadow evaluation.
