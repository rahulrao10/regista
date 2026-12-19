# ADR-0004 — Canonical issue model and scoped integrity

- Status: Accepted
- Date: 2026-12-19 (Accepted 2026-12-20)
- Reviewer/approval: Project Owner
- Related: [Functional requirements](../specs/02_FUNCTIONAL_REQUIREMENTS.md), [Technical architecture](../specs/05_TECHNICAL_ARCHITECTURE.md)

## Context

Board, List, My Work, Overview and Planner must reflect the same facts. Issue hierarchy, dependencies, points, status, and assignment are used throughout. Multiple users may edit concurrently.

## Decision

One canonical issue per stable internal ID; unique immutable project-scoped display key. Normalize dependencies as edges; validate same-project and acyclic graph/hierarchy. Apply workflow transitions in a shared domain service, use version-checked writes, and audit changes. Default priorities and story-point scale follow the FRD; points nullable and independent of priority. Epics and parents are excluded from additive executable leaf workload to avoid double counting. Every read/write is scoped to authorized tenant/project; display projections honor permissions.

## Alternatives considered

- Separate board/list records: synchronization errors.
- Unbounded nested issue documents: expensive mutation and integrity checks.
- Last-write-wins: silently loses user edits and produces stale plans.
- Store story points as hours: misleading relative complexity semantics.

## Consequences

Analytics and allocation depend on consistent leaf counting. Additional service validation and transaction guards are required for dependency cycles and status changes. Optimistic UI needs rollback/refetch on stale writes.

## Validation / revisit trigger

Pass cross-view consistency, concurrent update, cycle prevention, hierarchical completion, archive/restore and workload denominator tests. Revisit default configuration only through a versioned policy decision.
