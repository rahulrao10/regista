# Regista MERN Port Plan

**Status:** Gate G2 implemented (2026-12-20); Prisma runtime removed; Gate G3 live Planner worker next.

## Product and migration decisions

Regista combines a manual project workspace with an approval-first planner. Leads turn versioned requirements into a proposal with priorities, story points, dependencies, and suggested assignees. Approval publishes ordinary issues into the Board, List, My Work, and Overview. Manual workflows work independently of the planner. See the [product requirements](01_PRODUCT_REQUIREMENTS.md).

Build in the top-level `regista/` checkout. The [authorized UI import](../../README.md) provides project switching, board drag and drop, issue detail deep links, comments, and cross-tab refresh. The inspected checkout at `51b98bf` couples these flows to Remix loaders and actions, Prisma over SQLite, and an in-process event emitter. The import uses substitute assets for fonts and artwork. Seed MongoDB with fresh Regista data and leave the existing SQLite database in place.

## Architecture

- **React and Remix** own routing, server rendering, forms, and UI state. Remix loaders and actions call a typed workspace adapter. Use a deterministic fixture adapter for G1 and an HTTP adapter for G2. Keep route and component interfaces consistent across both.
- **Express and Node.js** own `/api/v1`, authentication, membership checks, validation, and domain rules. Serve Express and Remix under one origin. Forward the session cookie on server-side API calls and expose authenticated project updates through server-sent events (SSE). Keep persistence access inside the backend.
- **MongoDB** is the authoritative store. Use the official Node.js driver with a replica set. Scope reads and writes by workspace and project, use stable IDs, and allocate issue numbers atomically per project. Validate and apply issue changes, record activity, and write the outbox event in one transaction. Emit events after commit so other tabs can refresh affected views.
- **Shared TypeScript contracts** define DTOs, runtime validation, and error responses. Version edits to detect conflicts and use idempotency keys for create and publish operations. Board, List, My Work, and Overview read from one canonical issue model.

See the [technical architecture](05_TECHNICAL_ARCHITECTURE.md) for data models and API contracts.

## Delivery sequence

1. **G0 — Record the baseline.** The [Jira clone baseline](../BASELINE.md) records the inspected revision, maps its behaviors to Regista tickets, and describes the reference smoke test. The source import and fresh seed strategy are recorded above.
2. **G1 — Build the interactive UI.** Start with the workspace shell, typed fixtures, and issue creation and detail. Build Board and hierarchical List on the same fixture store, then add Overview, My Work, Requirements revisions, People and Capacity, settings, and the simulated Planner. Review keyboard access, responsive layouts, and error states in the running UI before backend cutover.
3. **G2 — Deliver the persisted workspace.** Set up Express and MongoDB. Implement invite-only email and password sign-in, expiring single-use invites, Mongo-backed sessions, and server-enforced roles. Use production email delivery and a local mail catcher. Switch to the live adapter in order: auth and projects, issue workflows, derived views and SSE, then requirements and people. Production uses the live adapter and keeps the Planner disabled until G3.
4. **G3 — Connect the live Planner.** Add a durable worker, source-backed requirement checks, and deterministic validation and allocation. Require Lead or Admin approval of an exact proposal revision. Recheck requirements and capacity before publishing atomically through the existing issue service.

See the [implementation roadmap](06_IMPLEMENTATION_PLAN.md) for ticket sequencing and release gates.

## Acceptance

- Run the roadmap acceptance cases against fixtures and the live API where applicable. Verify that an issue created or edited in one view appears in the others, survives reload, and updates a second session.
- Use MongoDB replica-set integration tests for tenant isolation, role revocation, dependency cycles, concurrent updates, archive rules, and transaction rollback. Use Playwright for the main user journeys, keyboard board moves, and direct issue links.
- Verify that simulated Planner approval updates the shared fixture store. At G3, verify that stale approval creates zero issues and repeated publication creates exactly one issue set.
- Run persistence checks in CI or an environment with a reachable replica set. During planning, the local SQLite database was readable and the workspace lacked access to the Docker socket.

See the [acceptance matrix](06_IMPLEMENTATION_PLAN.md#acceptance-matrix-minimum-link-to-tickets) for scenario IDs.
