# Architecture Decision Records

Initial ADR series for Regista, 19 December 2026.

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-starter-reuse-and-ui-identity.md) | Reuse authorized starter modules and establish distinct identity | Proposed; starter reuse intent confirmed, permission gate open |
| [0002](0002-ui-first-typed-adapters.md) | UI-first vertical slices behind typed fixture/API adapters | Proposed; UI-first direction confirmed |
| [0003](0003-mern-modular-architecture.md) | MERN modular API and separate planner worker | Proposed; MERN direction confirmed |
| [0004](0004-canonical-work-model.md) | Single canonical issue model and tenant-scoped domain rules | Proposed |
| [0005](0005-approval-first-orchestration.md) | Versioned, approval-first planning and validated publication | Proposed |
| [0006](0006-capacity-aware-allocation.md) | Explicit skill and capacity constraints with deterministic allocation | Proposed |
| [0007](0007-durable-jobs-and-events.md) | Durable Mongo jobs, idempotent publication and event outbox | Proposed |

## ADR lifecycle

Proposed → Accepted or Rejected → Superseded if replaced. On acceptance record reviewer and date in the ADR. A superseding ADR links back to the replaced record. Do not imply the decisions were already implemented.

Use [template](TEMPLATE.md) for subsequent ADRs. Cross-reference the relevant [specifications](../specs/00_README.md) and update affected requirements/contracts in the same PR.
