---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: []
---

# Nexus frontend surfaces

## Scope and mode
Provider workspace and a separate, simulated applicant journey. Both are task-oriented web surfaces (Operate), Persian-first and RTL.

## Audience and task
Provider risk and operations teams inspect a portfolio, find a request, understand its decision, and review model and policy evidence. Applicants in a provider's app submit a sample request, understand the demo-only consent and OTP stages, then receive a result and practical next steps.

## Proof and constraints
The provider workspace uses the current local API for scoring, lookup, replay, champion metrics, and grounded support. Portfolio figures and queue examples are synthetic and labeled. The applicant path uses synthetic values; its consent and OTP are simulated, and it does not call identity, SMS, credit-bureau, or purchase-history services. Advice must not promise a changed decision or approval.

## Direction contract
THESIS: Decision Route makes the status and evidence of a credit decision legible as a sequence, while preserving familiar provider navigation, filters, charts, forms, and tables.

OWN-WORLD: Cool light surfaces, a deep blue navigation rail, teal completed steps, amber review states, and restrained red declines. Use a crisp Persian system type stack, compact tabular data, explicit route nodes, and timestamp labels. Keep standard web controls and data layouts; the route is the one signature move, not a replacement for navigation or tables.

STORY: A provider can move from portfolio context to a request, then distinguish model output, policy, evidence, and audit state. An applicant sees a separate short path from sample details through demo-only consent and OTP to a decision, explanation, and non-guaranteed suggestions.

FIRST VIEWPORT: The provider opens to a fixed right-side rail, a compact top bar with API and synthetic-data status, a portfolio summary, a labeled model-quality strip, a trend chart, and recent requests. A selected request exposes a clearly labeled route with stage and time. The applicant opens to a dedicated mobile-friendly shell, an honest demo notice, a four-stage route indicator, and one focused form; provider navigation and internal model metrics are absent.

FORM: Decision Route, the assigned direction (index 3) from seed reference seed:2bf0cd4c508fe305. Raises: Labanotation contributes explicit timestamps and durations; Layered Evidence contributes separately named policy, model-output, and input evidence.

Unresolved: Provider-specific policy language, legal consent wording, calendar conventions, and live integrations require validation before production use.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
