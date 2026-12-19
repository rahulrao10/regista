# Repository Guidelines

## Project Overview & Structure

Regista is an AI-assisted project planning and assignment workspace built with a UI-first MERN architecture (React + Remix UI, shared TypeScript/Zod contracts, Express `/api/v1`, MongoDB replica set, and an approval-first planner worker). Start at [docs/README.md](docs/README.md), [docs/specs/00_README.md](docs/specs/00_README.md), and [docs/adrs/README.md](docs/adrs/README.md).

- `docs/specs/` — Normative specifications (`00`–`07`). Layer 2 owns business rules (`FR-*`); Layer 3 owns UI/UX (`UI-*`); Layer 4 owns orchestrator rules; Layer 5 owns API/data contracts; Layer 6 owns delivery gates (`G0`–`G4`) and acceptance tests (`AT-*`).
- `docs/adrs/` — Architecture decision records (`0001`–`0007`). Never silently rewrite an accepted ADR; supersede it with a new ADR linked back to the original.
- `shared/` — Shared runtime-validated DTOs (`zod`), enums, error shapes, `WorkspaceApi` port, and pure domain logic (status transitions, hierarchy/DAG cycle validation, leaf workload math, RBAC matrix).
- `src/adapters/` — Typed `WorkspaceApi` implementations: deterministic canonical fixture adapter for G1 (`fixture/`) and Express HTTP adapter for G2 (`http/`).
- `src/app/` — Remix routes, Regista shell, reusable Radix/Tailwind primitives, and feature views.
- `src/infrastructure/` — Legacy starter Prisma/SQLite code retained for baseline reference only until G2 cutover (`BE-208`).
- `server/` — G2+ Express `/api/v1` modular API, official MongoDB Node.js driver persistence, sessions/RBAC, outbox, SSE, and G3 planner worker.
- `tests/` — Vitest unit & adapter contract tests, MongoDB replica-set integration tests, and Playwright E2E tests.

## Architectural Boundaries (Mandatory)

1. **No direct database access in UI:** New routes, loaders, actions, and components in `src/app/` MUST talk exclusively through the typed `WorkspaceApi` port (`src/adapters/`). Never import `@prisma/client`, `src/infrastructure/db/*`, or `mongodb` from UI feature code.
2. **Single canonical issue model:** Board, Work List, Issue Detail, My Work, Overview, and Planner MUST all derive from one normalized canonical issue store (`FixtureWorkspaceApi` in G1, MongoDB in G2). Never create page-local dummy datasets.
3. **Shared pure domain rules:** Status state machine, blocked-dependency checks, parent/child & DAG cycle validation, leaf workload calculations, and RBAC permission checks MUST live in `shared/domain/` and be reused identically across UI, fixture adapter, and Express services.
4. **No fake features or production demo auth:** Do not expose dead/placeholder nav links (Timeline/Forms remain deferred to G4). G1 fixture role switching MUST be explicitly labeled development-only and disabled in G2 live mode.

## Design System & Typography Rules (Locked v1.0)

Follow [docs/specs/03_UI_UX_SPECIFICATION.md](docs/specs/03_UI_UX_SPECIFICATION.md) Section 3 strictly:

- **Semantic tokens only:** Use Regista semantic CSS variables (`--regista-*`) and their mapped Tailwind utility classes (`bg-canvas`, `bg-surface`, `bg-rail`, `text-ink`, `text-muted`, `border-line`, `bg-brand`, etc.). Do NOT introduce raw hex color literals or legacy Atlassian/Jira Blue classes in feature components.
- **Identity & themes:** Support **Light (default)**, **Dark**, and **System** themes only. Never reintroduce upstream `"Jira Clone"` strings, external upstream links, or novelty themes (`barbie`, `lava`, `lime`).
- **Typography:**
  - Primary UI font: self-hosted `Inter` (`font-sans`, fallback `system-ui, -apple-system, sans-serif`).
  - Monospace font: self-hosted `JetBrains Mono` (`font-mono`, fallback `ui-monospace, monospace`) for issue keys (`REG-12`), story-point chips (`5 pts` / `—`), and code/markdown literals.
  - Always apply `tabular-nums` to KPI counters, story points, percentages, dates, and workload tables.
  - Type scale: Page titles `24–28px` semibold (`-0.02em`), section headers `16–18px` semibold, body `14px`, dense tables `13–14px`, metadata/badges `12px` (never use `12px` for primary KPI values).
- **Spacing, radii & elevation:** Use the `4/8/12/16/20/24/32px` spacing scale; `6px` inputs/buttons/pills, `10px` cards/panels, `16px` dialogs/drawers; border-first surfaces with shadows reserved for popovers, menus, and dialogs.
- **Accessibility (WCAG 2.2 AA):** Never communicate status or priority by color alone (always include text + distinct icon/weight); provide keyboard alternatives to every drag-and-drop action; preserve visible `2px` focus rings (`--regista-focus`); return focus when closing dialogs/drawers; respect `prefers-reduced-motion`.

## Domain Invariants (Never Violate)

- **No double-counting workload:** Epics are containers omitted from default Board lanes and execution capacity totals. When an issue has subtasks, count executable leaf subtasks only; report unestimated leaves separately rather than treating `null` story points as `0`.
- **Priority ≠ Story Points:** Priority (`HIGHEST`–`LOWEST`) measures urgency/impact; story points (`1, 2, 3, 5, 8, 13, 21`, nullable) measure team-relative complexity—never convert points to hours or couple priority to points.
- **Strict workflow & dependency integrity:** Default workflow is `TODO → IN_PROGRESS → IN_REVIEW → DONE → CLOSED`. Blocked issues (unresolved `dependsOn`) cannot move into `IN_PROGRESS`, `IN_REVIEW`, or `DONE`. Parents with open subtasks cannot complete. Reject cross-project links and hierarchy/dependency cycles.
- **Approval-first & ethical allocation:** Never mutate canonical issues before explicit Lead/Admin approval of an immutable plan revision. Never ingest sensitive employee traits or display individual worker performance/productivity scores.

## Local Development & Validation Commands

- Install dependencies: `npm ci` (or `npm install` when adding approved packages)
- Type-check: `npm run check` (`tsc --noEmit`)
- Lint: `npm run lint`
- Unit & adapter contract tests: `npm run test:unit` (Vitest)
- Build CSS + Remix app: `npm run build`
- Run locally: `npm run dev` (cross-platform; serves at `http://127.0.0.1:3000`)
- Playwright E2E tests: `npm test`
- Whitespace check: `git diff --check`

All scripts MUST work cross-platform (including Windows PowerShell 5.1 — avoid POSIX-only `VAR=val cmd` prefixes in `package.json`).

## Style, Testing & Pull Requests

- Keep specification filenames in `NN_TOPIC.md` and ADRs in `NNNN-short-title.md` using [docs/adrs/TEMPLATE.md](docs/adrs/TEMPLATE.md).
- Run `npm run check`, `npm run lint`, `npm run test:unit`, and applicable Playwright `AT-*` tests before completing any change. Record expected vs. actual results and attach screenshots for visible UI changes.
- Use short imperative commit subjects with scope prefixes (`docs:`, `feat:`, `fix:`, `chore:`, `test:`). Every PR MUST reference applicable ticket IDs (`UI-*`/`BE-*`/`AI-*`), `FR-*`, `UI-*` screens, and `AT-*` acceptance tests, and update the owning spec when behavior changes.
