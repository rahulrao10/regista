# ADR-0002 — UI-first with typed fixture and API adapters

- Status: Proposed; UI-first direction confirmed in the product brief
- Date: 2026-12-19
- Reviewer/approval: Pending
- Related: [UI](../specs/03_UI_UX_SPECIFICATION.md), [Architecture](../specs/05_TECHNICAL_ARCHITECTURE.md), [Roadmap](../specs/06_IMPLEMENTATION_PLAN.md)

## Context

The team wants to perfect the workspace UI before integrating a new backend or LLM. Static mockups cannot demonstrate consistency across Board, List, Issue detail, Overview and Planner.

## Decision

Define shared DTOs, enums, error schemas and a typed Workspace API port. Implement a deterministic fixture adapter with a single normalized canonical issue store and simulated run lifecycle. Render the same production-oriented React routes and components against either fixture or real API. G1 includes fully wired workflows, role/error/conflict states and responsive/keyboard checks. Keep fixture impersonation and simulation explicitly development-only. After design signoff, replace adapters by vertical slice; no direct Prisma or Mongo access in UI components.

## Alternatives considered

- Backend first: delays useful design feedback.
- Independent static fixture per screen: creates data inconsistencies and rework.
- Unstructured API clients per component: couples presentation to storage and external providers.

## Consequences

The team invests in shared contracts early. Fixture behavior must not falsely imply backend security; G2 proves persistence and server authorization independently. Contract changes require synchronized fixture and API updates.

## Validation / revisit trigger

Same mutation visible across all views; fixture and live adapters pass equivalent contract tests; G1 visual and interaction signoff before migration. Revisit if adapter complexity grows beyond the value of separation.
