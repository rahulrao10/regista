# Regista documentation

Regista is an AI-assisted project execution workspace. A project lead provides requirements, the orchestrator checks scope and constraints, proposes a prioritized and estimated task plan, and recommends assignments to eligible employees. Users retain a conventional manual workspace.

This documentation is the initial planning baseline (v0.1, December 2026). Regista will use a UI-first MERN build for project planning and assignment. The authorized Jira clone import is [Regista’s main UI](../README.md). Architecture details remain proposals until reviewed by maintainers.

## Run the workspace

Follow the [root setup instructions](../README.md) and run `npm run dev` from the repository root. Gate G1 runs the interactive Regista UI on a deterministic canonical fixture store (`shared/` + `src/adapters/fixture/`). Use `npm run check`, `npm run lint`, and `npm run test:unit` to validate TypeScript, boundaries, and domain/contract tests.

## Specifications

| Document | Purpose |
|---|---|
| [Specification index](specs/00_README.md) | Scope, assumptions, evidence, decisions and release gates |
| [Product requirements](specs/01_PRODUCT_REQUIREMENTS.md) | Vision, personas, journeys, MVP boundaries |
| [Functional requirements](specs/02_FUNCTIONAL_REQUIREMENTS.md) | Normative FR IDs, role policy, issue semantics |
| [UI/UX specification](specs/03_UI_UX_SPECIFICATION.md) | Screen IDs, navigation, component behavior, interaction states |
| [Orchestrator specification](specs/04_ORCHESTRATOR_SPECIFICATION.md) | Planning, validation, allocation, review and publication |
| [Technical architecture](specs/05_TECHNICAL_ARCHITECTURE.md) | Migration, services, collections, typed API contracts |
| [Implementation plan](specs/06_IMPLEMENTATION_PLAN.md) | Sequenced tickets, acceptance tests and quality gates |
| [MERN port plan](specs/07_MERN_PORT_PLAN.md) | Confirmed port decisions, delivery sequence and validation |
| [UI v2 implementation spec](specs/08_UI_V2_IMPLEMENTATION_SPECIFICATION.md) | Logo-led refined geometric neobrutalism tokens, Space Grotesk typography, screen-by-screen redesign plan |
| [Jira clone baseline](BASELINE.md) | Reference behavior map, dependencies and smoke-test results |

## Architecture decision records

Read the [ADR index](adrs/README.md) before changing system architecture. Each ADR records the context, alternative approaches, decision, status and consequences. Update through a PR and supersede an accepted decision rather than silently rewriting its history.

## Build order

1. **G0:** Record the Jira clone baseline and map reference behaviors to Regista requirements.
2. **G1:** Complete the original UI shell, shared typed fixture model, core screens and simulated Planner; obtain design signoff.
3. **G2:** Implement authentication, authorization, Express/Mongo persistence and real-time UI synchronization.
4. **G3:** Connect the orchestrator and ship approval-first task generation and assignment.
5. **G4:** Add timeline, forms, replanning and optional automation.

## Working conventions

- Every implementation PR references applicable FR, UI, ticket and acceptance test IDs from the specifications.
- Do not add unreviewed upstream assets, proprietary brand elements, secrets or real employee data.
- Do not treat story points as time estimates or individual performance metrics.
- Document changes in the owning spec; architectural changes need a new/superseding ADR.
- Proposed decisions are not accepted simply because they have a number. Review them before implementation.
