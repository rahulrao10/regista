# ADR-0006 — Capacity-aware, explainable employee allocation

- Status: Proposed
- Date: 2026-12-19
- Reviewer/approval: Pending
- Related: [Orchestrator](../specs/04_ORCHESTRATOR_SPECIFICATION.md), [Functional requirements](../specs/02_FUNCTIONAL_REQUIREMENTS.md)

## Context

Allocation must not merely ask an LLM to choose an employee. Team skills, active membership, availability, existing obligations, planning windows and missing data determine feasibility. Story points are team-relative, not hours or personal productivity.

## Decision

Filter candidates by active eligibility, required skill coverage and usable capacity. Count committed executable leaf work, not Epic/parent estimates. Use a deterministic topological/priority ordering with a capacity reservation ledger; choose among feasible candidates by preferred skills, continuity and remaining capacity, then stable tie-break. Return rationale and alternatives. Leave unassigned with a reason when capacity, estimate, fit or availability is unknown. Human review can address narrow capacity warnings with explicit reason; never bypass hard membership or safety constraints. Do not ingest sensitive traits or produce worker performance ratings.

## Alternatives considered

- LLM-only allocation: unverifiable capacity and eligibility.
- Round robin: ignores task constraints and skills.
- Global integer optimization initially: more complex objective tuning and operational cost before pilot signal.

## Consequences

Greedy allocation is transparent but may be suboptimal; actual capacities must be provided and calibrated. Unknown information remains unknown rather than fabricated. Concurrent proposals need transactional capacity guards across relevant projects.

## Validation / revisit trigger

Test insufficient/missing capacity, unestimated leaves, cross-project commitments, no skill match, overrides and competing publications. Consider bounded swaps or optimization only if pilot shows a material feasibility/quality gap.
