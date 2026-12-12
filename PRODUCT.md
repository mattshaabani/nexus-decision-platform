# Product

<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
- BNPL providers in Iran buy and integrate Nexus. Their risk and operations teams use the provider-facing workspace to review decisions, model performance, and audit evidence; product and engineering teams configure and integrate the service.
- People applying for BNPL through a provider's app are a separate end-user audience. Their journey must explain the request, consent, verification, decision, and any practical next steps without exposing internal risk tooling.

## Product Purpose
Nexus is a B2B credit-decisioning platform for BNPL providers. It supports a flow from an application made in a provider's app, through consented data checks and decisioning, to an auditable result. Success means providers can integrate the service into their own products and operate governed decisions, while applicants can understand a result.

## Positioning
The product mechanism is deterministic scorecard-and-policy decisioning, with versioned governance, audit and replay, and a subordinate explanation layer. The explanation agent must not approve, decline, or change a decision. A competitive position has not yet been validated with customers.

## Operating Context
- An applicant requests BNPL credit in a provider's app, supplies identity and contact details, and gives permission for relevant financial or purchase-record checks.
- The flow may include a one-time code sent by the provider or a credit-information partner before a decision.
- Nexus returns a decision and reason information to the provider. For a declined applicant, an explanation and practical next steps belong at the end of that journey.
- The provider-facing workspace should make decisions, model results, policy versions, and audit evidence understandable through clear tables, charts, and a time-ordered decision trace.
- The product is Persian-first and right-to-left. Local date/calendar conventions and final terminology still need product validation.

## Capabilities and Constraints
- The current repository is a local demonstration: scorecard training, policy-based decisions, model promotion checks, audit storage, replay, and grounded support paths are implemented.
- Demo artifacts and data are synthetic. There is no real customer, production integration, or validated production-scale deployment. Digipay was mentioned only as an example, not as a customer or integration.
- The frontend may show a complete simulated applicant journey with sample identity/contact fields, an explicit demo-only consent step, a fixed demonstration OTP, decision explanation, and non-guaranteed improvement suggestions. The demo does not send SMS, check identity, retrieve external financial or purchase data, or use real applicant identity. Only synthetic scoring features are sent to the local decision API.
- Provider-specific database/API connectors and production consent, identity, and OTP orchestration remain future product work, not capabilities to present as live.
- Modular provider integrations and the ability to scale to many users are design goals, not established operational guarantees.
- Identity, contact, birth-date, financial, and purchase data are sensitive. Design for explicit permission, clear data-use explanations, and least-necessary collection; Iran-specific legal and compliance requirements remain to be validated.

## Evidence on Hand
- The repository contains synthetic scorecard experiments, local demo artifacts, a Python API and React frontend.
- There are no production customer references, case studies, validated performance claims, or live provider integrations.

## Product Principles
- Keep credit outcomes deterministic, governable, auditable, and open to human review.
- Keep explanation subordinate to the decision; distinguish model reasons from suggested next steps.
- Treat consent and sensitive applicant data as part of the core experience, not a setup detail.
- Keep provider operations and applicant-facing experiences visibly separate while preserving a coherent product identity.
- Make the provider integration modular without implying production readiness before it exists.
- Label synthetic demonstrations and planned capabilities honestly.

## Brand Commitments
- Product name: Nexus Decision Platform.
- B2B focus: BNPL providers in Iran.
