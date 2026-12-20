# Regista — UI/UX Specification
**Layer 3 · v0.1 · UI-first build contract**

## 1. Design direction and source interpretation

Implement the project management functionality shown in the reference screenshots, not the proprietary branding or exact visual interface. Use a distinct **refined geometric neobrutalism** identity derived from Regista's logo (see [ADR-0009](../adrs/0009-ui-v2-logo-led-design-system.md) and [08_UI_V2_IMPLEMENTATION_SPECIFICATION.md](08_UI_V2_IMPLEMENTATION_SPECIFICATION.md)): cool neutral workspace canvas, deep ink workspace rail, royal blue primary actions, violet AI/Planner surfaces, turquoise progress and coral attention accents, crisp geometric radii, border-first surfaces, and unified **Space Grotesk** typography. Preserve efficiency: dense issue table, keyboard shortcuts, useful filters, one-click creation and compact cards. Avoid cookie banners, upgrade/third-party promotional links, imitation logo and copied artwork; do not expose fake features. Use licensed or original icons/assets. Reuse permitted upstream implementation patterns and components after G0, not its copied branding.

| Screenshot evidence | Product translation |
|---|---|
| Summary upper: four counters; status distribution; recent activity | Project Overview: counters + chart with counts + actionable activity |
| Summary lower: priority distribution, issue types, team workload, epic progress | Overview analytics; distinguish total item counts from leaf effort; AI planning attention area |
| List: nested Epic and Story, assignee/reporter, priority/status/resolution, created/updated | Work List: tree, inline editors, searchable/grouped table, configurable columns incl. SP and dependencies |
| Board: status columns, card title, parent, key, priority and assignee | Flow Board: five default columns; SP, owner, blocker badge, drag/drop and keyboard move |
| Docs: project knowledge entry, Forms/Timeline tabs visible | Native Requirements view/versioned docs first; separate timeline/forms later rather than external upsell |

## 2. Shell and navigation

Desktop: left persistent workspace rail (224px expanded / 64px collapsed) on a dark background; main canvas fills available width. At top of main canvas place command/search field, project switcher, primary "New issue" button, notifications and profile. Below, a distinct project masthead with name, key, small scope/owner line, and project actions. Show overview, work list, board, requirements, people, and **Planner** as first-class views. Keep My Work, Projects, People, New project and project shortcuts in the workspace rail, with Workspace settings, Invite teammates (admins) and Keyboard shortcuts in its footer. View profile, Personal settings, Appearance and Sign out live in the account menu. No active placeholders for deferred screens.
- Main content max width 1440px on Overview; Board/List use entire width plus horizontal scroll. Content padding 24–32px large desktop, 16px tablet, 12px mobile.
- Selected tab uses a tinted rounded pill with text and icon, not reference-style branding. Default project landing Overview; persist last route only if authorized.
- Search opens command palette scoped to tenant; results grouped by project/work item. Escape closes; selected result navigates.
- Project switching updates all view data; dirty form gets confirm before navigation. Back/forward and deep links work.
- Role, permissions and archived project banners are functional. Hide unauthorized edit action, show read-only explanatory tooltip where useful; direct API remains checked.
- Global app shell persistent on all authenticated views including detail drawer.

### Route inventory (proposed; Remix mapping verified during G0)

| Screen ID | Route | Primary requirement | Gate |
|---|---|---|---|
| UI-01 | /sign-in | FR-001 | G1 fixture → G2 |
| UI-02 | /w/:workspaceKey/projects | FR-002–004,006 | G1 |
| UI-03 | /w/:workspaceKey/my-work | FR-005 | G1 |
| UI-04 | /w/:workspaceKey/p/:projectKey/overview | FR-030–032,036 | G1 |
| UI-05 | /w/:workspaceKey/p/:projectKey/list | FR-010–021 | G1 |
| UI-06 | /w/:workspaceKey/p/:projectKey/board | FR-010–017,021 | G1 |
| UI-07 | /w/:workspaceKey/p/:projectKey/issues/:issueKey | FR-010–020,047 | G1 |
| UI-08 | /w/:workspaceKey/p/:projectKey/requirements | FR-033–035 | G1 |
| UI-09 | /w/:workspaceKey/p/:projectKey/people | FR-004,031–032 | G1 |
| UI-10 | /w/:workspaceKey/p/:projectKey/planner | FR-040–048 | G1 simulated, G3 live |
| UI-11 | /w/:workspaceKey/p/:projectKey/planner/:runId | FR-040–049 | G1 simulated, G3 live |
| UI-12 | /w/:workspaceKey/settings | FR-002 | G1 |
| UI-13 | /w/:workspaceKey/p/:projectKey/settings | FR-003–004 | G1 |
| UI-16 | /w/:workspaceKey/people | FR-007 | G1/G2 |
| UI-17 | /w/:workspaceKey/people/:userId | FR-007 | G1/G2 |
| UI-18 | /w/:workspaceKey/preferences | FR-008 | G1/G2 |
| UI-14 | /w/:workspaceKey/new-project; /w/:workspaceKey/chat/:conversationId | FR-003, FR-040–048 | Live mode |
| UI-14 | /w/:workspaceKey/p/:projectKey/timeline | FR-037 | P1 |
| UI-15 | /w/:workspaceKey/p/:projectKey/intake | FR-038 | P1 |

## 3. Design tokens (v2.0 locked — ADR-0009, validated for WCAG 2.2 AA contrast)

Semantic tokens are mandatory; never use raw hex constants or upstream Jira tokens inside feature code. Novelty starter themes (`barbie`, `lava`, `lime`) are removed in favor of **Light (default)**, **Dark**, and **System**. Full implementation rules live in [08_UI_V2_IMPLEMENTATION_SPECIFICATION.md](08_UI_V2_IMPLEMENTATION_SPECIFICATION.md) §2.

### Color tokens

| Token | Light (default) | Dark | Usage |
|---|---|---|---|
| `--regista-canvas` | `#F7F7FB` | `#111222` | Main workspace background |
| `--regista-surface` | `#FFFFFF` | `#1B1D31` | Cards, panels, tables, inputs |
| `--regista-surface-subtle` | `#EEEFF5` | `#25273D` | Table headers, secondary containers, pills |
| `--regista-surface-hover` | `#E4E7F0` | `#30334B` | Neutral hover surfaces |
| `--regista-rail-bg` / `--regista-rail-fg` | `#171726` / `#F2F3F9` | `#171726` / `#F2F3F9` | Persistent workspace rail & foreground |
| `--regista-rail-muted` / `--regista-rail-active` | `#B5BCD2` / `#203FAD` | `#B5BCD2` / `#2D3A70` | Inactive rail items & active rail band |
| `--regista-rail-border` / `--regista-rail-focus` | `#383A52` / `#91ABFF` | `#383A52` / `#91ABFF` | Rail dividers & high-contrast rail focus outline |
| `--regista-text` / `--regista-text-muted` | `#171726` / `#626478` | `#F2F3F9` / `#A9ADC4` | Primary ink & secondary metadata |
| `--regista-border` / `--regista-border-strong` | `#DADCE9` / `#85899D` | `#383B52` / `#747B95` | Surface hairlines & input/control borders |
| `--regista-primary` / `--regista-on-primary` | `#203FAD` / `#FFFFFF` | `#8DA9FF` / `#171726` | Primary royal-blue CTAs, active tabs, links |
| `--regista-primary-hover` / `--regista-primary-tint` | `#193494` / `#E8EDFF` | `#A3B9FF` / `#293558` | Primary hover & selected pill tint |
| `--regista-reggie` / `--regista-on-reggie` | `#6D28DB` / `#FFFFFF` | `#B79BFF` / `#171726` | Violet AI/Reggie & Planner accents |
| `--regista-reggie-hover` / `--regista-reggie-tint` | `#5A1DBB` / `#F0E9FF` | `#C9B5FF` / `#32274D` | Reggie hover & subtle tint |
| `--regista-focus` | `#203FAD` | `#91ABFF` | 2px focus-visible outline with 2px offset |
| `--regista-status-todo` / `-bg` | `#56596D` / `#EEEFF5` | `#B0B4C8` / `#2A2D43` | To Do status (neutral) |
| `--regista-status-in-progress` / `-bg` | `#076C72` / `#DDF7F7` | `#64DDE0` / `#143A40` | In Progress status (turquoise-derived) |
| `--regista-status-in-review` / `-bg` | `#9A441F` / `#FFEDE6` | `#FFA98E` / `#462C29` | In Review status (coral-derived) |
| `--regista-status-done` / `-bg` | `#246B45` / `#E5F3EB` | `#74D19B` / `#173524` | Done status (green) |
| `--regista-status-closed` / `-bg` | `#4B5368` / `#ECEFF4` | `#A9B4CC` / `#252C40` | Closed status (slate) |
| `--regista-danger` / `-bg` / `--regista-on-danger` | `#B42318` / `#FCECEB` / `#FFFFFF` | `#FF8379` / `#3A1D1B` / `#171726` | Errors, blockers, destructive confirmation |
| `--regista-caution` / `-bg` | `#80510D` / `#FCF2DB` | `#F4C16F` / `#3C2B18` | Warnings, capacity caution, unestimated alerts |
| `--regista-success` / `-bg` | `#246B45` / `#E5F3EB` | `#74D19B` / `#173524` | Confirmations, valid coverage |
| `--regista-info` / `-bg` | `#203FAD` / `#E8EDFF` | `#8DA9FF` / `#293558` | Informational notices, provenance |
| `--regista-accent-teal` / `-coral` / `--regista-on-accent` | `#0BAFB6` / `#F86C50` / `#171726` | `#64DDE0` / `#FFA98E` / `#171726` | Graphical accents (always paired with dark ink `#171726`) |

### Typography, spacing, radii & elevation

| Category | Locked v2.0 specification |
|---|---|
| Primary UI font | `Space Grotesk` (self-hosted via `@fontsource/space-grotesk`, weights 400/500/600/700, fallback `system-ui, -apple-system, sans-serif`) used across all UI copy, issue keys (`REG-14`), story-point chips (`5 pts`), badges, and numbers |
| Monospace font | `JetBrains Mono` (self-hosted via `@fontsource/jetbrains-mono`, fallback `ui-monospace, monospace`) reserved strictly for genuine code and Markdown literals |
| Numerals | `font-variant-numeric: tabular-nums` on all counters, KPIs, issue keys, story points, dates, percentages, and table metrics |
| Type scale | Page title `32/40px` (`28/36px` mobile) bold (`-0.02em`); Section header `20/28px` bold; Card title `16/24px` semibold; Body `14/21px` regular/medium; Nav/CTA `14/20px` semibold; Dense table `13/19px`; Metadata/badges `12/16px` medium/semibold (never for primary KPI values) |
| Spacing scale | `4, 8, 12, 16, 20, 24, 32px` |
| Border radii | Refined geometric neobrutalism: `none=0px`, `sm=2px`, `DEFAULT/md=4px`, `lg=6px`, `xl=8px`, `full=9999px` (avatars/dots/true pills only) |
| Elevation | Border-first (`1px` semantic `--regista-border` / `--regista-border-strong`; `2px` focus ring & key emphasis); ink-tuned shadows reserved strictly for popovers and dialogs |

States: neutral, active, hover, focus-visible, pressed, disabled, invalid, loading. Status label/icon always includes text; Priority badges use tier words + distinct icon/weight. Issue types use distinct generic symbols + accessible text. SP is a compact outlined numeral ("5 pts"), em dash (`—`) if unestimated. Keep severity color semantically separate from priority/status.

## 4. Screen functional layouts and interaction rules

### UI-01/02/03 — entry and My Work
Sign-in card with form, error, retry and account recovery path when supported; fixture-only user selector explicitly labeled. Projects page has searchable cards/table (name/key/objective, member count, active/archived), create project modal, empty onboarding state. My Work, the default page after sign-in, has clickable summary counts, a Needs attention section (overdue, then due today), and In progress & review / Ready to start / Blocked groups, with each issue listed once. People waiting on me and Recent changes sit beside it. Compact rows show project, key, title, priority, points, due, status, blocker. Clicking opens issue detail; status inline change respects permissions and state machine.

### UI-04 — Overview
Layout sketch (not pixel copy):
```
[Project title / objective]                 [Open planner] [New issue]
[Completed 7d] [Updated 7d] [Created 7d] [Due next 7d]
[Delivery status: compact segmented bar + legend] [Planning attention]
[Priority + type distribution]                    [Recent activity]
[Team workload: count / points / unknown]         [Epic progress]
```
Responsive 12-column grid: counters 3 cols each, paired panels 7/5 or 6/6; mobile stack. Top attention panel is a real action surface: latest published/draft plan, pending blocking clarifications, unassigned and blocked counts; CTA appropriate to user role. No AI placeholder if no run: "Check project requirements" for authorized lead, read-only explanatory status otherwise. Metric counters use explicit time window. Status, priority and type legends show count + percent, activity displays scroll within panel only when needed. Workload header provides count or points toggle and planning-window selector for authorized leads; nonauthorized sees count aggregate. Epic progress bar shows numerator/denominator and separate canceled count; drilldowns align with FR-030. Provide no-data states without false chart scales.

### UI-05 — Work List
Bar: search, people filter (Mine/Unassigned/specific member), Filter popover, Group, sort, columns chooser, New issue. Search debounced 250ms or submit; cancel stale requests. Active filter chips above table with Clear all.
Default columns: checkbox (bulk selection only if bulk action implemented; omit otherwise), type + key + title/tree, assignee, priority, story points, status, due date, blocked. Available optional: reporter, resolution, parent, created, updated, labels. Sticky header and work title/key column; remaining columns horizontally scroll. Use row hierarchy indentation up to 2 levels and disclosure arrows. When filtered, show contextual ancestor in muted style; count only matching rows. Grouped mode displays flat groups and parent label rather than duplicate tree. Use server pagination with deterministic stable sort; page controls include total matched; fixture uses same paging. Inline status/priority/SP/assignee editors save immediately on selection; show pending/failed/conflict and retain focus. Title opens detail. No inaccessible hover-only actions. Footer New issue creates selected valid context; no imaginary row on create failure. Column preferences persisted per user.

### UI-06 — Flow Board
Five column default (To Do, In Progress, In Review, Done, Closed); header count of matching cards and workload points for actionable leaves in that column. Cards:
```
[Type icon + key]                  [priority label/icon]
Title wraps to 2–3 lines (full title accessible)
[Parent epic link] [Blocked if applicable]
[5 pts or —] [due date if set]              [Owner initials/avatar]
```
Column widths ~280–320px with 12px gap; scroll horizontally; height tracks canvas, no giant empty wasted panel. To Do add button is enabled; other columns explain beta creation starts in To Do. Move via drag/drop and menu/keyboard status action; actionable zone outline during drag. If invalid drop, show reason and restore position; if same column, reorder using stable rank; do not reorder across active grouping without clear affordance. Hide Epics by default; explicit filter for Epics. Long card list paginates/lazy loads with count and "Load more" rather than secretly dropping tasks. Use the same filters as List; invalid status option disabled with reason. No extra statuses unless workflow config feature is implemented.

### UI-07 — Work detail + create
Desktop right-side panel ~640–840px with overlay or dedicated page for deep link; mobile full-screen. Header: key, type, title, status, copy link, close. Main: description, acceptance criteria checklist (display/edit list, not independently meaningful completion in P0), children, dependencies with satisfaction state, comments, activity, requirement provenance. Right detail panel or stacked fields: priority, points, assignee, reporter, parent, labels/required skills, start/due, resolution. Provenance visible on generated issues, link to published plan/source version. Manual edits do not erase it; show updated by employee/lead in history.
Create dialog: project (preselected route), type, title, description, priority, points nullable, assignee nullable, parent, dates, AC and labels; optional fields collapsed initially. Inline errors + field focus, submit disabled only for request/ineligible input; save success focuses created issue and restores context. Cancel dirty form confirms; don't double submit. Delete is Archive with clear confirmation and constraints; restore from archived detail allowed when eligible.

### UI-08 — Requirements
Left document navigation list: project brief, requirements and versions. Main editor: title, Markdown, live accessible preview, save revision, last saved; no reliance on an external docs product. Right context inspector (collapsible): goal, optional dates, constraints/exclusions, open questions, mapped issues and "Check requirements" CTA. Display immutable revision + change summary; stale edit preserves draft; no saved revision until server acknowledges. Read-only roles get text/preview/history but no edit or planning control. Requirements can be incomplete in draft; planner shows blocking gaps.

### UI-09 — People & Capacity
Roster columns: name/avatar, project role, active state, explicit skills; Lead/Admin additionally sees planning-window capacity, committed points, proposed/remaining, unknown count and time-off. Add/remove/manage role, editable skill tags, capacity window form with range and target points. Input guidance: relative estimate capacity is team-specific; no conversion to hours or productivity scoring. Highlight remaining <0 / unknown; block invalid invite assignments. For cross-project workload show permitted aggregate only. Viewers get limited roster; members get public work context, no confidential capacity details.

### UI-10/11 — Planner (the differentiator)
Project header includes persistent Planner entry (not generic chatbot). Planner home: current requirements revision, roster readiness, previous runs, start check, current pending draft. Multi-step content:
1. **Brief & scope** — sources and versions, goals/exclusions, target planning window; check action.
2. **Requirement review** — findings grouped by blocker/warning/info; source linked, answer form, explicit assumption or permitted waiver with reason; progress/poll/cancel.
3. **Plan review** — editable draft table/tree with proposed task title/type, priority, points, AC, parent, dependency, requirement refs, skills, rationale; coverage meter with excluded/waived denominator displayed; unresolved findings linked.
4. **Allocation** — split view: proposed task owner and alternative eligible owners with rationale; workload per member baseline + proposed points + residual, unestimated/unknown/unassigned issues. Show per issue explanation and editable manual override only when allowed; no employee rating.
5. **Approval** — immutable plan version, change summary (N issues, N unassigned, N risks, prerequisites), validation status. Review unassigned risks + warnings and explicit confirmation. Publish action disabled if blocking; exact approved revision + idempotency; success links to List/Board filtered by run. Stale snapshot shows Recheck with diff; no auto-commit.
Run status panel: queued/checking/needs input/planning/review/validating/publishing/published/failed/canceled; actual status and last update, not fabricated percent. After refresh resume by run ID. Retry/cancel available in eligible states; failure leaves existing workspace intact. Fixture mode uses deterministic simulated async result with "Demo data" disclosure.

### UI-10/14 — Planning with Reggie (live mode)
Live mode uses a conversation instead of the steps above ([ADR-0008](../adrs/0008-conversational-planning.md)). The steps remain for the fixture demo.

- **Start:** New project opens on a message box, recent conversations and **Create manually**. After the project is created, the same conversation continues in its Planner tab.
- **Messages:** the user's messages are bubbles on the right. Reggie's text has no bubble and sits in a reading column of about 720px, so replies can stream in place later.
- **Working state:** an animation, the current step and elapsed time appear where the reply will be. Every step is a real tool call with its own title. Afterwards, steps fold into "Completed 3 steps · 8s". With reduced motion, or if the animation can't load, a still icon is shown with the same titles.
- **Cards:** questions, project setup and work plan. Only the latest card of each kind can be used; older ones shrink to one line. The plan card holds editing, warnings and **Create N issues**.
- **Message box:** stays at the bottom. Enter sends and Shift+Enter adds a line. Text files attach by picker or drop. Send becomes Stop while Reggie works.
- **Failure:** unsent text stays in the box. A failed or stopped reply offers **Try again**.

### Reggie side panel (live mode)
The **Reggie** button in the header opens a panel that knows the current page. Anyone in the workspace can use it.

- **Page label:** "Viewing REG Board" shows what Reggie can see, and says when filters apply. It changes as the user moves around, and the conversation stays.
- **Suggestions:** each page offers its own example questions, again after moving to a new page. They are sent as ordinary messages.
- **History:** each message shows the page it came from. The conversation survives a reload in the same tab. **New chat** starts over.
- **Read only:** Reggie answers and links to issues. It cannot change anything.
- **Small screens:** the panel is a dialog, and following a link closes it.

### UI-16/17/18 — People, profiles and personal settings
People lists visible members with title, skills and shared projects; search, project, skill and page stay in the URL. A profile has Overview, Work, Projects and Activity tabs (`?tab=`), with Edit profile for its owner and Copy work email for others. Personal settings holds the profile form and appearance. Across project People, issue detail, board cards, Overview and My Work, a name links to the profile and its avatar opens a preview by hover, focus or touch. Back returns to the same scroll position and focus. Details: [09_PERSONAL_WORKSPACE_UI.md](09_PERSONAL_WORKSPACE_UI.md).

### UI-12/13 — Settings
Workspace identity, membership and invite; project name/objective/key read-only after creation, timezone, workflow defaults and estimate scale (beta allow creation/default; scale edits later after data validation), archive and permissions. Separate destructive confirmation. Audit history read-only. Disabled options with specific limitations only when necessary.

## 5. Shared components and frontend boundaries
Use permitted upstream design-system primitives, not a second UI library. Inventory and adapt: AppShell, WorkspaceRail, ProjectHeader, ProjectNav, CommandSearch, FilterBar, DataTable, BoardColumn, IssueCard, IssueDetailDrawer, CreateIssueDialog, InlineEdit, StatusBadge, PriorityBadge, PointsChip, TypeIcon, Avatar, ActivityFeed, WorkloadBar, DistributionChart, EmptyState, ErrorState, Toast, ConfirmDialog, RequirementEditor, PlanStepper, PlanDiff, FindingList, AllocationTable, PlanApproval. Keep component props typed against shared DTO; avoid direct DB/LLM imports. Route loaders (or client data API) retrieve only view projections. Fixtures and real service implement same port (Layer 5). Use route params/URL filters for navigable state, local React state for overlays/inputs, shared cache for canonical entities. No separate dummy datasets by page.

## 6. State matrix and accessibility

| State | UI response |
|---|---|
| Loading | Preserve shell; skeleton matched to list/cards; avoid jumping content |
| Empty project | "Create first issue" / "Add requirements", role-aware |
| No filter results | Explain no matches; clear filters without changing scope |
| Request error | Inline retry; preserve user input; toast for mutation failure |
| 401/403/404 | Sign-in or restricted/not found view; no leakage |
| 409 stale write | Show conflict, reload latest and reapply user intent; never silently overwrite |
| Offline | Show disconnected notice, disable unsafe writes; retry after reconnect |
| Successful mutation | Update affected views; small accessible confirmation; no blocking modal |
| Permission restricted | Read-only controls; no active unavailable actions |

Test 1440×900, 1280×800, 1024×768, 768×1024, 390×844. Mobile: rail drawer, project nav horizontally scrolls, full-width detail, dense table horizontal scroll with sticky issue key, board horizontal lane navigation; no horizontal body overflow. Tab/Shift+Tab, Enter/Space, arrow keys in menus, Esc to close, proper focus restoration. Dropdowns have labels and screen-reader announcements; charts have text summaries/table alternative; status not communicated by color alone. Reduced motion respected.

## 7. G1 design signoff
- All UI-01 through UI-13 implemented (including fixture-only Planner), each link works and no fake interactive affordances.
- Design system original and consistent; no proprietary logo/art assets; source reuse authorized.
- 3 fixture projects with diverse issues, at least one empty and one read-only; plan examples successful, needs input, failed, stale and no eligible employee.
- Same issue update visible in List, Board, Detail, My Work and Overview in one session; reload fixture state where configured; reset demo data intentionally.
- Drag/drop plus keyboard alternatives, filters, hierarchy, deep link, creation, comments and permissions tested.
- Visual review across target breakpoints; keyboard/focus, contrast and text truncation checked; no console errors; signoff before G2 migration.
