# Regista — Implementation Roadmap, Backlog & Acceptance Gates
**Layer 6 · draft v0.1 · UI-first execution**

This is an implementation sequence, not an estimate of completed work. No upstream files were changed. Copy the document set into your authorized project under docs/ and use the IDs to create issues. Do not begin a wholesale rewrite before source inventory and UI signoff.

## Phase 0 — Establish baseline and source permission (G0)

Run from the existing local clone:
```bash
git status --short
git remote -v
git rev-parse HEAD
git ls-files | grep -Ei '(^|/)(licen[cs]e|copying|notice)(\.|$)' || true
git ls-files src | sort
git ls-files | grep -E '(^|/)(package.json|.*lock.*|schema.prisma|remix.config.*|playwright.config.*)$'
```
Inspect README, package/lockfile, route tree, domain entities, DB schema, components and public assets. Record actual commit and dependency versions in docs/BASELINE.md, verify authorization/license/attributions of code and assets, and seek permission if unclear. Public repo listing did not show a root license; do not assume permission from cloning. If permission unavailable, use independent implementation of this spec, not source/assets. Once authorized, run upstream documented install/setup/test scripts consistent with the actual lockfile; record baseline screenshots, failing tests and bugs before modifying. Never run unreviewed setup scripts with production secrets.

### Read-only upstream evidence & planned treatment

| Module/public evidence | Treatment after verification | First check |
|---|---|---|
| src/app/components, UI, styles (README) | Reuse permitted generic primitives, create original tokens and shell | Inventory actual component paths, prop dependencies, assets |
| src/app/routes (README) | Keep routing/deep links; add target views and adapter | Map loaders/actions/session/route coupling |
| src/domain (README) | Preserve compatible generic types; extend hierarchy/points/priority and validation contracts | Inspect fields/enums; no assumption that story points already exist |
| src/infrastructure/db/schema.prisma (manifest) | Legacy during G1 only; replace behind API | Inspect models, seed, data worth migrating |
| Demo cookie-session user picker (README) | Fixture-only role switch; replace G2 | Identify all session guard calls |
| Board/issue modal/create/edit/comments/drag/drop/SSE (README) | Adapt approved reusable behaviors; tests before refactor | Confirm behavior and cross-tab sync |
| Analytics/backlog described unimplemented (README) | Build Overview/List/My Work from canonical data | Check current clone, no reliance on stubs |
| Storybook, Playwright, lint/type-check (manifest) | Retain useful tooling; verify command and installed versions | Establish CI baseline |

## Phase 1 — Frontend implementation (G1), the immediate deliverable

Priority: **fully navigable and interactive frontend on shared fixture contracts first**, not a collection of static pages. No actual LLM or production database required.

| Ticket | Requirements / screen | Work and acceptance | Depends on |
|---|---|---|---|
| UI-101 | FR-001–006; UI-01–03 | Authorized baseline and semantic design tokens; shell/rail/project navigation/search/role fixtures; route guards; approved assets | G0 |
| UI-102 | All views | Define shared typed DTOs, fixture adapter, seed data, in-memory normalized canonical issue store + optional dev persistence/reset; validate basic operations; no direct Prisma imports in feature UI | UI-101 |
| UI-103 | FR-010–020; UI-07 | Issue creation/detail/field editing, parent/links, priority/SP/assignee, comment/activity, archived state; update canonical fixture; modal/deep link behavior | UI-102 |
| UI-104 | FR-012–017; UI-06 | Adapt board lanes/cards; drag/drop, keyboard menu, optimistic/reject, column counts/reorder and filters | UI-103 |
| UI-105 | FR-013,021; UI-05 | Hierarchical list, filters, grouping, sorting, pagination, inline fields, columns, shared route filters | UI-103 |
| UI-106 | FR-030–032,036; UI-04 | Overview counters/charts/activity, workload, epic progress, planner attention and drilldowns | UI-104,105 |
| UI-107 | FR-033–035; UI-08 | Requirements editor/revision viewer, brief fields and issue mapping in fixtures | UI-102 |
| UI-108 | FR-004–006,031–032,036; UI-03,09,12,13 | People/capacity, settings, projects/My Work, notifications, role handling | UI-102,103 |
| UI-109 | FR-040–048; UI-10/11 | Planner mock state machine + requirements findings/clarification, task preview, allocation table, versioned approval, simulated publish into canonical fixture | UI-103,107,108 |
| UI-110 | UI-01–13 | Responsive polish, keyboard/focus, empty/error/offline/permissions/stale, link regression, visual review; UI-only acceptance suite | UI-104–109 |

**Fixture seed contract:** Create workspace "Studio", projects REG (active, rich data), DEM (empty), ARC (archived). REG has lead, frontend member, backend member, QA member with unknown capacity, viewer; 2 epics and ≥12 actionable issues spanning 5 statuses, 5 priorities, 1 null points, 1 unassigned, 1 blocked, 1 overdue, 1 done/closed, 1 subtask, 1 archived. Use deterministic relative dates or frozen fixture clock; no real personal user data. Use three requirement revisions and at least three sample plan outcomes: needs-input, valid review with unassigned risk, stale/failed. Seed traceable requirement ID and draft ID mapping. Keep fixture and real DTO shapes identical; dev badge and reset option; never demo role impersonation in production.

**Design signoff:** review actual running app with 1440/1280/1024/390 widths; user validates shell, Overview, List, Board, Detail, Requirements, People, Planner. Compare functional capabilities against provided screenshots rather than pixel equality. Verify no copied vendor visual assets. Freeze token system and route map; document design decisions. Do not start large backend changes before G1 acceptance.

## Phase 2 — Persisted MERN workspace (G2)

| Ticket | Scope / test |
|---|---|
| BE-201 | Express + Node TypeScript modules, Mongo replica-set setup, env, shared schema, integration harness, indexes; health/readiness |
| BE-202 | Auth provider + secure sessions, invite/project membership, role/tenant checks; deny unauthorized direct reads/writes and SSE |
| BE-203 | Project/member/skills/capacity APIs, key generation/version controls; duplicate and archived handling |
| BE-204 | Issue CRUD/archive, comments, dependency/hierarchy/state transition validation, atomic rank + activity/outbox; concurrency and cycles |
| BE-205 | Aggregates, list/board/search/My Work, query filters, metrics, notification, SSE replay/refetch + role filtering |
| BE-206 | Versioned requirements/doc APIs and link mapping; stale revision conflict and scope checks |
| BE-207 | Switch fixture to real adapter in vertical slices (auth/projects → issue CRUD → list/board/overview → docs/people/preferences); contract tests for both |
| BE-208 | Legacy data inventory/migration or new seeds, backups, cutover, CI, security/persistence E2E; remove legacy direct DB paths after validated cutover |

All foundation functionality persists, role policy enforced on server, A/B issue data consistency visible after reload/second session. Keep planner simulation out of production or explicitly disabled with explanatory state until G3.

## Phase 3 — Real orchestrator beta (G3)

| Ticket | Scope / test |
|---|---|
| AI-301 | Durable run/snapshot model, queue/worker leases, input versioning, scoped context, cancellation and failure paths |
| AI-302 | Requirement checker with source references, blocking finding resolution/waiver policy and clarifications |
| AI-303 | Structured planner + schema, hierarchy, deduplication, acceptance criteria and coverage |
| AI-304 | Pure dependency/priority/point validation and deterministic capacity allocation; explicit null assignments and rationale |
| AI-305 | Versioned proposal storage/editing, review UI live adapter and revalidation; stale handling |
| AI-306 | Atomic exact revision publication + issue mapping, idempotency keys, concurrency guards, audit/outbox; notify only after commit |
| AI-307 | End-to-end UI: start → check → clarify → review → allocate → approve → Board; failure/retry/model cost/latency telemetry |
| AI-308 | Evaluation suite against diverse briefs, permission/adversarial documents, concurrent runs, capacity contention; pilot with Lead approval |

## Phase 4 — Extension backlog (G4/P1)
Timeline with dates/deps; intake forms; supported external document ingestion; sprint/backlog planning and saved views; optional policy-driven replanning and explicit approval diff; controlled automation policy if requested; integrations; richer charts. Prioritize from pilot feedback; do not put nonfunctional fake links in G1.

## Acceptance matrix (minimum, link to tickets)

| Test ID | Requirement(s) | Scenario / expected result | Gate |
|---|---|---|---|
| AT-01 | FR-001–004 | Sign-in, role restrictions, direct route and API deny unknown workspace/project | G1 fixture, G2 live |
| AT-02 | FR-010,015 | Create with priority HIGH, 5 pts, valid owner/title; key unique and new item once in relevant views | G1/G2 |
| AT-03 | FR-011,019 | Edit priority/SP in list then detail/board/overview reflect; activity old/new; stale version conflict preserves edits | G1/G2 |
| AT-04 | FR-012,014 | Valid drag/reorder; keyboard equivalent; forbidden jump/blocked transition rollback; reload retains state | G1/G2 |
| AT-05 | FR-013,021 | Search + assignee filter + priorities, ancestor context, grouped mode, column toggle; URL and counts correct | G1/G2 |
| AT-06 | FR-017,020 | Create parent and children, reject cyclic links/cross-project parent, require children done before parent, archive prevention | G1/G2 |
| AT-07 | FR-018,019 | Comment text sanitized; author edit, permission deny; chronological activity | G1/G2 |
| AT-08 | FR-030–032 | Seed metrics calculated against frozen clock; count/point workload and unestimated separately; no parent double counting; drilldowns match | G1/G2 |
| AT-09 | FR-033–035 | Save revision 2, read revision 1; requirement link to older source preserved; stale write blocked | G1/G2/G3 provenance |
| AT-10 | FR-005,006,036 | My Work updates assignment; search scoped; notification read and navigates; no duplicate event | G1/G2 |
| AT-11 | UI states | All routes at target widths, keyboard menu/drag equivalent, focus return, text contrast/labels, no body overflow | G1 |
| AT-12 | FR-040–042 | Check ambiguous requirement returns source-backed blocker, answer then coherent review; no live issue writes | G1 simulation/G3 |
| AT-13 | FR-043–044 | Over-capacity/unknown skill/cycle proposal rejected or unassigned as applicable; assignment reason shown; no invalid publish | G1 simulation/G3 |
| AT-14 | FR-045–046 | Edit proposal revision; old approval fails; valid approval creates exact planned issues/links atomically with provenance | G1 simulation/G3 live |
| AT-15 | FR-046–048 | Retry/double-click idempotence; role revoked/doc/issue/capacity changed after review causes conflict; no partial issues | G3 |
| AT-16 | FR-048 | Failure, lease expiry, canceled run, malformed model response; manual board stays usable and retry safe | G3 |
| AT-17 | FR-002,004,032 | Cross-tenant REST/search/SSE/metrics, capacity field exposure, unauthorized role escalation denied | G2/G3 |
| AT-18 | FR-043–048 | Two concurrent proposals compete for one member capacity; exactly one valid publication or both feasible; no overbooking | G3 |
| AT-19 | FR-037–038 | Unscheduled timeline items shown honestly; request intake requires triage | G4 |

For each test store input fixture, steps, expected result, actual result and screenshot/log where useful; mark pass/fail/not run. Every PR links one or more tickets and corresponding requirement/test IDs. No test is marked passed in this document.

## Definition of done (per change)
- Acceptance cases pass; TypeScript, lint and relevant unit/integration/e2e scripts pass from clean install.
- Style approved across target sizes and all actionable controls wired; empty/error/loading and accessibility considered.
- Source ownership/license and dependency changes recorded; no copied Atlassian branding, no secrets/PII.
- API changes documented, version guarded/tenant scoped; fixture still conforms; tests cover failure paths.
- No placeholder or mock in production; AI actions explicit, reviewable, audit recorded, retry safe.
- Review by peer and product/design owner at applicable gate; update docs if behavior differs.

## First implementation instruction
Start with G0 and UI-101/102, then UI-103/104/105. The issue model/detail and one canonical fixture store are the foundation: finish those before adding dashboards and planner screens. Once G1 is signed off move to persistence. This order prevents duplication, gives a tangible UI early, and keeps the AI layer from driving a premature backend rewrite.
