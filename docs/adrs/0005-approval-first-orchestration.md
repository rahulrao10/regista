# ADR-0005 — Approval-first orchestrator and immutable proposal revisions

- Status: Proposed
- Date: 2026-12-19
- Reviewer/approval: Pending
- Related: [Orchestrator](../specs/04_ORCHESTRATOR_SPECIFICATION.md), [Functional requirements](../specs/02_FUNCTIONAL_REQUIREMENTS.md)

## Context

Orchestration must evaluate document requirements, identify ambiguities, generate prioritized/estimated tasks and assign work. Model outputs can be incomplete, contradictory, structurally invalid or stale.

## Decision

Use LLM for semantic checking, decomposition and explanatory proposals; do not trust generated IDs, constraints, workload or computed coverage. A deterministic validation service checks requirements coverage, hierarchy, dependencies, field values and capacity. Persist source snapshots and immutable versioned drafts. Authorized Lead/Admin edits or approves an exact revision. Revalidate current context and permissions transactionally before publication. No canonical work mutation from incomplete analysis or draft; manual work usable throughout.

## Alternatives considered

- Fully autonomous publication at launch: risk of invalid work and unexpected changes.
- Stateless chatbot producing text only: lacks traceability, versioned approvals and integration.
- Pure rules engine for semantic comprehension: insufficient flexibility for ambiguous requirements.

## Consequences

Review creates an explicit human step and revision overhead, with better audit and correction. Model choice, budget and evaluation baseline remain open. Future limited automatic actions need a separate approved policy/ADR and guardrails.

## Validation / revisit trigger

Test ambiguous/contradictory briefs, missing coverage, malformed output, changed requirement revisions, hostile document instructions and stale authorization. Confirm no issue creation before approval and deterministic validation.
