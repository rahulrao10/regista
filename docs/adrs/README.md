# Architecture Decision Records

Initial ADR series for Regista, 19 December 2026.

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-starter-reuse-and-ui-identity.md) | Reuse authorized starter modules and establish distinct identity | Accepted (2026-12-20) |
| [0002](0002-ui-first-typed-adapters.md) | UI-first vertical slices behind typed fixture/API adapters | Accepted (2026-12-20) |
| [0003](0003-mern-modular-architecture.md) | MERN modular API and separate planner worker | Accepted (2026-12-20) |
| [0004](0004-canonical-work-model.md) | Single canonical issue model and tenant-scoped domain rules | Accepted (2026-12-20) |
| [0005](0005-approval-first-orchestration.md) | Versioned, approval-first planning and validated publication | Proposed (G3) |
| [0006](0006-capacity-aware-allocation.md) | Explicit skill and capacity constraints with deterministic allocation | Proposed (G3) |
| [0007](0007-durable-jobs-and-events.md) | Durable Mongo jobs, idempotent publication and event outbox | Accepted (2026-12-20) |
| [0008](0008-conversational-planning.md) | Saved planning conversations with user-confirmed projects and issues | Proposed |
| [0009](0009-ui-v2-logo-led-design-system.md) | UI v2 logo-led refined geometric neobrutalism design system & Space Grotesk | Accepted (2026-12-20) |

## ADR lifecycle

Proposed → Accepted or Rejected → Superseded if replaced. On acceptance record reviewer and date in the ADR. A superseding ADR links back to the replaced record. Do not imply the decisions were already implemented.

Use [template](TEMPLATE.md) for subsequent ADRs. Cross-reference the relevant [specifications](../specs/00_README.md) and update affected requirements/contracts in the same PR.
