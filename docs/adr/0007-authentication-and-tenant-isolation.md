# ADR 0007 – API authentication and tenant isolation

## Status

Partially implemented. The API validates OIDC access tokens and scopes. The browser supports authorization code with PKCE and permission-aware routing. See the [integration guide](../provider-integration.md#browser-sign-in). Partner-specific identity integration and pilot approval remain open.

## Context

The original service stored decision records and the champion without a tenant key. This design addresses ownership checks for reads and actions on a decision. Authentication added only to scoring or support routes would leave other sensitive routes exposed.

The pilot may have both human risk/operations users and provider machine integrations. They need different identity lifecycles and permissions. A shared static API key would not identify a human, support per-tenant authorization, or provide an adequate audit actor.

## Decision

### Identity model

- Use a standards-based OAuth 2.1 / OpenID Connect identity provider selected with the design partner. Nexus validates access-token signature, issuer, audience, expiry, not-before, and required scopes using the provider's published signing keys.
- Human users authenticate through the partner-approved OIDC flow. Browser sessions must not expose long-lived service credentials; use the approved session/BFF or short-lived PKCE-based client pattern.
- Server-to-server integrations use distinct client identities, scoped credentials, and tenant bindings. Prefer the partner's OAuth client-credentials or mutually authenticated service-to-service pattern; do not substitute a single shared secret for tenant identity.
- Resolve tenant from the verified identity/registration. Never trust a `tenant_id` supplied only in a request body, query parameter, or unverified header.
- Keep authorization decisions server-side and deny by default. Separate human and service principals, record actor and tenant on audited actions, and do not accept caller-selected `override_by`.
- The LLM API key and `NEXUS_ALLOW_LLM_DATA_EGRESS` are outbound provider configuration, not caller authentication.

### Route authorization matrix

| Route | Access requirement |
|---|---|
| `GET /health` | Public liveness/readiness only; no tenant or configuration data |
| `GET /` | Public minimal service metadata, or disabled outside development |
| `GET /support/status` | Internal operations/support-read scope; do not expose secrets |
| `POST /score` | Authenticated tenant service with decision-create permission |
| `GET /decisions/{decision_id}` | Decision-read permission and tenant ownership check |
| `POST /decisions/{decision_id}/replay` | Decision-replay permission and tenant ownership check |
| `POST /support/explain` | Support-explain permission and tenant ownership check; separate outbound-LLM egress approval remains required |
| `POST /support/fpa-investigate` | Tenant-scoped analytics/support permission and access to every referenced record |
| `GET /champion` | Tenant-scoped model-read permission; champion registry must be tenant-aware |
| `/research/credit-benchmark*` | Separate research capability and rate limit; never use this path for applicant decisions |
| API docs/OpenAPI | Development-only by default; protect or disable in deployed environments |

The exact scope names and role mapping are to be agreed with the partner. The matrix is a minimum coverage map, not a substitute for endpoint-by-endpoint authorization tests.

### Tenant-aware persistence is a prerequisite

Before enabling multi-tenant traffic:

1. Add `tenant_id` to the decision domain and storage schema with a migration/backfill policy; new writes require tenant context.
2. Make decision lookups, replay, support, audit, and list/query operations tenant-scoped at the storage boundary—not only in route code.
3. Give decision/audit identifiers tenant-safe uniqueness and indexes. Avoid existence leaks across tenants; unauthorized and nonexistent IDs should not be distinguishable to callers.
4. Scope champion/model artifacts, policy configuration, support audit records, and monitoring windows by tenant and version.
5. Add cross-tenant denial tests for every route that accepts an object identifier, including decision, replay, explanation, and model resources.

The existing single-tenant SQLite store and global champion artifact do not meet these requirements. A token check alone would not create tenant isolation.

## Consequences

- The local synthetic demo may retain an explicit development-only mode, but it must be impossible to mistake that mode for an authenticated deployment.
- The selected identity provider, claim contract, user provisioning/deprovisioning, service credential rotation, tenant onboarding, and override permissions are partner decisions.
- Authorization must be tested together with tenant-aware persistence and audit migration. Do not ship an endpoint-only API-key patch and call it multi-tenant security.
- External model egress remains independently controlled. Authentication does not establish legal permission to send applicant data to an LLM or embedding provider.

## Go-live gates

- Partner identity provider and user/service principal contract approved.
- Route matrix and scopes implemented, reviewed, and covered by positive and cross-tenant negative tests.
- Tenant-aware persistence and artifact access migrated and verified.
- Secrets rotation, revocation, rate limits, audit retention, and incident response tested.
- Legal/data review approves the actual fields, purposes, processors, residency, and retention.
