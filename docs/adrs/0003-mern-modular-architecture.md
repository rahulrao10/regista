# ADR-0003 — MERN modular API with separate planner worker

- Status: Accepted
- Date: 2026-12-19 (Accepted 2026-12-20)
- Reviewer/approval: Project Owner (official MongoDB Node.js driver + Zod confirmed)
- Related: [Technical architecture](../specs/05_TECHNICAL_ARCHITECTURE.md)

## Context

The identified starter uses React/Remix and SQLite/Prisma. Regista needs a durable multi-user project API and asynchronous planning. The user has selected MERN.

## Decision

Use React and TypeScript for presentation, preserving Remix routing/rendering initially if compatible; Express/Node TypeScript for authoritative domain APIs; MongoDB replica set for persistence and transactions. Organize the API as a modular monolith with separate Node worker process for orchestration. Keep one authoritative writer through domain services. Share runtime-validated DTO contracts. Use same-origin API proxy where practical and a server-enforced session/RBAC boundary. Select Mongo driver/Mongoose and auth provider before G2.

## Alternatives considered

- Immediate React SPA rewrite: possible later if Remix impedes integration; no initial need proven.
- Keep SQLite/Prisma: conflicts with selected target and intended service/persistence design.
- Numerous microservices: unnecessary operational complexity for pilot scope.

## Consequences

A separate API and worker require deploy/configuration/testing but isolate LLM latency. Replica-set operation adds local and hosted setup complexity. Migration requires preserving IDs, scope and version invariants if actual legacy data exists. No dual persistence write path.

## Validation / revisit trigger

Run a vertical slice from UI to Express/Mongo, prove tenant isolation and multi-document transaction behavior. Revisit Remix, driver and worker topology if testing or measurable scale/latency justify a change.
