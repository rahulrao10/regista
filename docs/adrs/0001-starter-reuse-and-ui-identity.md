# ADR-0001 — Authorized starter reuse and distinct UI identity

- Status: Proposed; starter-reuse direction confirmed in the product brief
- Date: 2026-12-19
- Reviewer/approval: Pending; source authorization is a G0 blocker
- Related: [Product](../specs/01_PRODUCT_REQUIREMENTS.md), [UI](../specs/03_UI_UX_SPECIFICATION.md), [Roadmap](../specs/06_IMPLEMENTATION_PLAN.md)

## Context

The team has identified `daniserrano7/jira-clone` as the intended starting point. Public documentation describes React/TypeScript, Remix, Radix/Tailwind, issue workflows and SQLite/Prisma. The clone's exact commit, dependencies, rights and local behavior have not been verified. The product needs familiar project-management workflows and an original identity.

## Decision

Inventory the actual upstream checkout and retain only code and assets for which the team has appropriate permission. Preserve compatible UI primitives, domain concepts and composition patterns. Define Regista-specific semantic design tokens, workspace layout, Planner and information architecture. Do not reproduce a proprietary logo, illustrations, branding or visually indistinguishable interface. If rights are not established for specific code/assets, implement them independently using approved dependencies.

## Alternatives considered

- Rewrite frontend immediately: risks needless duplication before baseline inventory.
- Import upstream as-is: ownership, asset permissions, coupling and design mismatch are unknown.
- Replicate the reference screenshots exactly: unnecessary for functional compatibility and inconsistent with a distinct product.

## Consequences

The UI can build on verified components or independent alternatives, but a G0 inventory and permission review are needed before reuse. Some replacement work may be necessary. The product's workflow specs remain useful regardless of starter reuse.

## Validation / revisit trigger

Record upstream commit hash, license/permission status, approved asset inventory, baseline test results and component audit; obtain project-owner approval. If source reuse is not available, change only the implementation approach; keep functional specs.
