# Regista — UI v2 Functional & Implementation Specification

**Target:** `rahulrao10/regista`, branch `feat/reggie-chat`  
**Audited baseline:** `f893af2` — “feat: plan projects in a chat with Reggie” (branch HEAD checked 20 December 2026).  
**Source:** https://github.com/rahulrao10/regista/tree/feat/reggie-chat  
**Document status:** proposed implementation contract for owner review; no application code changed.  
**Recommended repository destination:** `docs/specs/08_UI_V2_IMPLEMENTATION_SPECIFICATION.md` (companion to Layer 3, not a replacement for functional/domain/API specs).  
**Design direction:** logo-led, refined geometric neobrutalism. **Primary font:** Space Grotesk.  
**Delivery approach:** foundation first, then one screen at a time. Preserve existing Remix routes, component placement, typed interfaces, feature behavior and persistence.

---

## 0. START HERE — instructions for the IDE agent

This is a codebase-specific contract, not permission to rebuild Regista from scratch. Read this file in full and then read `AGENTS.md`, `docs/README.md`, `docs/specs/00_README.md`, `docs/specs/03_UI_UX_SPECIFICATION.md`, `docs/adrs/README.md` and relevant functional/architecture specifications. Compare the current checkout with the audited revision. If files or behavior differ, report the difference and update the implementation plan to the actual code; never restore an older version over newer work.

### 0.1 Execution prompt (paste into the IDE agent)

> You are implementing Regista UI v2 on feat/reggie-chat. Read this document and AGENTS.md. Treat all paths, route URLs, form payloads, loader/action response shapes, typed contracts, domain rules and authorization as protected. Do not modify server/data behavior or reorganize project directories for visual work. Implement ONLY the phase/screen I authorize. Start with the baseline audit and design-system decision, then the shared styling and shell foundation. Reuse existing atoms and extract small typed presentational units only where helpful, in existing component/feature directories. Do not redesign other screens yet. Before editing, list exact files, affected routes, existing behavior to preserve, and acceptance tests. After editing, run the checks in §11, review both themes and responsive states, show before/after screenshots if possible, list deviations and wait for the next screen. Do not claim checks passed if they were not run.

### 0.2 Non-negotiable constraints

- **Do not change the project structure.** Keep the existing `src/app/routes`, `src/app/components`, `src/app/ui/regista`, `src/app/ui/regista/chat`, `src/app/lib`, `src/adapters`, `shared`, `server`, and `tests` boundaries. Do not introduce a new route convention, UI framework, state management library, monorepo or parallel design system.
- Keep original filenames, exports, URL patterns and public props wherever possible. A new small presentational component or utility may be added beside its current consumers, not by moving everything into a newly invented folder tree.
- Keep routes responsible for loaders, actions, metadata, error boundaries and assembling views. Keep existing `useLoaderData`, outlet data, fetchers, forms, URL state and revalidation connected. UI atoms are presentation-only; feature organisms accept typed props. Do not couple them to the database or LLM.
- Keep `WorkspaceApi`, shared Zod/TS contracts, fixture and HTTP adapters, domain rules and server persistence unchanged. Preserve the existing invite-acceptance endpoint and existing live event connections. Do not add new direct REST calls; retain the existing typed resource routes/SSE patterns. Do not substitute local mock data for real results.
- Preserve Remix action intents and hidden inputs, issue/entity IDs, expected versions, idempotency keys, cache headers, session cookies, search parameters, redirect destinations, protected routes, SSE listeners and error envelopes. No silent data loss, duplicate requests, guessed capabilities or auto-publish.
- Never modify authorization to make an action visible. Use the existing session roles, `canPerform` and archive checks; the server remains authoritative. No exposing private conversation or capacity data.
- Do not implement deferred Timeline, Intake/Forms, unsupported recovery/signup, generic analytics, profile pages, or any other feature just to fill space. Do not remove working affordances while styling.
- Do not delete tests, generated assets, or legacy compatibility exports merely because they are not currently prominent. Use a separate approved cleanup PR if necessary.
- Retain the original Regista mark at `public/images/regista.svg`. Original visual identity only; no imitation of another proprietary product.
- Follow Windows-compatible npm scripts; make scoped changes, no unrelated formatting, no generated CSS committed unless existing repository policy requires it. Do not alter or expose environment secrets.

### 0.3 Normative spec change / approval gate

The existing `AGENTS.md` and Layer 3 §3 explicitly lock v1 typography, colours, radii and shadows. ADR-0001 is Accepted and requires a distinct identity; ADR-0008 (conversations) is Proposed in the checked-out docs but its live UI is present.

Before implementation, obtain owner sign-off on the v2 visual rules here (or explicit confirmation to proceed with this document). Create the next available ADR using `docs/adrs/TEMPLATE.md` (candidate `0009-ui-v2-logo-led-design-system.md`; verify sequential availability first). Record owner/date/decision, link to ADR-0001 and specify that the v2 design-token lock supersedes the **v1 visual details**, not the requirement for authorized reuse/original identity. Do not silently edit an accepted ADR or change unrelated ADR statuses. If an accepted decision actually conflicts, use the repository's supersession lifecycle. Update the relevant design rules in `AGENTS.md` and Layer 3 §§1–3, related component/state guidance and the docs indexes in the same design-system PR. Keep FR-* and API contracts intact. If the owner has not approved the replacement, stop before changing locked implementation rules.

### 0.4 Scope and completion

This specification covers **all 28 actual Remix route modules** (15 content screens, 2 nested layout modules, 1 explicit 404 stub, 2 redirects, 8 action/resource modules), root document/error states, all runtime shared component modules, and the important support modules and stories. It describes actual baseline behavior separately from requested styling and flags incompletely implemented old-spec features. It does not claim a live runtime audit or implementation/test pass. Scope is UI optimization, not business feature completion.

---

## 1. Baseline architecture and ownership

Stack observed: React 18 + TypeScript 4.9, Remix 1.x, Tailwind CSS 3.x, existing Radix primitives, react-icons/Feather, React Toastify, react-dnd dependencies, Storybook, Vitest/Playwright. Express/MongoDB are the live backend; fixture adapter supplies deterministic demo data. Keep both modes usable.

```text
src/app/root.tsx                     ThemeProvider, links, document, Toast, error boundaries
  routes/w.$workspaceKey.tsx         auth/workspace loader; AppShell; Outlet
    ui/regista/app-shell.tsx          global rail + header + overlays + main + ReggiePanel
    workspace child routes            My Work, Projects, People, Profile, Preferences, New project, Chat, Settings
    p.$projectKey.tsx                 project auth/data context + masthead/nav + SSE
      project child routes             Overview, List, Board, Issue Detail, Requirements,
                                      People, Planner / fixture run, Project settings
  sign-in.tsx                        public auth/invite view; no workspace shell
  action/* and resource routes        mutations/JSON; no visual shell of their own
src/app/components/                  existing generic atom/primitive modules and stories
src/app/ui/regista/                  domain-aware molecules and organisms
src/app/ui/regista/chat/              conversation-specific UI and state hook
src/app/lib/                         page context, session and filter helpers
src/adapters/                        typed fixture/live API implementations
shared/                              shared contracts and pure domain logic
server/                              Express API, MongoDB, orchestration; out of visual scope
```

### Actual audit findings / risks

| Finding in audited checkout | Required handling |
|---|---|
| Theme source is green/sage v1 in `app.css`; CSS compatibility aliases also contain old green values. | Update central semantic values and aliases in both themes; do not hard-code logo colours in individual pages. |
| Root links Inter 400–700 and JetBrains Mono 400–600; Tailwind font aliases still reference Inter. | Replace global sans family, revise visible mono use, update root error styles and Storybook font loading. |
| Root error boundary hard-codes old light colours and Inter; ErrorBoundary document lacks the full normal head/link flow. | Common accessible error composition; ensure CSS/fonts/viewport work in both CatchBoundary and ErrorBoundary, with safe theme default if provider unavailable. |
| `AppShell` bundles navigation, search, profile, overlays, and rail; `p.$projectKey.tsx` bundles project header and tab nav. | Extract small view components in the existing feature directory only as necessary; retain orchestration and outlet contracts. |
| Global New issue and project masthead New issue both exist; filters may have creation CTA too. | Retain all current entry points until scoped consolidation. In project views prefer one primary header affordance (same action/modal); preserve contextual entry points when useful. No duplicate modal instances opened together. |
| There is no universal footer. Rail has a bottom account/demo utility area; chat has its own composer. | Treat footer as a shared **optional** region, not a new sticky strip on every page; no made-up copyright, connectivity, build or status information. |
| Resource routes (search, notifications, create issue, conversations) drive UI elsewhere. | Keep their endpoints and formats; no screens or fake navigation links. |
| Explicit `404.tsx` is a stub (“NOT FOUNDDDD” in the snapshot). | Replace that visual stub with the existing error presentation; do not change route resolution/HTTP status behavior without separately authorized bug fix. |
| `LoginView` is retained legacy/storybook UI; active `login.tsx` redirects to sign-in. | Keep it, bring style into alignment; do not restore legacy login UX as a separate active route. |
| Storybook preview still advertises obsolete lava/lime themes and palette demo references old names. | Align stories with supported themes and token examples; preserve stories and module exports. |
| Conversations (live) and seeded plan runs (fixture) differ. Live plan cards do not implement all legacy requirement-level coverage/waiver/replan flows. | Keep both and never invent UI for unimplemented live functionality (ADR-0008). |
| Existing custom create/search/profile overlays and compact buttons need keyboard/focus checks; several routes are long. | Fix accessible presentation/interaction within the relevant phase using existing Radix where sensible. No route/action refactor justified by line count alone. |

---

## 2. Design system v2 — canonical visual rules

### 2.1 Identity and role assignments

The checked-in SVG is a four-part interlocking geometric mark. Representative opaque fills measured from its rendered logo: royal blue `#203FAD`, violet `#6D28DB`, turquoise `#0BAFB6`, coral `#F86C50`. They are brand reference values, not a requirement to paint every surface.

- **Royal blue** → product primary action, selected navigation, links.
- **Violet** → Reggie (entry point, Planner accent, chat actions, active cards). Non-AI actions remain blue.
- **Turquoise** → progress, informative highlight, graphical emphasis. Use darker text tint in light mode and accessible lighter tone in dark mode.
- **Coral** → attention, review/priority emphasis; not equivalent to error. Keep dedicated danger/caution/success tokens and labels.
- Near-black ink and cool neutral canvas/surfaces establish readability. One meaningful coloured accent per control; neutrals dominate. No full-screen gradients, uncontrolled decoration or thick borders around every row. Geometric, decisive, functional.

### 2.2 Exact semantic colour token contract (proposed)

Implement centrally in `src/app/styles/app.css` under `:root, .light` and `.dark`. Keep every existing --regista-* name and Tailwind mapping; do not replace the theme mechanics. Hex values are permitted only in token definitions, licensed assets and vetted data-supplied avatar colors, never page-local CSS. Existing theme switch uses `Theme` LIGHT/DARK and `Preference` SELECTED/SYSTEM; preserve that model. Use these defaults, then adjust centrally only if empirical contrast or visual testing fails, documenting the adjustment.

| Existing token suffix (prefix `--regista-`) | Light | Dark | Meaning |
|---|---|---|---|
| canvas | #F7F7FB | #111222 | Workspace/background |
| surface | #FFFFFF | #1B1D31 | Primary cards, menus, fields |
| surface-subtle | #EEEFF5 | #25273D | Secondary surface / table header |
| surface-hover | #E4E7F0 | #30334B | Neutral hover |
| rail-bg | #171726 | #171726 | Global rail |
| rail-fg | #F2F3F9 | #F2F3F9 | Rail foreground |
| rail-muted | #B5BCD2 | #B5BCD2 | Rail secondary |
| rail-active | #203FAD | #2D3A70 | Active rail (use rail-fg) |
| rail-border | #383A52 | #383A52 | Rail separators |
| text | #171726 | #F2F3F9 | Primary ink |
| text-muted | #626478 | #A9ADC4 | Secondary data |
| border | #DADCE9 | #383B52 | Decorative surface border |
| border-strong | #85899D | #747B95 | Inputs/control boundaries |
| primary | #203FAD | #8DA9FF | Brand/action/link |
| primary-hover | #193494 | #A3B9FF | Hover/pressed feedback |
| on-primary | #FFFFFF | #171726 | Text on primary |
| primary-tint | #E8EDFF | #293558 | Selected/small highlights (text primary) |
| focus | #203FAD | #91ABFF | Focus visible outline |
| status-todo | #56596D | #B0B4C8 | To Do |
| status-todo-bg | #EEEFF5 | #2A2D43 | To Do background |
| status-in-progress | #076C72 | #64DDE0 | In Progress / turquoise-derived |
| status-in-progress-bg | #DDF7F7 | #143A40 | In Progress background |
| status-in-review | #9A441F | #FFA98E | In Review / coral-derived |
| status-in-review-bg | #FFEDE6 | #462C29 | In Review background |
| status-done | #246B45 | #74D19B | Done |
| status-done-bg | #E5F3EB | #173524 | Done background |
| status-closed | #4B5368 | #A9B4CC | Closed |
| status-closed-bg | #ECEFF4 | #252C40 | Closed background |
| danger | #B42318 | #FF8379 | Errors, blockers, destructive |
| danger-bg | #FCECEB | #3A1D1B | Error surface |
| caution | #80510D | #F4C16F | Warning/capacity |
| caution-bg | #FCF2DB | #3C2B18 | Warning surface |
| success | #246B45 | #74D19B | Completion/confirmation |
| success-bg | #E5F3EB | #173524 | Positive surface |
| info | #203FAD | #8DA9FF | Info, provenance |
| info-bg | #E8EDFF | #293558 | Informational surface |

Add only these domain-specific role tokens, not a full separate palette:

| New token suffix | Light | Dark | Tailwind mapping |
|---|---|---|---|
| reggie | #6D28DB | #B79BFF | `reggie.DEFAULT` → bg/text-reggie |
| reggie-hover | #5A1DBB | #C9B5FF | `reggie.hover` |
| on-reggie | #FFFFFF | #171726 | `reggie.on` → text-reggie-on |
| reggie-tint | #F0E9FF | #32274D | `reggie.tint` |
| rail-focus | #91ABFF | #91ABFF | `rail.focus` |
| accent-teal | #0BAFB6 | #64DDE0 | `accent.teal` (graphics/fills only with dark ink) |
| accent-coral | #F86C50 | #FFA98E | `accent.coral` (graphics/fills only with dark ink) |
| on-accent | #171726 | #171726 | `accent.on` |
| on-danger | #FFFFFF | #171726 | `danger.on` (when danger used as solid fill) |

Use existing status key aliases (`status.progress`, `status.review`, etc.) and semantic class names (`bg-brand`, `text-brand-on`, `bg-rail`, `border-line`, etc.). Use raw logo swatches only as logo/graphics accents; never use white text on saturated turquoise/coral. `text-white` and `text-black` cannot be used as generic theme-adaptive foregrounds. Keep avatar initials legible on data-supplied backgrounds (compute a suitable black/white foreground in the avatar atom or use an accessible neutral fallback).

**Contrast audit (calculated representative pairs, not a whole-app accessibility certification):** blue/white 8.84:1, violet/white 7.05:1, turquoise/ink 6.59:1, coral/ink 6.11:1, light muted/canvas 5.44:1, dark muted/surface 7.47:1, light strong-border/white 3.46:1, dark strong-border/surface 3.95:1, dark blue/primary tint 5.30:1, dark violet/violet tint 5.97:1. The five table status pairs in each theme were selected for at least 4.5:1 text contrast. Verify all actual combinations after styling (including disabled/hover, overlays, controls and graphs). Normal text ≥4.5:1; large text ≥3:1; meaningful non-text controls/focus indicators ≥3:1 against adjacent colors. Rail focus must use rail-focus, not dark blue on dark rail. Status information must always have text or shape, not color alone.

**Compatibility:** preserve existing `--color-*` aliases (used by Radix primitives). In both theme blocks remap them to new semantic tokens; update old hard-coded brand hover/pressed, disabled, interaction/drop values to the corresponding neutral or brand role. Add central semantic scrim if helpful; do not leave sage shades hiding in legacy buttons. Ensure Tailwind opacity utilities are actually generated/compatible with CSS-var colours; use a dedicated tint/hover token instead of relying on invalid opacity combinations. Set native `color-scheme` for dark and light. Keep focus-visible and prefers-reduced-motion rules. Toastify continues to use semantic alert colours and inherited typography.

### 2.3 Type system

Use one self-hosted primary family **Space Grotesk** (400, 500, 600, 700), via a Fontsource package compatible with the current Remix/Webpack CSS-link build (e.g. `@fontsource/space-grotesk`, check installed published files before selecting exact version). Include package/lock change in this phase only; no CDN runtime dependency. Keep JetBrains Mono only for actual code/preformatted literals if needed; the entire user-facing UI including issue keys and numbers uses Space Grotesk. Use `tabular-nums` for indices, keys when numeric, metrics, points, dates, percentages and durations.

| Role | Font size / line-height | Weight | Implementation |
|---|---|---|---|
| Page / major hero title | 32 / 40px (28/36 on narrow screens) | 700 | `text-page font-bold` |
| Section header | 20 / 28px | 700 | `text-section font-bold` |
| Card/subsection title | 16 / 24px | 600 | named card type token or `text-base font-semibold` |
| Body | 14 / 21px | 400 (500 for emphasis) | `text-body` |
| Nav, label, CTA | 14 / 20px | 600 | consistent control typography |
| Dense table / row | 13 / 19px | 400–500 | `text-table` |
| Metadata/badge | 12 / 16px | 500–600 | `text-meta` |
| KPI value | 28–32 / 36–40px | 700 | `tabular-nums`, not metadata size |
| Code literal | 13 / 20px | 400–500 | `font-mono` only in actual code/Markdown literals |

Slightly tight heading tracking (-0.02em), normal body tracking, legible labels; avoid all-uppercase headings except meaningful compact data labels. Do not mechanically make all text bold. Keep full text available when truncating. Set `font-sans` Latin/system fallbacks and preserve compatibility font-family aliases (`primary-light`, `primary`, `primary-bold`, `primary-black`) pointing to same family; use actual font weights rather than an alias name to imply weight. Ensure native fields, Radix portals, toasts and Markdown prose inherit it. Audit all `font-mono`, `fontFamily`, `Inter`, 10/11px metadata, `font-primary-*` usages. Explicit code blocks may remain mono; normal issued IDs/keys/points/chips and dates may not. Storybook must load the same font files.

### 2.4 Space, shape, borders, iconography

| System | Rule |
|---|---|
| Spacing | Existing 4/8/12/16/20/24/32px scale; default surface padding 16–24px; dense rows 8–12px; mobile content padding 12–16px. |
| Radii | Keep Tailwind names, set none=0, sm=2, DEFAULT/md=4, lg=6, xl=8, full for avatars/dots/true pills only. |
| Borders | 1px semantic line for ordinary card/table divider; control boundaries line-strong; 2px focus ring; 2px distinctive accent/border only for primary CTAs/selected key surfaces where useful, not every card. |
| Elevation | No heavy shadows on ordinary cards, use border-first. Retain existing shadow-popover/dialog aliases with effect tuned to ink: light popover 0 6px 16px rgba(23,23,38,.14); dialog 0 16px 40px rgba(23,23,38,.22); dark with higher opacity neutral black scrim. Keep any legacy small shadow subtle or none. |
| Icons | Use existing react-icons/Fi family and semantically appropriate type/priority glyphs; navigation 16–18px, controls 16px, small badges 12–14px. Icon-only actions have aria-label/title. |
| Density | Dense issue table/board and chat remain functional; cards primarily layout and content. Do not force decorative grids, oversized headings, excess empty space, repeated sections or irrelevant illustrations. |
| Motion | 100–180ms restrained color/position transition; no decorative animation for ordinary controls. Keep existing real Reggie working animation/fallback; honor reduced motion. |

Reference: original font project https://github.com/floriankarsten/space-grotesk (SIL OFL, designed for readable text, tabular figures); WCAG minimum contrast https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html. Palette extracted from Regista itself, not copied from another app.


## 3. Shared application skeleton

### 3.1 One shell, two contextual layers

Desktop target (≥1024px, existing lg breakpoint):

```text
┌──────────────────┬───────────────────────────────────────────────────────────┐
│ Regista mark     │ Project switcher | Search (Ctrl/Cmd+K) | Reggie | New    │
│ Workspace name   │ issue | notifications | account menu                     │
├──────────────────┼───────────────────────────────────────────────────────────┤
│ Workspace nav    │ [Project masthead + tabs only in project routes]         │
│ My Work          ├──────────────────────────────────────────────┬────────────┤
│ Projects         │                                              │ Reggie     │
│ People           │                                              │            │
│ New project*     │ Page-specific content                        │ side panel │
│ Active projects  │                                              │ (optional) │
│ (scrollable)     │                                              │            │
│                  │ [Contextual footer if appropriate]            │ Composer   │
├──────────────────┘                                              │            │
│ Settings/Invite* │                                              │            │
│ Shortcuts        │                                              │            │
└──────────────────┴──────────────────────────────────────────────┴────────────┘
* existing capability/mode checks
```

- Outer authenticated layout remains in `routes/w.$workspaceKey.tsx` with one AppShell instance and one outlet. Do not add a navbar/sidebar in individual routes. Keep main as the primary accessible landmark and give it a stable skip-to-content target. Keep OS/browser back/forward working.
- **Rail:** 224px expanded/64px collapsed (baseline); dark ink in both themes; 32px original mark, workspace text; active royal-blue band; labels/icons, existing role gating, active projects list. Footer: Workspace settings and Invite teammates (admins), Keyboard shortcuts. Collapsed items keep accessible names and show tooltips. Distinguish selected state independently of color (weight + marker/aria-current). On mobile use one rendered active accessible drawer, focus trap/return, close on navigate/Escape. Avoid duplicate tab stops from hidden desktop rail. Scroll long project list independently; keep the footer reachable.
- **Global top navbar/header:** 56–64px height, semantic surface, bottom divider; project switcher (hidden on workspace settings), command search, Reggie (violet), new issue where valid, notifications, account menu (identity, role, View profile, Personal settings, Light/Dark/System, labelled demo-only role switch and reset, Sign out). Use same order/placement every authenticated screen. Icon buttons min 36px desktop and 44px hit area on touch; compact/reflow below lg, not clipping. Maintain accessible names. Use popover/menu focus and Escape handling, consistent overlay stacking; notifications/profile close when the other opens. Preserve current command search keyboard shortcut and search semantics.
- **Project masthead:** in `p.$projectKey.tsx` once; project key, name, role, objective if provided, archive/read-only banner, authorized create CTA. No second large project-name heading inside each project child. Keep objective readable, wrap long names. Project tabs in existing order; normal tabs blue active, Planner violet active, same dimensions/marker; horizontally scroll with visible affordance on small viewports. Keep current project tabs for nested issue/run deep links; where no matching tab, show localized breadcrumb/back link without lying about active route.
- **Page header (within content):** existing page title, short functional subtitle only when needed, primary/context CTA aligned right or wrapping below, breadcrumb only meaningful. Project masthead supplies project identity; child title is section/utility label if needed. Existing `AppShell` and project layout coordinate New issue; avoid both actions duplicating prominence. If moving a trigger, retain modal integration, project defaults and permission checks.
- **Footer:** shared *pattern* with existing meaningful content (pagination/results, dirty/save state or contextual actions). Put page-specific info inside scroll region, not a global fixed footer. Reuse a small `PageFooter` presentational component only where needed; no empty wrapper or decorative text. The rail footer is persistent. Auth footer may contain only real navigation/identity actions; no fake links.
- **Scrolling/layout:** outer shell fills available height; header and rail remain stable, main is min-w-0/min-h-0, one main vertical scroller where natural. Board/List own scoped horizontal overflow (not document body), use sticky column header if feasible. Chat uses nested flexible height with one conversation scroller and reachable composer. Reggie desktop panel 384px baseline, below 1280px use the existing dialog breakpoint; it cannot collapse main into unusable width. On mobile use existing Radix modal and close on link/navigation. Preserve global overlays' portal and z-index ordering, focus return, scroll lock. Avoid sticky elements obscuring content or buttons.
- **Max content width:** normal forms max 960px; projects/overview 1440px; detail wide two-column where appropriate; List/Board full width; full conversation reading column about 720–784px (preserve `max-w-[49rem]`/existing reading layout), panel stacked compact.
- **Shell exceptions:** sign-in, root/public errors and 404 use branded standalone wrapper, not workspace navigation. Redirect/resource actions don't render a screen. Board/List and chat omit global conventional footer to preserve usable height. Drawer/dialog is overlay, not alternate screen. Fixture and live share shell but fixture affordances are clearly labeled.

### 3.2 Shell extraction plan (only if reuse/wiring warrants it)

Do not replace AppShell or duplicate router ownership. Existing file is ~728 lines; preferred limited extractions below are **proposed files**, not present in the baseline:

| Candidate under `src/app/ui/regista/` | Scope / prop contract |
|---|---|
| `workspace-rail.tsx` | `WorkspaceRail` presentational: session/projects, active project, collapsed/mobile flags, onToggle/onNavigate; preserve RailNavLink. |
| `global-header.tsx` | `GlobalHeader`: project switcher, action slots/typed callbacks; no separate route loader or session. |
| `command-search.tsx` | `CommandSearch`: open/query/results/loading/error and close/select callbacks; preserve resource fetcher control and Ctrl+K at shell level. |
| `project-header.tsx` | `ProjectHeader`, `ProjectNav` render masthead, role, archive and authorized action. Parent project route keeps data, SSE, modal and Outlet. |
| `page-header.tsx` | `PageHeader`: title, optional description, actions, optional back link; ReactNode slots; not a router or query layer. |
| `page-footer.tsx` | `PageFooter`: optional left status/count, right actions; only render if meaningful children exist. |

Use local functions first when useful, extract only after repeated reuse or a clear boundary. Do not make seven new files just to follow the table. Keep imports via current aliases, callback types and native/Radix props. Commit shell as one contained phase. Test existing mobile drawer, project switching, menu, search, Reggie toggling and both create entry points before moving on.

---

## 4. Complete route inventory and ownership

All paths below are relative to `src/app/routes/`. `W = /w/:workspaceKey`; `P = /w/:workspaceKey/p/:projectKey`. A literal dollar sign in a filename is Remix's existing dynamic segment; preserve nested path conventions. `index.tsx` and planner/index are existing index routes. The test file `login.spec.ts` is explicitly excluded from Remix routing by `remix.config.js`.

| Exact route file | URL | Type and target ownership | Existing data/action boundary |
|---|---|---|---|
| `index.tsx` | `/` | Redirect only | getSession → sign-in or workspace projects |
| `login.tsx` | `/login` | Legacy redirect only | /sign-in |
| `sign-in.tsx` | `/sign-in` | UI-01 public auth | signIn / acceptInvite; fixture-only role picker |
| `404.tsx` | `/404` | Explicit current stub | Reuse public Error404 visual; no fake data |
| `action/logout.tsx` | `/action/logout` | Action-only utility | POST signOut/cookie; GET redirect |
| `action/reset-demo.tsx` | `/action/reset-demo` | Fixture utility | reset fixture; referer/fallback redirect |
| `action/set-theme.tsx` | `/action/set-theme` | Theme utility | POST theme/preference cookie; GET guard |
| `action/switch-role.tsx` | `/action/switch-role` | Fixture utility | userId sign-in and cookie/redirect |
| `w.$workspaceKey.tsx` | `W` | Shared nested layout | Require auth, projects including archived, notifications, fixture users; Outlet session/projects |
| `w.$workspaceKey/projects.tsx` | `W/projects` | UI-02 Projects | listProjects, createProject |
| `w.$workspaceKey/my-work.tsx` | `W/my-work` | UI-03 My Work | getMyWork(q), moveIssue |
| `w.$workspaceKey/my-work-changes.ts` | `W/my-work-changes` | UI-03 resource route | getMyRecentChanges; failures stay inside the panel |
| `w.$workspaceKey/people/index.tsx` | `W/people` | UI-16 People | listPeople(q, project, skill, page) |
| `w.$workspaceKey/people/$userId.tsx` | `W/people/:userId` | UI-17 Profile | getPerson; listPersonWork / listPersonActivity for the open tab |
| `w.$workspaceKey/people/$userId.preview.ts` | `W/people/:userId/preview` | UI-17 resource route | getPersonPreview; failures fall back to the plain name |
| `w.$workspaceKey/preferences.tsx` | `W/preferences` | UI-18 Personal settings | getMyProfile, updateMyProfile, updateMyPhoto |
| `photos/$photoId.ts` | `/photos/:photoId` | Photo resource route | getPhoto; 404 falls back to initials |
| `w.$workspaceKey/new-project.tsx` | `W/new-project` | UI-14a New project | Admin/Lead gate; conversation summaries, manual mode |
| `w.$workspaceKey/chat.$conversationId.tsx` | `W/chat/:conversationId` | UI-14b saved unlinked conversation | get private conversation; linked project redirect |
| `w.$workspaceKey/settings.tsx` | `W/settings` | UI-12 Workspace settings | getWorkspaceSettings; rename/invite/updateMember |
| `w.$workspaceKey/search.tsx` | `W/search?q=…` | JSON resource | searchWorkspace, used by shell search |
| `w.$workspaceKey/notifications.tsx` | `W/notifications` | Action resource | markNotificationRead |
| `w.$workspaceKey/conversations.ts` | `W/conversations?id=…` | JSON resource | GET conversation; POST typed ops, session/page context |
| `w.$workspaceKey/p.$projectKey.tsx` | `P` | Shared project layout | Redirect exact root to overview; getProject/listMembers/listIssues; SSE; Outlet |
| `w.$workspaceKey/p.$projectKey/overview.tsx` | `P/overview` | UI-04 Overview | getOverview, typed metrics |
| `w.$workspaceKey/p.$projectKey/list.tsx` | `P/list` | UI-05 Work List | listIssues, moveIssue/updateIssue |
| `w.$workspaceKey/p.$projectKey/board.tsx` | `P/board` | UI-06 Flow Board | listIssues, moveIssue, keyboard/status controls |
| `w.$workspaceKey/p.$projectKey/issues/$issueKey.tsx` | `P/issues/:issueKey` | UI-07 Issue detail | getIssue/listIssues; content/status/planning/dependencies/archive/restore/comments |
| `w.$workspaceKey/p.$projectKey/issues/new.tsx` | `P/issues/new` | Action-only creation resource | createIssue; CreateIssueModal owns visible UI |
| `w.$workspaceKey/p.$projectKey/requirements.tsx` | `P/requirements` | UI-08 Requirements | listDocuments, saveDocumentRevision |
| `w.$workspaceKey/p.$projectKey/people.tsx` | `P/people` | UI-09 People | listMembers, updateProjectMember, upsertCapacity |
| `w.$workspaceKey/p.$projectKey/planner/index.tsx` | `P/planner` | UI-10 Planner (live/fixture variants) | conversations in live; listPlanRuns/listDocuments/startPlanRun in fixture |
| `w.$workspaceKey/p.$projectKey/planner/$runId.tsx` | `P/planner/:runId` | UI-11 seeded/legacy plan run review | getPlanRun; answerFinding, saveRevision, recheck, publish, cancel |
| `w.$workspaceKey/p.$projectKey/settings.tsx` | `P/settings` | UI-13 Project settings | Existing outlet; update/archive/restore/delete |

**Not actual routes:** UI-14 Timeline and UI-15 Intake in the older spec are deferred; they are not present in this tree. No extra public registration page, account profile route, notification page, search page, separate sign-up or board settings route. Keep URLs already used in links, search, Reggie and tests. If a new route becomes necessary, obtain separate approval.

---

## 5. Screen functional contracts — implement only when authorized

For every screen, preserve real loader/action flow and role/archived constraints. Use the shared atom and layout rules from §§2–3; do not use ad hoc components that diverge from the rest. Each subsection names actual functionality and the target layout; it is *not* an instruction to add missing business features.

### UI-01 — Sign-in, invite acceptance, and fixture sign-in
**Route:** `sign-in.tsx`. Public; no workspace shell. Root and login redirects must remain intact.  
**Baseline:** loader checks session and redirects; inviteToken branch uses name/password + token and existing accept-invite endpoint; normal work email/password sign-in; fixture-only seeded-role selection. Existing `redirectTo` sanitization, cookies, pending and error state.
**Target:** centered two-panel desktop card, original mark + concise product identity on dark rail-style panel; form panel neutral white/dark surface. On mobile stack mark/header over form. Strong single form heading, visible field labels/error associations, correct keyboard/autocomplete attributes, accessible password input, submit loading, fixture role list visually distinct with real demo label. No signup/reset link unless existing real path.
**Keep:** `_intent=acceptInvite`, token, redirectTo, fixtureUserId, email, password, name, existing role choice, demo only. Do not log or echo credentials or invitation token.
**Acceptance:** AT-01 fixture Maya sign-in, live email/password and invite acceptance on test environment; invalid credentials show readable error and preserve applicable values; redirectTo still sanitized; no fixture users/default demo password presented in HTTP mode; both themes/mobile.

### UI-02 — Projects
**Route:** `w.$workspaceKey/projects.tsx`; workspace shell.  
**Baseline:** listProjects including archived, local search/archive toggle, role-aware create, cards link to project overview; action createProject serves ManualProjectForm.
**Target:** PageHeader “Projects” + authorized New project CTA; search and show archived filter row; responsive 1/2/3-column cards with project key/name, existing role/status, objective, real target date where present. Use clear clickable project title/card and role/status badge; no fake project metric or thumbnail. Long names wrap. Empty project list vs no match distinct with appropriate CTA/clear.
**Keep:** query and archived toggle, active/archived indicators, project navigation, role gate, create action, fields, errors and redirect. Do not move create mutation into a UI component.
**Acceptance:** list matches real loader data and search/archive filtering; card deep link opens exact project; viewer cannot create (server also denies); fixture manual creation and live manual creation show same project; AT-01/02/05/11.

### UI-03 — My Work
**Route:** `w.$workspaceKey/my-work.tsx`.  
**Baseline:** `getMyWork(q)` and `?group=` via URL state; clickable counters; Needs attention, then In progress & review, Ready to start, Blocked; People waiting on me; Recent changes; `MyWorkRow` inline permitted status via fetcher, error; links to detail.
**Target:** clear page title, truthful assigned-work counters, search/filter controls in shared style; grouped compact rows/tables with issue type, key/title/project, priority, points, status, due date, blocker and owner context as present. Rows wrap on mobile, never hide status/blocker. Use same StatusBadge/PriorityBadge/PointsChip as List/Board. Existing CounterCard/WorkSection/MyWorkRow remain route-local unless repeated reuse warrants extraction.
**Keep:** q, moveIssue payload projectKey/issueId/expectedVersion/toStatus; next statuses offered from the issue and role; counts from canonical data. No new personal productivity score.
**Acceptance:** status changes propagate through canonical views, blocked actions unavailable, version error visible; empty “All caught up” and filter no-match understandable; AT-03/04/10/11.

### UI-04 — Project Overview
**Route:** `w.$workspaceKey/p.$projectKey/overview.tsx`.  
**Baseline:** getOverview; role/archived project context; actual KPI metrics, delivery status, planning attention, priority/type distributions, recent activity, member workload, epic progress.
**Target:** existing four time-window KPI cards first, then paired delivery and planning panels, paired priority/type panels, recent activity, workload and epic progress. 12-column layout at desktop, stack mobile; preserve meaning/dimensions, sensible density. All counts, time ranges, labels and chart legends accessible. Reggie-related attention violet where useful; progress turquoise, priority/alert semantics. Reuse local KpiCard; a shared KPI atom only after common needs emerge with My Work. KPI cards stay neutral; status and attention tiles use their semantic tint (attention tiles only when the count is above zero); bars use the turquoise/coral accents; paired panels fill their row without empty space. Do not add an invented chart or measured statistic. Use textual summaries, legends and meaningful drilldown links, not colour alone.
**Keep:** loader metrics, status/priority/type counts, real time windows, actor/date activity, scope/RBAC, count vs leaf-points math and unestimated counts; no divide-by-zero. No individual performance scoring. Deep links retain filters (including plan/run provenance where used).
**Acceptance:** seeded counters and charts match canonical metrics, changes from List/Board reflect; no inflated parent/epic workload; role-based detail visibility; empty data no fabricated chart; AT-03/08/10/11/17.

### UI-05 — Work List
**Route:** `w.$workspaceKey/p.$projectKey/list.tsx`.  
**Baseline:** paged listIssues with URL filters; local hierarchy building, collapsed rows, grouping/sort, visible-column menu, inline status/priority/story points/assignee saves; opening issue detail; create modal callback.
**Target:** shared FilterBar; one coherent toolbar with Group, Sort + direction, Columns and authorized create affordance. Dense semantic table, sticky header/issue title if feasible, horizontal scroll within table only. Hierarchy disclosure indents and contextual ancestor style; use stable key/title link, compact badges/icons, defined row hover and focus; no giant rounded row cards. Scoped footer uses real page counts/navigation and existing controls. Grouped view clearly labels groups, no duplicated parent display. Inline editor inherits shared input classes; preserve native/select keyboard use and meaningful aria labels.
**Keep:** `parseIssueFilterParams` query keys (§7), URL reload/back/forward, page and pageSize, sorting, grouping, all present column toggles (assignee, priority, SP, status, due, blocked, resolution, updated etc.), local collapse state, `expectedVersion` and mutation fields; authorized status/planning edits only. Preserve current local preferences; do not invent persistence or bulk selection features. Do not reset filters when toggling themes/panel.
**Acceptance:** AT-02/03/05/06/11; hierarchy fold/unfold, grouping, sort, URL roundtrip, no match, page transitions, columns; valid edit reflected in detail/board, stale/failed edit visible, server scope. Long title and table width don't overflow whole page.

### UI-06 — Flow Board
**Route:** `w.$workspaceKey/p.$projectKey/board.tsx`.  
**Baseline:** filtered listIssues; five lanes in enum order TODO, IN_PROGRESS, IN_REVIEW, DONE, CLOSED; lane limits/load more, canonical executable leaf points, native drag status movement and keyboard/select alternative; blocked checks and error state; To Do create.
**Target:** shared FilterBar consistent with List; horizontally scrolling lane grid, widths ~280–320px with 12px gap, sticky readable column heading within lane if appropriate, real count and point total with label. Cards use original type/key/title + priority, parent, blocker, points, due and owner, not oversized banners. Keep title readable and link focusable. Use accent/lane header subtly; drag target and invalid reason explicit. Card layout responsive to Reggie side panel; board not body scroll.
**Keep:** default hide epics; current issue status/order/filter rules, moveIssue payload, lane load-more behavior, permissions, disabled transitions and error restore. No custom statuses, arbitrary reorder, points-to-hours conversion, dnd library upgrade or fabricated progress. If baseline same-lane ranking differs from old spec, flag outside visual scope rather than inventing ranking.
**Acceptance:** valid drag and select move, rejection of blocked/invalid state transition, archived/read-only cannot edit, accurate counts and load-more, creation in allowed lane, no hidden issues due to CSS; AT-02/04/05/08/11.

### UI-07 — Issue detail and create overlay
**Routes:** `w.$workspaceKey/p.$projectKey/issues/$issueKey.tsx` (dedicated deep-link page in baseline); `issues/new.tsx` (POST resource).  
**Baseline:** getIssue/listIssues, role-dependent description/acceptance criteria, child/parent context, dependencies, comments CRUD, activity, status and planning detail forms, source provenance, archive/restore. Actions `updateContent`, `updateStatus`, `updatePlanning`, `updateDependencies`, `archive`, `restore`, `addComment`, `editComment`, `deleteComment`. CreateIssueModal opens from global/project/context triggers.
**Target:** keep route and shell; compact key/type/title header and status with available navigation actions; two-column detail body at wide widths, one column mobile. Main content description/AC/children/dependencies/comments/activity; right detail cards status/planning/date/parent/labels/skills/provenance as present. Section headers consistent; controls aligned, error text near forms. Prefer retaining page deep link rather than introducing new drawer routing. Comment actions are keyboard-visible and preserve author eligibility. Destructive archive/restore use existing confirmation/constraints.
**Create modal:** same `CreateIssueModal` everywhere. Header + scrollable body + contextual CTA footer; fields project/type/title/description/priority/SP/owner/parent/start/due/AC/labels as currently supported, optional details collapse; use role/data-eligible member and parent options; preserve dirty-confirm, Escape, focus restoration, pending/duplicate submission and field error behavior. Existing modal is custom; adopt existing Radix Dialog composition if needed for focus (preserve draft guard/behavior). No GET create page. Keep POST idempotency, hidden payload, 201 success and form reset/close.
**Acceptance:** AT-02/03/06/07/11; edit and stale response, child/parent/dependency validation, archive conditions, comment permissions, generated issue provenance, same created issue once across views; modal retains values on error and closes correctly on success. Tests for project/global launch, mobile scroll/keyboard and read-only state.

### UI-08 — Requirements
**Route:** `w.$workspaceKey/p.$projectKey/requirements.tsx`.  
**Baseline:** documents list, selected doc or NEW, revision selection, current/historical views, Markdown edit/preview, structured goal/target/exclusions/constraints/openQuestions, change summary, version saving, requirement-reference area and planner CTA. `DOCS_EDIT` and archive checks.
**Target:** three regions on wide screen: document/revision list, main editor + preview toggle, context inspector; on medium inspector below/collapsible, small screens stack with explicit selector. Keep readable form labels, distinct immutable revision banner, clear save action with true pending/notice/error; Markdown prose and code consistent. Use real revision references, not placeholder coverage.
**Keep:** documentId, expectedVersion, title/markdown/goal/targetDate/exclusions/constraints/openQuestions/changeSummary, saveDocumentRevision, history selection and read-only historical mode. Preserve editing text on failed/stale save; no auto-saves or speculative validation added.
**Acceptance:** AT-09/11; empty/new, editable/current, historical read-only, save revision and reload, stale save does not lose input; read-only role and archive restrictions; planner link navigates correctly; no fake document versions.

### UI-09 — People & Capacity
**Route:** `w.$workspaceKey/p.$projectKey/people.tsx`.  
**Baseline:** roster and roles/skills/availability notes, role-gated capacity detail, editable member and capacity forms with separate intents. Capacity windows, usable points, time off; unknown/unestimated counts.
**Target:** roster with avatar/name/role/active as present, role permissions clearly reflected; stable list/card layout with aligned editable fields, capacity panel nested with explicit time window, committed/residual/unknown values as supplied. Use caution on over-capacity and unknown; no red/green-only cues, no invented scores. Responsive stacked forms; aid scanning rather than oversized profile cards.
**Keep:** `updateMember` (userId, role, skillTags, availabilityNotes), `updateCapacity` (userId, windowStart/windowEnd/usablePoints/timeOffSummary); `PROJECT_MANAGE_MEMBERS`, `CAPACITY_VIEW_DETAILED`, archived restrictions and server permissions. Never show capacity fields to unauthorized roles or hidden DOM where they shouldn't exist. No changes to team allocation algorithm.
**Acceptance:** AT-08/11/13/17; manager can update valid form, viewer sees only authorized data, invalid capacity range error, unknown/unestimated retained vs zero. Compare data projections in both modes.

### UI-10 — Planner (two implementations, same design system)
**Route:** `w.$workspaceKey/p.$projectKey/planner/index.tsx`.  
**LIVE baseline:** `api.conversations` capability selects ProjectPlanner; private list/detail, `?c=<id>` and `?new`, latest conversation default, wrong project/forbidden/unavailable handling, archive read-only; private no-store.
**LIVE target:** shared ProjectHeader / violet active Planner tab; existing conversation title, recent links on start state, and New conversation (when allowed), central reading column, real chat thread, working state, setup/questions/plan cards, composer anchored to view bottom. No redundant footer. Make conversation architecture visually distinct from generic project tables while reusing all typography/colors/inputs. Use same ReggieChat as non-project saved chat. Section 6 specifies the components.
**FIXTURE baseline:** FixturePlanner with seeded run list/status, requirements readiness/check action, planning dates/title/document revision and scenario creation (STANDARD, NEEDS_INPUT, STALE_FAILURE); route to run detail. No conversations service.
**FIXTURE target:** standard page heading, readiness/next-action cards, compact form, recent runs with PlanStatusBadge; fixture notice explicit. Do not add fake AI messages to demo or force fixture to use live layout.
**Keep:** capability dispatch, run starter POST, query flags, privacy/archived restrictions, existing loader checks, immutable version semantics. Do not change mode-selection logic or remove fixture routes.
**Acceptance:** AT-11/12/14/15/16 and conversation tests; correct mode, start/reopen/new conversation navigation, fixture run starts and resumes; archived read-only, restricted no leaking conversation titles/IDs; correct query parameters, no duplicate send or publish.

### UI-11 — Plan run review (fixture/legacy)
**Route:** `w.$workspaceKey/p.$projectKey/planner/$runId.tsx`.  
**Baseline:** getPlanRun with CatchBoundary; run status, actual step selection, sources/findings, answers, draft breakdown/edit revision, capacity/allocation/approval, recheck/cancel and publish restrictions. Existing actions `answerFinding`, `saveRevision`, `recheck`, `publish`, `cancel`.
**Target:** clear run header/status, compact stepper with meaningful current/complete/blocked states; consistent panel headings and editable forms; findings with severity and source; review hierarchy/table, allocation and reasons, confirmation panel. On mobile stepper wraps/scrolls and content stacks; keep publish controls visible after review, not permanently prominent in global header. Violet identifies planner; caution/danger distinct for warnings/blockers.
**Keep:** opaque run/revision IDs, answer/waiver rules as implemented, draftDirty safeguard, actual workflow/eligibility, validation, idempotency, warnings acknowledgment and publish payload, published links; do not replace live check or change domain rules. A pending/failed run is not “100% done”; no invented progress.
**Acceptance:** AT-12–18 as applicable; seeded review run “Draft work breakdown” remains accessible; answered vs blocking, saved revision, stale recheck, permission deny, canceled/failed, exact approval and no partial/duplicate canonical issues; keyboard and mobile.

### UI-12 — Workspace settings
**Route:** `w.$workspaceKey/settings.tsx`.  
**Baseline:** workspace settings loader, rename, invite, updateMember, pending invites, roster and audit history. Workspace Admin nav/access; CatchBoundary for unauthorized.
**Target:** PageHeader, clean sections Identity, Invite member, Pending invites if real data, Workspace members, Recent audit history; shared labels/forms/table, compact real role badge, clear save/notice/error per form. Use responsive groups, no fabricated settings tabs.
**Keep:** `_intent=rename/invite/updateMember`, email/name/role/userId fields, invite link behavior, existing allowed roles and member actions, error handling. Preserve audit records; never expose invite secrets beyond currently authorized context.
**Acceptance:** AT-01/10/11/17; admin changes/invites via test account, errors and role restrictions, no action for unauthorized route, audit order/real content and responsive forms.

### UI-13 — Project settings
**Route:** `w.$workspaceKey/p.$projectKey/settings.tsx`.  
**Baseline:** project outlet context, name/objective/description/timezone/date updates; key immutable as presented; archive/restore; separate permanent DeleteProject for `PROJECT_DELETE`.
**Target:** standard settings sections and same label/control pattern as Workspace settings. Identity fields read-only when unauthorized/archived as appropriate; separate archive/restore and **permanent Delete project** danger areas with unambiguous copy. Prefer secondary archive action vs danger delete; no ambiguous “remove”. Delete uses existing typed-key confirmation dialog; reuse accessible AlertDialog visuals.
**Keep:** actions update/archive/restore/delete, `confirmKey` validation, server RBAC and redirect, current read-only status, existing name edit behavior; do not apply outdated spec restrictions that contradict implementation. Preserve clear warning that project and associated issues/comments/requirements/plans/chats are removed for everyone; no action before explicit confirmation.
**Acceptance:** test in disposable fixture/test workspace only; AT-01/06/11/17 and delete-project unit/integration tests; wrong key disables/denies, cancel no mutation, correct authorized deletion cleans up via existing backend, archive remains reversible; viewer not exposed to destructive actions.

### UI-14a — New project with Reggie or manual form
**Route:** `w.$workspaceKey/new-project.tsx`.  
**Baseline:** Admin/Lead loader gate, recent private conversations (up to 8), when live and no manual flag renders StartChat; `?manual` renders ManualProjectForm; fixture always manual. Form posts to `W/projects`.
**Target:** centered focused “What are we building?” prompt + short useful instructions, existing Composer and recent conversation links; explicit “Create manually” route toggle. Use violet for Reggie send/start; blue for manual create; do not create fake feature cards. Manual layout with shared PageHeader/back link and form shell, two columns desktop single mobile, real field errors and keyboard focus. Preserve required field validation (name, key) and optional goal/description/date/time zone.
**Keep:** exact capability gate, manual query flag, recent list/destinations and redirect, form field names/limits/validation, pending/error and first invalid focus. No project created until manual action or confirmed project setup.
**Acceptance:** http start conversation, recent history navigates correctly, toggle manual; fixture manual path; denied role cannot make project; failed submission keeps data, no duplicate project, successful redirect to correct project; AT-01/02/11/14.

### UI-14b — Saved planning conversation before project exists
**Route:** `w.$workspaceKey/chat.$conversationId.tsx`.  
**Baseline:** private get conversation, redirects to project Planner if project linked; if no live conversations redirects to New project; CatchBoundary unavailable. ReggieChat renders thread and composer.
**Target:** use same conversation reading column, Composer and message cards as Planner; compact back button + actual title and no redundant masthead or footer. After confirmation/redirect the same discussion continues in project Planner. Keep header/global rail stable, composer reachable on narrow screens, title truncation safe.
**Acceptance:** open saved conversation/resume after reload, unavailable/private route shows generic error, confirm setup moves to correct linked project, same chat contents remain, back correctly navigates; no unauthorized data or invented title; AT-11/14/15/16.

### Public and nested errors, redirects and resource responses
- `root.tsx` ErrorBoundary/CatchBoundary, workspace/project/issue/run/chat/settings CatchBoundaries: use common existing ErrorBase/Error404/Error500/ErrorBanner primitives, semantic styling, original brand and helpful available navigation. Preserve Error/Catch boundary behavior, response semantics and existing recovery destination (don't invent routes). Verify error document has linked styles and no unsafe assumptions about theme/provider/loader availability; default to light if unavailable, no hardcoded old values.
- `404.tsx`: replace placeholder view, accessible error heading, back/return link known to work. Actual unmatched URLs use existing Remix error handling. Do not add duplicate catch-all/route restructuring.
- `index.tsx`, `login.tsx`, all four `action/*` and the four JSON/action resource modules: no visible design screens. Verify current GET/POST/redirect/JSON semantics and error responses with the UI that triggers them. No fake public route for search/notifications/issue create/conversations.


## 6. Reusable component contract and atomicity

The existing directory split is the atomic hierarchy. Do not migrate to new folders named atoms/molecules/organisms. Prefer composing existing generic primitives in feature views. This inventory enumerates **every runtime UI/primitive module in the baseline**, including helpers and retained legacy UI. It provides the minimum design behavior for the IDE agent. Individual page-local functions may be retained; don't export them without a genuine consumer.

### 6.1 Generic primitives — `src/app/components/`

Keep current `index.ts` barrels and `*.stories.tsx`; exports, props, native semantics, forwardRef and Radix primitives should remain compatible. Style in one source, not inline on every route.

| Exact path relative to `src/app/components/` | Existing exports / purpose | v2 implementation requirements |
|---|---|---|
| `button/button.tsx` | Button (forwardRef), Props, existing variants/sizes | Adapt existing variant API (don't replace with another button framework). Primary blue `brand`, secondary bordered neutral, subtle/ghost, destructive, and Reggie accent only when a supported variant or compatible opt-in prop is needed. Consistent label/spacing/height, busy/disabled/focus, actual native button type. Preserve legacy variants and stories. |
| `dialog/dialog.tsx` | Radix Root/Trigger/Portal/Overlay/Content/Title/Description/Close | Semantic scrim/surface, border, title style, responsive max height, padding, portal positioning. Preserve focus trap/restore/Escape/accessible labeling/default exports. Keep close/cancel/submit roles distinct. |
| `alert-dialog/alert-dialog.tsx` | Radix alert Root/Trigger/Portal/Overlay/Content/Title/Description/Cancel/Action | Same modal geometry, destructive emphasis only when actual destructive action, clear cancel/default focus, no auto submit. Must allow typed confirmation as existing DeleteProject. |
| `select/select.tsx` | Radix Select Root/Value/ItemText/ScrollUpButton/ScrollDownButton/Viewport/Separator/Trigger/TriggerIcon/Content/Item/ItemIndicator | Consistent trigger/input border and focus, selected indicator and text, max-height scroll, keyboard behavior, width and labels. Keep existing native selects on routes when appropriate; do not mass replace. |
| `description/description.tsx` | Description | Body/Markdown-like descriptive text, line-height/wrapping, inherited font and clear link styling; don't change sanitization/edit behavior. |
| `title/title.tsx` | Title | Match global title scale/weight while preserving input/edit/ref/key behavior and labels as implemented. |
| `textarea-autosize.tsx` | TextareaAutosize | Inherited typography, semantic input border, focus/invalid/disabled, retain resizing and handlers. Do not replace specialized Composer textarea with an incompatible implementation. |
| `tooltip/tooltip.tsx` | Tooltip (existing Radix/popover approach) | Neutral high-contrast small content, consistent shadow/radius/offset, keyboard/accessibility. Tooltips supplement rather than replace essential labels; do not swallow refs/events. |
| `scroll-area/scroll-area.tsx` | ScrollArea | Preserve orientation, children, Thumb and scroll viewport accessibility; theme scrollbar, avoid nested overflow traps, don't hide needed scrollbar. |
| `toast/toast.tsx` | Toast wrapping React Toastify | Keep one root container and current duration/close/pause/drag behavior; semantic colours, type, text contrast, accessible mutation feedback. Do not add duplicate containers on screens. |
| `user-avatar/user-avatar.tsx` | UserAvatar | Retain image/initial fallback and sizing; fixed circle, readable initials, accessible name. Coordinate MemberAvatar visually without changing its domain interface. |
| `priority-icon/priority-icon.tsx` | PriorityIcon | Keep distinct priority glyph semantics and accessible labels; use canonical severity/priority mapping, not color alone. Coordinate PriorityBadge. |
| `icons.tsx` | TaskIcon | Preserve export/type behavior, align icon sizes/ink with TypeIcon; don't swap icon library. |
| `kbd-placeholder/kbd-placeholder.tsx` | Kbd | Small outlined shortcut key; Space Grotesk, high contrast, accessible keyboard text. |
| `error-base.tsx` | ErrorBase | Shared semantic, responsive branded error layout using real copy/action, consistent 404/500 illustrations if approved/current. Ensure works without authenticated shell/provider. |
| `error-404/error-404.tsx` | Error404 | Use ErrorBase, meaningful title/message/return href; no dummy link. Preserve component API. |
| `error-500/error-500.tsx` | Error500 | Same shared error layout, recoverable message, return/retry only if supported; no private error details. |

Generic future helpers: introduce at most a small typed `Field`/form field class utility or `Button` variant where repeated style justifies it. If a new primitive is needed, follow the existing component directory/barrel/story pattern. Keep native `input/select/textarea` where they already serve form semantics; do not abstract a form into an atom that secretly sends a request. A generic primitive may not know `workspaceKey`, `projectKey`, RBAC, or conversation IDs.

### 6.2 Regista domain primitives and feature molecules — `src/app/ui/regista/`

| Exact file | Existing component(s) | Design contract / preservation |
|---|---|---|
| `primitives.tsx` | TypeIcon | Distinct icons for EPIC/STORY/TASK/BUG/FEATURE/SUBTASK, contract labels, optional visible label and sr-only fallback. Use existing mapping; no fake issue types. |
| `primitives.tsx` | StatusBadge | Pair semantic foreground/background, icon + canonical text; never infer status from title. Preserve className and issue status enum. |
| `primitives.tsx` | PriorityBadge | Same five tier labels, icons/weight; highest/ high attention accessible, no points coupling. Preserve compact/className API. |
| `primitives.tsx` | PointsChip | Bordered numeric chip, Space Grotesk + tabular-nums, em dash if null; no converting null to 0 or points to hours. |
| `primitives.tsx` | BlockedBadge | Explicit blocked label/icon and available reason, caution/danger semantics. |
| `primitives.tsx` | ProvenanceBadge | Show existing source/run data and label/links; don't remove after manual edit or invent origin. |
| `primitives.tsx` | PlanStatusBadge | Actual plan status from typed enum; icon/text and color, no manufactured progress; used for fixture run/status. |
| `primitives.tsx` | RolePill | Space Grotesk, consistent role labels, read-only indicator separate; don't change role values. |
| `primitives.tsx` | MemberAvatar | Typed initials/name/color/size; supplied avatar data and accessible foreground; keep dimensions cohesive with generic UserAvatar. |
| `primitives.tsx` | EmptyState | Distinguish no data vs no match vs unauthorized/unavailable via supplied copy/action, neutral purposeful composition; no fake illustration/CTA. |
| `primitives.tsx` | ErrorBanner | role=alert / semantic danger treatment, wrap long server messages; preserve actual message and existing retry if provided. |
| `app-shell.tsx` | AppShell, RailNavLink | §3, owns shell state, notifications/profile/search/global create/Reggie triggers; keep AppShellProps and workspace outlet. |
| `filter-bar.tsx` | FilterBar, FilterChip | Reuse same inputs/popovers and chip rhythm in List/Board, filter choices from contracts/members, active filters, removable chips, clear behavior, preserve URL query mapping. No second filter store. |
| `create-issue-modal.tsx` | CreateIssueModal | §5 UI-07; shared dialog, all form behaviors, field names, default project context and candidate data. |
| `manual-project-form.tsx` | ManualProjectForm | §5 UI-14a; reuse shared fields/mutation feedback; fetcher POST to projects, focus first invalid, required limits and cancel path. Currently imports class strings from chat/styles; move truly generic styles to existing shared layer only if necessary, keep compatibility re-export/consumers. |
| `delete-project.tsx` | DeleteProject | §5 UI-13; Radix AlertDialog, typed key guard and clear permanent consequence, pending/error; never auto-confirm. |
| `reggie-panel.tsx` | ReggiePanel, Suggestions, Layout, NewChat, OpenChat, PanelChat | Persistent page-aware read-only chat; desktop aside at ≥1280px, mobile modal; see §6.4. |

### 6.3 Live conversation UI — `src/app/ui/regista/chat/`

One reusable conversation system across New project, saved chat and Planner; shared composer/messages for side panel where supported. Do not fork a second chatbot UI or change model/provider logic.

| Exact file | Existing export(s) | v2 target and protected behavior |
|---|---|---|
| `styles.ts` | primaryButton, secondaryButton, field, card, plural, formatDate | Replace green/legacy styling via semantic tokens. Separate generic primary (blue) and Reggie primary (violet) class/variant if needed; generic manual form remains blue. Use shared spacing/type/borders; preserve date/plural behavior and dependent imports. |
| `start-chat.tsx` | StartChat, conversationUrl | Central prompt and actual recent conversation list, shared Composer, existing pending display/start action, route to W/chat or P/planner?c=. Keep navigation and error recovery. |
| `project-planner.tsx` | ProjectPlanner, ProjectPlannerData | Protected private state and permission/unavailable/archive notices, start vs existing chat, title/new conversation; preserve readOnly and conversation ID key. |
| `reggie-chat.tsx` | ReggieChat, useFollow | Reading column, user messages right with neutral/tinted surface, Reggie reply unboxed, common spacing, actual thread/log and anchored composer. Keep auto-follow only when user near bottom, show unread/new content without yanking scrolled reader; preserve current follow mechanism, acting/pending/running/readOnly controls, event revalidation and routing on confirm/publish. Only latest active typed card interactable. |
| `composer.tsx` | Composer | One design across surfaces: multiline auto-sized text box, attach/remove chips, true send/stop; Enter send, Shift+Enter newline (honor IME composition), keep request busy/disabled state. File picker/drop limited to text formats and existing CONVERSATION_LIMITS; preserve errors, original text/attachments on send failure, same clientMessageId retry, submit guard. No new media support or fake streaming. Accessible labels, error text and pending indicators; responsive without horizontal overflow. |
| `message.tsx` | ReplyText, ChatMessage; SafeLink/UserMessage/EventMessage internals | Preserve Markdown rendering and safe-link/image-text handling; user bubble, Reggie unboxed prose, attachment/date/context markers when real, system event cards, Try again on eligible failed/stopped reply. Distinguish pending/reply states with aria-busy/log, no raw provider data injection. Code literals may use mono. |
| `setup-cards.tsx` | QuestionsForm, ProjectSetup | Questions card: real RF questions/options, choice or own answer, required/pending/error; old card collapsed. Setup card: editable proposed project details and selected team, actual member roles/capacity/inclusion, confirmation action, created summary. Use accessible fields, rows and radio controls, keep DTOs and confirmation. No model-triggered creation. |
| `plan-card.tsx` | PlanCard | Review section grouped by hierarchy; title/type/priority/SP/assignee/rationale/warnings and available alternatives, expand/collapse, edit/remove/save/recheck, true published summary and links. Use shared badges/selects, distinguish unknown, caution and blocker. Keep edit draft, revisions, warning acknowledgment, stale checks, review checkbox, explicit Create N issues and busy/locked/published state; use existing backend payload and idempotence. Never silently approve, remove warnings, or imply legacy coverage is implemented. |
| `thinking.tsx` | ThinkingAnimation, Working, CompletedSteps | Brand-consistent violet working indicator; retain actual tool-call titles and elapsed time, step-specific done/failed/stopped icons, collapsible completed steps, static/reduced-motion fallback. No invented steps, fake percentages, fake elapsed timers for server work, or new autoplay decoration. |
| `thinking.json` | Lottie asset | Existing animation data; retain unchanged unless user separately requests asset edit. |
| `use-conversation.ts` | ChatError, runAction, loadConversation, newMessage, pendingMessage, useConversation | Behavior-only hook: preserve typed JSON resource requests, redirects, client UUIDs/pending messages, no duplicate sends, monotonic updates, EventSource, 2500ms polling fallback, listener/interval cleanup, server canonical state. Do not migrate to localStorage/mock conversation or modify transport merely to restyle. |

### 6.4 Global Reggie side panel (not Project Planner)

`src/app/ui/regista/reggie-panel.tsx` reads `useLocation` and `pageInfo(pathname)`. It can answer about the page; it **cannot write** projects/issues/plans. Preserve existing live capability and fixture-mode unavailability notice, if shown. Fixture does not gain simulated AI.

- Desktop aside is 384px at actual breakpoint **1280px** (lg rail and panel breakpoints differ). Below 1280 use existing Radix modal sheet; close when navigating and return focus to trigger; preserve Escape and heading.
- Header with violet icon, Reggie title, existing “New chat” and close controls; readable “Viewing [actual project/page]” plus filtered context if applicable. Suggestions relevant to current page; picking sends ordinary message.
- The panel has a private conversation per user/workspace session. Keep `sessionStorage` key `reggie:${userId}:${workspace}`; only ID stored, no new plaintext copies of conversation content. New chat clears/restarts intentionally, no accidental deletion. On desktop navigation the context label/suggestions change, history stays. Mobile navigation closes panel per implementation, not the saved conversation.
- Preserve request page path including relevant search/filter state, server `loadPageContext` and authorization. Don't send rendered DOM dumps, hidden fields, system prompts or raw database context. No adding mutation buttons to the read-only panel, even when successful answer mentions issue changes.
- On desktop and mobile use same Composer and ChatMessage styles, no third conversation UI. Panel's internal footer is just composer; main screen footer must not obscure it.
- Test panel on all supported page types, especially board/list filters, issue detail, people capacity authorization, requests after route change, reload in same tab, new chat, stop/retry, narrow screen close/focus, forbidden context and offline error.

### 6.5 Legacy view, stories and root

| Path | Action |
|---|---|
| `src/app/ui/login/login.view.tsx` | Retained storybook/legacy view; update styling to token/font scheme, do not mount as active sign-in route. |
| `src/app/ui/login/index.ts`, `login.view.stories.tsx` | Keep barrel/stories, fixtures only in stories. |
| `src/app/components/*/index.ts`, `*.stories.tsx` | Preserve existing exports/stories; reflect variants and focus/disabled/long labels with both light/dark. |
| `src/app/stories/color-palettes.tsx` | Replace old starter palette display with actual semantic v2 tokens and theme comparisons. No production route. |
| `src/app/stories/utils.tsx` | Preserve story utilities, adjust theme/font support only if needed. |
| `.storybook/preview.ts`, `.storybook/main.ts` | Ensure same CSS and Space Grotesk imports; only light/dark demonstrations (system is runtime preference); remove obsolete theme entries from config; preserve build setup. |
| `src/app/root.tsx` | §2.3 font link registrations, document classes, Toast + root Catch/Error documents. No extra shell/providers. |
| `src/app/entry.client.tsx`, `entry.server.tsx` | Hydration/rendering boundary; leave in place and unchanged unless actual verified font/SSR integration issue requires minimal approved fix. |

### 6.6 Repeated local compositions (not new mandatory file tree)

Maintain existing route-local functions (Overview KpiCard; My Work CounterCard/WorkSection/MyWorkRow; List hierarchy row rendering/buildHierarchyRows; Board lanes/cards; Issue Detail forms; Requirements editor/inspector; Plan run step sections; FixturePlanner). Where two or more routes require the same presentational structure, extract the smallest stable unit in `src/app/ui/regista/` without moving the owning route or duplicating domain computations. Example: one typed IssueSummary row/card component may expose content slots, but board's drag handler and list's inline mutation stay in their owner. Don't create a universal DataTable that breaks tree grouping or column state; native table semantics are appropriate. Don't move request payload construction from route/action into a generic atom.

---

## 7. Protected frontend support files and API/resource contracts

| Existing path | Preserve / change policy |
|---|---|
| `src/app/lib/regista-session.server.ts` | Authenticated WorkspaceApi request boundary, cookie/redirect/error handling; **no visual rewrite**. |
| `src/app/lib/filter-params.ts` | Canonical parser: repeated assignee/status/priority/type; q, parentId, blocked, overdue, planRunId, archived, epics, sort, sortDir, group, page, pageSize. Preserve semantics, defaults and URL encoding; do not introduce parallel filters. |
| `src/app/lib/page-info.ts` | Workspace and project page labels, suggestions and issue IDs; keep route URLs and labels consistent, do not add unknown page features. |
| `src/app/lib/page-context.server.ts` | Server-side authorized page context; preserve scope, filter rules, data minimization. |
| `src/app/store/theme.store.tsx`, `src/app/session-storage/theme-storage.server.ts`, `shared.ts`, `index.ts` | Theme enum, selected/system preference and cookie behavior; retain `/action/set-theme`. Ensure all three user choices usable via consistent existing theme control or a small supported selector if missing (no novelty themes). |
| `src/app/store/user.store.tsx`, `src/app/session-storage/user-storage.server.ts` | Existing user/session state; do not create new user store or change sign-in/logout behavior. |
| `src/app/hooks/useSortBy.tsx` | Existing URL sort helper; no duplication. |
| `src/adapters/index.ts`, `fixture/fixture-api.ts`, `fixture/seed.ts`, `http/http-api.ts` | Keep typed adapter mode and same data operations; don't edit fixtures to create pleasing screenshots. |
| `shared/contracts`, `shared/domain`, `src/domain`, `src/utils` | Existing canonical shared rules, legacy types/utilities; do not alter implementation for visual style. Continue using existing format/contract labels. |
| `server/` | Out of UI scope; no endpoint/mutation/database/LLM change. Existing security controls remain authoritative. |

Protected resource details:
- `W/search?q=…`: authenticated JSON result; project/issue results must still navigate to existing paths. Search loading/no-result/error state is visual. `W/notifications` POST `notificationId` marks read and existing navigation happens; count is actual unread notifications. No mock notification.
- `P/issues/new`: POST title, description, type, priority, storyPoints (nullable), assigneeId/parentId nullable, dates, acceptanceCriteria (newline parsing), labels (comma parsing), idempotencyKey; existing create action passes default empty dependencies/skills. No new fields without corresponding business request. Retain HTTP 201 and response error shape.
- `W/conversations` GET id; POST JSON typed `op`: start, send, stop, retry, confirm-project, save-plan, publish. Preserve origin/content-type checks, authorization, ConversationActionSchema and private no-store; no client-generated facts or fake message states. Keep protected API EventSource endpoints as implemented. Conversation read/admin permissions remain backend-enforced.
- `/action/set-theme` POST theme/preference; logout preserves cookie destruction; fixture reset/switch user are fixture-only UI. If baseline endpoint security needs hardening, report separately; don't alter API/auth within redesign.
- Parent `p.$projectKey.tsx` listens to ISSUE_CREATED, PLAN_PUBLISHED, PROJECT_DELETED, ISSUE_UPDATED, ISSUE_MOVED, ISSUE_ARCHIVED, ISSUE_RESTORED, COMMENT_ADDED, RESYNC_REQUIRED, ACCESS_REVOKED. Preserve revalidate/close and sign-in redirect across project navigation. No duplicate listeners if extracting header.
- All existing forms keep `name`, `_intent`, hidden values, action URLs, submit method, constraints/limits and actionData/fetcher state. Styling should not reset inputs by remounting forms; no request triggered on mount merely for appearance.

Domain invariants from AGENTS.md: never count epics/container parents as executable leaf effort; null story points not zero; priority distinct from relative story points; TODO→IN_PROGRESS→IN_REVIEW→DONE→CLOSED valid transitions require resolved dependencies and child state; no cross-project/cyclic links; publication exact approved revision only; no sensitive worker traits or individual performance scores. Keep typed enum values, labels and same canonical records across pages.

---

## 8. Common state, responsiveness and accessibility matrix

| State / situation | Required expected UI |
|---|---|
| Initial or request loading | Shell stable; show real pending/skeleton matching expected content only if useful. Mutation CTA pending label and duplicate-submit guard; no artificial progress. |
| Empty data / no filter matches | Separate useful messaging; real authorized next action or clear filter. No dummy content. |
| Error / retry | ErrorBanner or inline field message and applicable retry; preserve entered values, search filters, focus and context. |
| Invalid input | Visible associated label, aria-invalid/aria-describedby, readable message; focus first invalid when existing behavior; do not silently coerce. |
| 401/403/404 | Preserve auth/route boundary; clear, non-leaking text and known valid navigation. |
| 409 stale/version conflict | Show actual conflict, retain draft where applicable, existing recheck/reload strategy; no automatic overwrite. |
| Archive/readonly | Consistent status banner, ordinary navigation still readable; only existing allowed restore/delete exceptions; no misleading enabled edit control. |
| Permission restricted | Same semantic layout with appropriate controls omitted or truly disabled/explained; no confidential data delivered/rendered. |
| Offline / lost live event | Preserve current content; true connection error (not invented online indicator); existing retry/polling fallback; no unsafe duplicate mutations. |
| Success | Existing canonical revalidation, accessible confirmation, close/restore focus where applicable. No fake success. |
| Long values / dense data | Wrap or responsive scroll; ellipsis only with access to full text; preserve role/priority/status/critical controls and content. |
| Modal/popover/card | Clear heading, role/label, focus trap where modal, Escape, return focus, no inaccessible overlay ordering. |
| Reduced motion | Respect system preference; animated Reggie uses static fallback and same real labels. |

**Responsive checkpoints:** 1440×900, 1280×800 (panel edge), 1024×768 (rail edge), 768×1024, 390×844; additionally check 320px width if possible. Test at 200% browser zoom, long user/project/title names, large chat content, keyboard and pointer. At 390px no page-level horizontal overflow; only scoped table/board/tab horizontal scroll permitted. Rail drawer reachable; toolbar wraps; mobile links close panel; dialog scrolls with CTA accessible and keyboard safe area/composer not hidden.

**Keyboard:** Tab/Shift+Tab through controls without trap except proper modal; enter/space activate; native selects/arrows; Ctrl/Cmd+K search; Escape closes; visible 2px focus outline/2px offset; return focus from all modal/drawer/panel close paths. Preserve Board keyboard select equivalent to drag. Make hit areas ≥24×24 CSS px with sufficient spacing, preferably 44px touch. Associate form labels with IDs, buttons with accessible names, hide decorative icons, mark active links/navigation; use existing live log semantics for chat. Single main landmark, descriptive heading order, no unnecessary repeated h1 where project masthead already identifies page. Charts include counts/text labels. Don't rely on colour or hover alone.

**Theme:** Light, Dark and System through existing cookie/store. New assets, toasts, overlays, native form fields, error boundaries, Markdown, and storybook match theme. Test manual choice survives reload, system preference updates when selected, no old green accents or accidental white-on-light dark mode.


## 9. Agent execution sequence (one approved phase/screen per task)

Do **not** implement this entire document in one unreviewed run. Each phase has a deliberately small write set. Before working on a screen show exact files and any prerequisite/diff. Consult owner before changing scope, new dependency, interface, behavior or filesystem structure.

| Phase / approval checkpoint | Scope | Primary files (existing, unless explicitly marked candidate) | Exit condition |
|---|---|---|---|
| 0 — baseline & ADR | Record branch/commit/status and baseline; confirm v2 locked-rule replacement | AGENTS.md, docs/specs/03_UI_UX_SPECIFICATION.md, new ADR following template + indexes | Owner accepts rules, no business code changed |
| 1 — visual tokens & typography | Global palette, fonts, radii, aliases, focus, shared CSS; both themes | src/app/styles/app.css, tailwind.config.js, src/app/root.tsx, package.json/package-lock.json, .storybook/preview.ts (as needed), color-palettes story | App builds; all routes inherit consistent font, contrast and themes; no unstyled error/portal |
| 2 — shared primitives | Existing generic buttons, fields, dialogs, select, toasts, avatars and Regista primitives; shared variants not page overrides | src/app/components/** (only relevant modules/stories), src/app/ui/regista/primitives.tsx, chat/styles.ts | State/size/role stories and known consumers remain compatible |
| 3 — application shell | Rail, global nav/header, overlays, project masthead/tabs, optional contextual header/footer pattern | app-shell.tsx, w.$workspaceKey.tsx, p.$projectKey.tsx, relevant reggie-panel/create-issue visuals, candidate local files in §3.2 only if necessary | Shell screenshot approval at all breakpoints; working redirects/search/notifications/theme/roles/create entry points/Reggie; no changed routing |
| 4 — Sign-in & errors | UI-01 and public/nested error presentation | sign-in.tsx, root.tsx if needed, 404.tsx, ErrorBase/Error404/Error500, legacy story UI as needed | AT-01 and boundary states |
| 5 — Projects | UI-02 | projects.tsx + relevant shared primitives | Existing search/archive/create/deep links |
| 6 — My Work | UI-03 | my-work.tsx | Status/blocked/counters + AT-10 |
| 7 — Overview | UI-04 | overview.tsx | Real metric/leaf effort and responsive panels |
| 8 — List & filters | UI-05 | list.tsx, filter-bar.tsx | URL/search, grouping, inline editors and hierarchy |
| 9 — Board | UI-06 | board.tsx, shared FilterBar only if needed | DnD + keyboard/status alternatives, scoped scroll |
| 10 — Issue detail & creation | UI-07 | issues/$issueKey.tsx, create-issue-modal.tsx; issues/new.tsx only for already-authorized nonvisual issue fix | Forms and detail parity; modal validation, idempotence, no regressions |
| 11 — Requirements | UI-08 | requirements.tsx | Revisions, editable vs historical, no data loss |
| 12 — People | UI-09 | people.tsx | Role-sensitive roster/capacity |
| 13 — New project | UI-14a | new-project.tsx, manual-project-form.tsx, chat/start-chat.tsx and composer.tsx | Fixture manual + live entry, no accidental creation |
| 14 — Saved chat | UI-14b | chat.$conversationId.tsx and relevant chat UI files | Real conversations, typed cards, reply/pending/retry |
| 15 — Project Planner live | UI-10 live | planner/index.tsx, chat/project-planner.tsx, chat/reggie-chat.tsx, setup-cards.tsx, plan-card.tsx, thinking.tsx, message.tsx | Same saved conversation, exact approval, archived/private states |
| 16 — Fixture planner & legacy run | UI-10 fixture, UI-11 (separate screen approval) | planner/index.tsx (FixturePlanner), planner/$runId.tsx | Seeded runs review/publish/stale/failed flow |
| 17 — Page-aware Reggie panel | Cross-cutting feature, validate on every prior screen | reggie-panel.tsx, shared chat visuals; do not rewrite page-context server | Every page context and filter, read-only, panel persistence + mobile |
| 18 — Workspace settings | UI-12 | w.$workspaceKey/settings.tsx | Admin identity/invite/member/audit |
| 19 — Project settings | UI-13 | p.$projectKey/settings.tsx, delete-project.tsx | Restore/archive/delete safe and authorized |
| 20 — final regression & design debt cleanup | All previously approved screens | Scope existing visual bugs only; tests/docs | Entire §11 matrix and sign-off |

The owner may choose a different order after Phases 0–3, or approve an individual screen sooner. If a page-local duplicate control needs a shared atom improvement, make a small change to the existing atom and smoke-test already migrated consumers. Do not broaden the feature scope. Gate each step on evidence and owner review, not arbitrary completion claims.

### Agent handoff / work unit template

For each authorized phase use the following structure in the agent's response/PR:

```text
Phase / screen ID:
Current branch and base commit:
Existing component/route behavior:
Files to edit (exact paths):
What will stay unchanged (data, endpoints, permissions, route, public props):
UI changes (use v2 tokens/type/spacing):
Relevant acceptance tests:
State and responsive/theme cases:
Before screenshot (or unavailable + reason):
After screenshot (or unavailable + reason):
Checks executed and exit codes:
Unexpected baseline failures / remaining gaps:
Decision needing owner sign-off:
```

Never claim “production-ready” or “all tests passing” based on only reading code. Avoid global Prettier rewrites; small diff and protected-path review. If production build/test setup has an unrelated baseline error, document before/after, do not silently fix backend or weaken test coverage.

## 10. Specific foundation implementation checklist

This is the first coding work after owner sign-off. Use existing Tailwind config; do not add a global parallel stylesheet or hard-coded `style={{ color: ... }}` in features.

1. Run `git status --short`, `git branch --show-current`, `git rev-parse HEAD`, then inspect local diffs and preserve user work. Record test baseline (commands in §11; no unrelated fix).
2. Complete Phase 0 ADR/spec alignment. Keep all older functional requirements and ADR status history; update `docs/specs/00_README.md` and `docs/adrs/README.md` references as necessary.
3. In `package.json` and `package-lock.json`, add the vetted Space Grotesk package. Remove Inter only after every import/story/fallback is migrated. Retain JetBrains Mono where actual literal code requires it. Update root `links()` to load the local CSS at supported weights; no external font runtime. Update Storybook separately (root links do not load in stories).
4. In `tailwind.config.js`, keep all existing token keys/family aliases/plugins and content scan; change documented variable mappings and values, add the Reggie/rail-focus/accent/on-danger keys (§2.2) without collision. Change type scale and radius maps in place, not a second set of class names. Ensure any new class strings are statically discoverable by Tailwind.
5. In `src/app/styles/app.css`, replace all current semantic values in light/dark, preserve old aliases (including hover/pressed/background interaction/drop/state tokens), map to new role values. Apply logo colors only through semantic roles. Implement focus outline including rail override, reduced-motion, native color-scheme, tabular numerals, toast theme and text inheritance. Generate compiled CSS via existing `npm run build:css`; never edit app-compiled.css manually.
6. In `root.tsx`, remove v1 hard-coded error styles and old font family; ensure public/error documents load correct semantic styles/links and maintain provider-safe fallback. Verify metadata/favicons and SSR hydration unchanged. Keep ThemeProvider, Outlet, Scripts, ScrollRestoration, LiveReload and single Toast.
7. Inventory all typography and hard-coded styles, including feature modules/stories. Migrate normal `font-mono` issue/role/SP/key text to Space Grotesk + tabular-nums and actual code only mono. Audit literal `text-white` on danger/dark variant; use semantic on-color. Keep dynamic user avatar colors but ensure foreground contrast. Global token migration will restyle unmigrated pages; don't redesign their layout yet.
8. Validate existing atoms across all consumers, then only extract required presentational pieces. Prefer one Button API adapted to all existing usages; native controls can share a typed style helper; preserve Radix dialog/select exports. Existing chat/styles.ts includes a primaryButton used in manual creation; do not turn manual creation violet accidentally. Use separate AI variant opt-in. Make story previews consistent in light and dark. No new folders of duplicated primitives.
9. Shared shell changes in Phase 3: keep `AppShellProps`, both parent loaders and `Outlet` contexts (session/projects; project/role/members/projectIssues/openCreateIssue). Preserve existing fetchers, keyboard listeners and project SSE. Extract presentation only, preserve menu/rail state; don't duplicate toolbar. Reggie panel continues using existing media query (1280px) and storage. Validate all shell triggers in fixture and HTTP. Distinguish authorized creation CTA from disabled/read-only projects; if permissions bug existed, report separately rather than altering domain/API.
10. Demonstrate screenshots: fixture Projects + a project Overview/List/Board + sign-in + Reggie live or documented capability unavailable; light/dark, expanded/collapsed rail, panel open/closed, mobile drawer. Review before moving to page-level layout changes.

### Quick token/typography examples (implementation intent)

These are examples of applying existing classes, not new library code or permission to replace every component.

```tsx
// Existing semantic classes are preferred; keys/numbers use primary family.
<button
  type="submit"
  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded border border-line-strong bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-60"
>
  Save changes
</button>

// Live Reggie-specific primary action (new v2 semantic mapping).
<button
  type="button"
  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded bg-reggie px-4 py-2 text-body font-semibold text-reggie-on hover:bg-reggie-hover"
>
  Send message
</button>

// Key text: do not use a different typeface for UI IDs.
<span className="font-sans text-meta font-semibold tabular-nums text-muted">
  REG-14
</span>
```

Use Button variant when available rather than duplicating these strings. Examples omit behavior; real buttons must retain existing submit/handlers/disabled conditions, title/aria-label for icon-only, focus and error semantics. Content, IDs and labels come from actual props, not example constants.

---

## 11. Validation, QA, and regression acceptance

### 11.1 Actual repository scripts and environment

The audited package has `check` alias to type-check, `lint`, `test:unit`, `test:integration`, `test`, `build`, `dev`, `build-storybook`, `seed:mongo`. Use package scripts, not a command assumed from another branch.

```sh
npm ci
npm run check
npm run lint
npm run test:unit
npm run build
git diff --check
# with dev/test server already running at http://127.0.0.1:3000:
npm test
# if permitted test replica set and test environment available:
npm run test:integration
# after compiled CSS exists, for primitive/story changes:
npm run build-storybook
```

Use `npm install` only when adding an approved dependency and commit matching lock. Existing Playwright config uses `testDir: "./src/app"`, Chromium/Firefox/WebKit and baseURL 127.0.0.1:3000; webServer is commented out. Start `npm run dev` in a separate terminal and install the existing Playwright browsers if necessary. Do not change config to skip tests. `REGISTA_DATA_MODE=fixture` for deterministic fixture checks (use .env or shell syntax appropriate to Windows; don't commit secrets). HTTP mode uses existing MongoDB replica-set configuration, session secret, seed test data and optional Gemini key/model for actual Reggie. Use disposable database/workspace, never destructive test on production or user's real workspace. If credentials or backend are unavailable, report live functionality not tested; fixture tests are not evidence live AI works. Do not invent secret values or send them to browser/screenshots.

Existing test files:
- `src/app/routes/login.spec.ts`: AT-01 sign-in; AT-02/04/05 smoke checks across Projects, Overview, Board, List, fixture Planner run. Existing selectors rely on “Sign in to Studio workspace”, “Projects”, “Delivery status”, “Team workload”, named Board regions and “Draft work breakdown”; preserve semantic accessible names or update only equivalent test selectors with reviewed rationale, never weaken verification.
- `tests/unit/domain-and-fixture.test.ts`, `conversation.test.ts`, `delete-project.test.ts`, `gemini.test.ts`, `page-context.test.ts` (under tests/unit): keep canonical rules, conversation/authorization/deletion/prompt/context behavior green.
- `tests/integration/mongo-api.test.ts`, `tests/integration/conversations.test.ts`: run against **test** environment as supported; test core data mutations, conversation behavior and authorization.
- Existing component stories provide prop/variant coverage. Local visual screenshots and new scoped tests may be added in existing testing conventions when they demonstrate real behavior, not replace existing test evidence.

### 11.2 Per-phase and end-to-end scenarios

The official tests/acceptance IDs remain in `docs/specs/06_IMPLEMENTATION_PLAN.md`. This matrix expands verification for the redesign; names below are acceptance scenarios and are **not claims of currently automated coverage**.

| Scenario | Expected | Existing spec IDs |
|---|---|---|
| Authentication/redirect, workspace/project RBAC | correct authorized landing; sign-in/403 for invalid access; private data not leaked | AT-01, 17 |
| Cross-view create/edit | issue created once, same key status/points/owner in List, Board, Detail, My Work, Overview; stale rejection | AT-02, 03 |
| Workflow movement | valid drag and keyboard move, blocked/invalid/pending errors; canonical persistence | AT-04 |
| Filtering and grouping | URL sync, ancestor/group contexts, sort, pagination/column toggle as existing; no layout clipping | AT-05 |
| Hierarchy/dependencies/archive/restore | cycle/cross-project invalid, parent open-child restrictions, safe archive/restore | AT-06 |
| Comments and activity | actual comment CRUD permissions, history & provenance, no unsafe content | AT-07 |
| Metrics/capacity | no double-counting parent/epic, unknown points separate, role scope | AT-08, 17 |
| Requirement revisions | save current revision, read historical and preserve provenance; stale input remains | AT-09 |
| Search/notification/My Work | scoped results, actual unread counts/read/navigation, assignment reflected | AT-10 |
| Responsive, keyboard, themes | §8 checkpoints, visible focus, modal return, no document overflow, type/contrast verified | AT-11 |
| Fixture planner check/review | real seeded simulated scenario clearly labeled, findings/answers and draft only before explicit approval | AT-12 |
| Capacity validation and unavailable member | real constraint/warning and no improper assignment/publication | AT-13 |
| Revision approval/publication | review exact version, project setup explicit, publish only after user confirmation, issues/provenance correct | AT-14 |
| Stale/retry/duplicates | warning acknowledgments and revision enforcement, double-click safe, no partial writes | AT-15 |
| Failed/stopped/malformed live response | end/failed state truthful, manual board usable, retry safe, text/attachments preserved | AT-16 |
| Cross-user context and privacy | no unauthorized search/plan/page context/capacity, event access revoked closes, private chat | AT-17 |
| Concurrent allocation | no overbooking, existing test validates competing proposals | AT-18 |
| Timeline/intake | DEFERRED (no UI route; not required in this redesign) | AT-19 |

Additional live chat checks (run with test service/account):
1. New project with a real plain-text attachment. Reject binary/too-large/too-many files per contracts; remove an attachment and send, Enter vs Shift+Enter, exact message and ID. Stop after send, retry failed reply, reconnect/polling, reload history.
2. Answer latest questions card; earlier cards inert/collapsed. Confirm a project and team manually; navigate to linked Planner; no mutation before confirm.
3. Edit plan title/points/priority/assignee and remove as supported; save revision; stale/recheck, warnings and explicit confirmation; one publish only. Verify actual issues in List/Board and links. No accidental publication from Send or suggestion. Don't invent old Planner run features.
4. Desktop side panel asks about board filters, My Work, requirements, issue detail and People; result only authorized facts. Navigate updates “Viewing” and suggestions while saved history remains. Mobile route link closes panel and restores trigger focus; reload/new chat correct; no mutation actions. Conversation details remain private.
5. Archived project cannot make new plans/edit; fixture still reaches legacy simulation; manual workflow remains usable if Gemini unavailable.

### 11.3 Visual and interaction acceptance checklist (every screen)

- [ ] Exact authorized route matches baseline; no changed or dead nav link, no new route tree.
- [ ] Real layouts use shared shell except explicitly public/error cases; same rail, navbar, project masthead where applicable, footer only when meaningful.
- [ ] Typography is Space Grotesk at all UI sizes; Mono only for real code; tabular counts. Check actual computed font (not just CSS declarations), including portals/toast/Markdown/form placeholders and both boundaries.
- [ ] Both themes and System behave and persist. No out-of-spec hex in UI, old sage identity or stale alias, wrong foreground or hidden contrast. Check actual ratio for text, focus and control state.
- [ ] Layout at all breakpoints plus 200% zoom; no unintended horizontal page overflow, clipped controls, text collisions, sticky overlay or hidden composer. Scroll regions correct.
- [ ] Empty/loading/error/permission/archived/stale/success states are truthful and usable. No placeholder/filler UI or invented data.
- [ ] Keyboard access, labels, focus restoration, active navigation and reduced motion verified. Mouse and touch affordances functional.
- [ ] Same payloads, routes, IDs, version checks and authorization. No changed server/shared/adapters; if unexpected difference, revert only agent changes, report and request approval.
- [ ] Screenshots before/after (or precise reason unavailable), relevant test exit codes, changed file list and unresolved baseline defects documented. No claims of checks that were not run.
- [ ] Owner sign-off for current screen before next one.

### 11.4 Final definition of done

All 28 route modules accounted for; 15 actual pages visually reviewed, nested shell/resource/redirect/error behavior verified, both theme modes and fixture/live variants preserved. All shared component modules and stories use coherent identity, strong font and semantic tokens; component structure remains compatible and atomic. No data correctness, RBAC, chat privacy or publication regressions. All applicable unit, build, lint, type, E2E/integration checks documented, any unrun items explicitly flagged. Meaningful layout consistency, not superficial pixel-identical screens. Existing doc layers and ADR approvals updated consistently.

---

## 12. Baseline limitations and pending decisions

- Document prepared from the branch tree and existing source/spec/test files at the verified HEAD. Static audit only; no build, live browser workflow, MongoDB, Gemini or regression tests were executed for this document. The IDE agent establishes baseline and validates implementation in the actual dev environment.
- Brand palette uses approximate dominant SVG rendered swatches; v2 neutral/semantic shades, exact type weights, radii, optional footer and restrained elevation are recommended design decisions, not pre-existing repo rules. Representative contrast checks were calculated; complete app contrast/visual/interaction certification must be performed after implementation.
- Owner needs to approve/supersede locked v1 design rules and confirm any later material deviation (particularly new dependency/version, meaningful new component or layout exception). No change to files has been pushed or applied by this audit.
- Existing code vs old specs may differ: `404.tsx` stub, legacy story themes, live vs fixture planner, older planned optional workflow features. Preserve actual implemented behavior; report nonvisual gaps separately. Do not turn this design project into domain feature completion.
- Don't implement unbuilt routes or integrations. Existing authorization/security defects, if found, should be separately reported with reproducible evidence; do not silently alter security semantics as a styling change.

**Instruction to IDE agent after reading:** summarize confirmed baseline and proposed Phase 0/1 file set; wait for owner authorization for implementation; then perform the scoped work and present verification. The remainder of this document is the common reference for subsequent screen-specific turns.

