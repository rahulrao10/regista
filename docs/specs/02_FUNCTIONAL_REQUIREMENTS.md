# Regista — Functional Requirements Document (FRD)
**Layer 2 · v0.1 draft · 19 December 2026**

Normative wording: MUST = release requirement; SHOULD = proposed improvement. All P0 requirements are expected by G2 unless marked G1 (fixture proof) or G3 (orchestrator). P1 waits until G4. Product priorities P0/P1 are distinct from issue priority.

## A. Identity, workspace and access

| ID | Requirement | Observable acceptance |
|---|---|---|
| FR-001 | Authenticate, sign out, handle expired session and restore intended valid route. | Anonymous access redirects to sign-in; expiry clears private state; valid sign-in restores authorized route. |
| FR-002 | Admin creates/renames workspace; invites users by email, changes workspace role and revokes members. | Duplicate active invites do not duplicate membership; revoked users lose access immediately. |
| FR-003 | Lead/admin creates project with name, unique workspace-scoped key, objective, description and optional target date; archives without destroying issue history, or permanently deletes it. | Duplicate key yields field error; archived project is read-only and excluded from default active switcher. Deleting requires typing the project key and removes all project data in one transaction. |
| FR-004 | Manage project membership and scoped roles; workspace admin can administer all projects. | Member in project A cannot read project B through a direct URL or API; Viewer mutations forbidden. |
| FR-005 | My Work lists authenticated user's assigned nonterminal issues across authorized active projects, sorted by deadline then priority. It is the default page after sign-in, and shows overdue and due-today work first, who is waiting on the user, and recent changes to their issues. | Assigning/unassigning or completing an issue changes results automatically; filters work; blocked work visibly marked; losing project access removes its issues, dependents and changes. |
| FR-006 | Global search matches project-scoped authorized issue keys/titles and project names, with project switching and recent accessible projects. | Search never leaks unauthorized records; result opens correct project or issue. |
| FR-007 | Workspace People directory and member profiles. Admins see all active members; everyone else sees themselves and people in an active project they can open. Skills, projects, work and activity come only from projects the viewer can open. | Hidden projects never affect results, counts or filter options; unknown and hidden people give the same "not available" answer; losing access takes effect on the next request; capacity, availability notes and time off are never included. |
| FR-008 | Members edit their own display name, job title, bio, "Working with me" and timezone, upload or remove their photo, and choose their appearance. | The person always comes from the session; any other field or identity is rejected; a stale version gives a conflict and keeps the typed text; a save updates the header, directory, previews and profile. |

### Access matrix (server-enforced)
Workspace Admin is full authority inside their workspace, not other tenants. Lead, Member and Viewer are project roles; nonmembers have no project access. Admin assigns lead role; lead may manage Members/Viewers but not grant Admin or revoke the last lead. Proposed MVP members can create/edit ordinary work content, move allowed statuses and comment, but not reassign or change priority/points/dependencies without Lead action.

| Action | Admin | Lead | Member | Viewer |
|---|---|---|---|---|
| Workspace settings/membership | Yes | No | No | No |
| Create project / archive project / delete project | Yes | Yes (workspace may restrict create) | No | No |
| Project members & settings | Yes | Yes | No | No |
| Project/read docs/issues | Yes | Yes | Yes | Yes |
| Create issue, edit title/description/AC/status | Yes | Yes | Yes | No |
| Assign, change priority/points/dependencies, archive/restore issue | Yes | Yes | No | No |
| Comment | Yes | Yes | Yes | No |
| Edit requirement docs, run, approve/publish plan | Yes | Yes | No | No |
| Read published plan provenance | Yes | Yes | Yes | Yes |
| View unapproved proposal and sensitive capacity details | Yes | Yes | No | No |
| Find and view people (FR-007) | All members | People in shared projects | People in shared projects | People in shared projects |
| Edit own profile and appearance (FR-008) | Own only | Own only | Own only | Own only |

Self-service capacity/skills proposal can be added later; beta Lead/Admin maintains explicit roster entries and can discuss corrections. No individual worker scoring UI. For G1 use a named role fixture switch clearly marked development-only; for G2 remove production demo impersonation. All create/update/delete/restore actions are authorized server-side and audited as appropriate.

## B. Canonical work item rules

### Fields and validation

| Field | Domain / rules | Default |
|---|---|---|
| id / key | Immutable internal id; key PROJECT-N from atomic per-project sequence, never reused | Generated |
| title | Required, trimmed nonempty, 1–160 chars | — |
| description | Plain text or sanitized Markdown, 0–20,000 chars | Empty |
| type | Epic, Story, Task, Bug, Feature, Subtask | Task |
| status | TODO, IN_PROGRESS, IN_REVIEW, DONE, CLOSED | TODO |
| priority | HIGHEST, HIGH, MEDIUM, LOW, LOWEST; urgency/impact | MEDIUM |
| storyPoints | Nullable; allowed team-scale values (default 1,2,3,5,8,13,21); relative complexity, not hours | null |
| assignee | Nullable single active eligible project member; manual assignment may require confirmation of unavailable capacity, never invalid membership | null |
| reporter | Authenticated creator; system-created issues retain approving human as reporter and originating plan as provenance | Current actor |
| parent | Optional same-project parent; hierarchy rules below | null |
| dependsOn | Unique set of same-project actionable issue IDs, no self/cycles | [] |
| acceptanceCriteria | Ordered list of nonempty statements; required for AI-created executable work and marked missing on manual work | [] |
| labels / requiredSkills | Normalized strings; 0–20 each; length 1–50 | [] |
| startDate / dueDate | Nullable date-only YYYY-MM-DD in project timezone; due >= start; not inferred from points | null |
| resolution | null, COMPLETED, CANCELLED, DUPLICATE; null for nonterminal, COMPLETED on Done by default | null |
| rank | Server-maintained within status; stable ID tie breaker | Append |
| version / timestamps | Server-generated version, createdAt, updatedAt, completedAt, closedAt, archivedAt | — |
| provenance | MANUAL or ORCHESTRATOR + runId, approved revisionId, requirement version refs, draft item id | MANUAL |

Epic is optional parent of Story/Task/Bug/Feature; those may parent Subtask. Subtasks cannot have children. No cross-project hierarchy or dependency, archived parent/child dangling link or hierarchy cycle. Top-level leaf issues are permitted. Epics are containers, omitted from default board and execution capacity totals; Epic progress derives from active descendant leaves (deepest actionable work). When an issue has subtasks, capacity counts estimated subtasks only, and parent points may show as a non-additive planning estimate; unestimated leaves are reported, not treated as zero. Board can optionally include Epics using type filter. All actionable issues remain visible but nested parent and child effort must never be double counted. If a parent has open subtasks, completion is blocked. Epic status is manually managed but cannot be Done/Closed with open descendants.

Status transitions by default:
- TODO → IN_PROGRESS; IN_PROGRESS → TODO or IN_REVIEW; IN_REVIEW → IN_PROGRESS or DONE; DONE → IN_PROGRESS (reopen) or CLOSED; CLOSED → TODO (Lead/Admin + reason).
- Lead/Admin may cancel from any nonterminal status to CLOSED with CANCELLED or DUPLICATE resolution and reason, subject to children/dependency checks; duplicate may link original. Cancelled/duplicate dependencies are not satisfied; resolve dependency separately.
- A work item is blocked when any dependency is unresolved/not successfully completed. Moving into In Progress, In Review or Done is denied while blocked; authorized user must fix links or dependency first. Closing Done preserves resolution. Reopening clears resolution and completion timestamp. On reopening a dependency, downstream unfinished work is flagged blocked; completed history is retained and lead receives a warning.
- Status columns do not define extra workflow values in beta; custom workflow is P1. Moving a card only invokes the same transition service as inline edits.
- Archive is soft-delete. Prevent archiving with active children/dependents until reparented/unlinked, or require explicit audited cascade in a future release; no silent cascade.

## C. Work management requirements

| ID | Requirement | Observable acceptance |
|---|---|---|
| FR-010 | Create issue from global create form, board column and List; validate fields; assign stable key. | New issue appears once in all relevant views without refresh, with exact entered priority/points; invalid title fails. |
| FR-011 | Open detail by deep link; read/edit fields; show comments, history and linked work. | Save updates all views; stale edit returns conflict and preserves unsaved form input. |
| FR-012 | Status workflow and drag/drop/reorder using canonical transition/rank rules. | Valid drop persists after reload; rejected drop rolls back position and explains error; keyboard status edit equivalent. |
| FR-013 | List supports hierarchical indentation, expand/collapse, sorting, filters, group by status/assignee/priority/type, pagination, column visibility; inline status/priority/assignee/points. | Filters combine via AND across dimensions, OR within dimension; child matches surface ancestor context; group flat mode indicates tree unavailable. |
| FR-014 | Board displays default five columns, counts and filtered cards; add work to column only when valid creation transition/status; default hide Epics. | Same issue never duplicated; filtered counts reflect visible items; searching preserves current filters; create default TODO unless allowed initial status validated (P0 only TODO creation). |
| FR-015 | Set priority, story points and dates independently; unestimated state distinguish from 0. | Changing priority does not recalculate SP; invalid scale or reversed dates return editable error; points update workload. |
| FR-016 | Set/change assignee and unassign; view role, skills and relevant workload when permitted. | Nonmember or inactive assignee rejected; allowed overrides audit reason; unassigned included in workload. |
| FR-017 | Parent-child tree + blockers/dependents list; prevent invalid links/cycles and invalid status under dependencies. | Linking A→B→A fails; blocked issue cannot start; completed dependency makes issue eligible. |
| FR-018 | Add comments; author can edit/delete own comment; Lead/Admin moderates with audit. | Empty comments rejected; safe rendering; reload retains author + timestamp; edited label shown. |
| FR-019 | Record history of creation, status, title, priority, points, assignment, links, archive and plan application. | Timeline shows actor, field before/after, server time and reason where required; immutable event records. |
| FR-020 | Archive/restore permitted issues; confirm; handle references. | Default views exclude archived; direct link says archived; restore retains key; permission and referential checks enforced. |
| FR-021 | Persist search/filter/group/sort in URL; column prefs and recent project selection per user. | Reload or share authorized link restores view; clearing resets scope; query never grants permission. |

## D. Overview, capacity and docs

| ID | Requirement | Observable acceptance |
|---|---|---|
| FR-030 | Project overview: four metric cards, status, activity, priority/type, team workload, epic progress. | Counts match filters and formulas below; clicking chart or metric opens List with explicit filter or Activity view. |
| FR-031 | Maintain team roster: active membership, role, skill tags, declared time-off/availability, point capacity by explicit planning window. | Invalid/inactive employees not selectable; capacity missing shows Unknown, not unlimited. |
| FR-032 | Workload view exposes count, estimated points and unestimated items separately, per assignee incl. Unassigned; lead sees remaining capacity for chosen window. | Parent/child and Epic points not double counted; overloaded and unknown highlighted; Member/Viewer only sees permitted aggregate workload. |
| FR-033 | Create/edit/read Markdown requirement docs and version history (plain text source; optional file ingestion deferred). | Save creates immutable revision with author/time; published plan points to original revision even after edit. |
| FR-034 | Define project brief, acceptance goals, scope/exclusions, constraints, target date and open questions. | Missing fields visibly flagged; save draft allowed; planner may start check with incomplete draft, cannot publish blocking ambiguity. |
| FR-035 | Display issues connected to a requirement and evidence of source coverage. | Clicking requirement navigates to matching issues; manual work can be linked; superseded refs still resolve. G3 for plan-generated refs. |
| FR-036 | Project activity and in-app assignment notification (P0); notification actions mark read, navigate to issue. | Only committed changes notify; duplicate delivery deduped; permission checked on navigation. |
| FR-037 | Timeline (P1) shows date ranges, milestones and dependency links. | No invented dates for unscheduled items; filter applies consistently; date edits validated. |
| FR-038 | Intake forms (P1) produce draft work requests from configurable fields, authorized lead triage. | Submission retains source and is not automatically accepted as planned work. |

**Overview definitions (default active project, current view filters):**
- All work item charts use all nonarchived items in scope, including Epics; type/status chart legend states denominator. Execution-only metrics use actionable descendant leaves; include subtasks; omit Epics and non-leaf parent estimate.
- Created last 7 days = unique in-scope records with creation timestamp within rolling 7×24h; updated last 7 days = unique issues with non-create user-visible edit in that window; completed last 7 days = currently Done/Closed with COMPLETED resolution and completion timestamp within window; due soon = unfinished with due date between today and today+7 calendar days inclusive in project timezone. Overdue separate; null date excluded.
- Status uses current status counts; priority and types show absolute count and percent; zero denominator = No work yet. Recent activity sorted newest first, with deterministic event-id tie break; actor name and changed fields/in-scope issue link.
- Workload is open executable leaf count, estimated points sum, unestimated count by owner. Capacity window allocation counts scheduled overlapping window + unscheduled committed open estimated work conservatively; same convention in UI and planner. Multi-project commitments within workspace count if capacity scope is workspace; only aggregate load disclosed across projects. Unknown capacity or any existing unestimated load = unknown residual, not automatic allocation.
- Epic progress = successful terminal descendant leaf count / active nonarchived descendants (canceled/duplicate excluded from denominator and surfaced separately). Show mixed status segments and count; no leaf = No work planned. No double count. Drilldowns use same filters and definitions.

## E. Orchestrator requirements (G3)
| ID | Requirement | Observable acceptance |
|---|---|---|
| FR-040 | Lead starts asynchronous check with specific document revisions, project context, roster + capacity snapshot and policy. | Returns run ID, durable progress, cancel action; no issue mutation while analyzing. |
| FR-041 | Detect missing, vague, contradictory or untestable acceptance goals; produce evidence-backed clarifications and risks. | Each finding has source reference, severity, question; blocking findings prevent approval until resolved/waived where permitted. |
| FR-042 | Produce structured draft hierarchy, issue specs, priority, proposed story points, dependencies, required skills, requirement refs and assumptions. | Draft schema valid, no invented project/member IDs, no dependency cycles; estimates rationale + nullable uncertain values. |
| FR-043 | Check coverage, duplication, feasibility, capacities, eligible employees, date conflicts and allowed field values before showing/publishing proposal. | Invalid draft is not publishable; unmatched or unknown-capacity issues can remain unassigned with reason, not forced assigned. |
| FR-044 | Recommend task assignment based on explicit skills and remaining capacity within selected window; show rationale and alternatives. | Assigned issue fits hard constraints and capacity; no eligible member yields Unassigned; no individual performance ranking or sensitive inputs. |
| FR-045 | Lead reviews exact version, edits individual fields/assignments or requests regeneration; preserve version history. | Editing creates new revision, revalidates; approval of stale version fails. |
| FR-046 | Authorized lead explicitly approves/publishes validated latest revision, using idempotent atomic plan application. | New work items, dependencies, audit events and mapping created exactly once; repeat request returns existing publication result. |
| FR-047 | Display resulting issue provenance and linked published run; manual edits remain possible. | Override updates canonical record, logs actor/reason; prior approved proposal stays immutable. |
| FR-048 | Surface failure, cancellation, retry and stale snapshot conflict; keep manual workspace operational. | Failed model or worker causes no live issue change; retry creates new attempt or returns existing operation; stale membership/doc/issue version requires fresh validation. |
| FR-049 | Generate revision proposal after requirement or availability change (P1 auto-trigger); human reviews diff of adds/updates/unchanged/retired proposals. | Existing in-progress/edited issues are flagged and never silently overwritten; only approved changes applied. |

## F. Cross-cutting nonfunctional requirements

- Permission checks on every query and mutation; deny by default, no tenant leakage through metrics, search, SSE or notifications.
- Fixture and real API implement identical observable response shape. All screens have loading, empty, error, forbidden, stale/conflict and success behavior.
- Accessibility: WCAG 2.2 AA target, semantic structure, keyboard navigation including alternative to dragging, focus return from overlays, visible focus, non-color-only priority/status.
- Performance proposed for development acceptance: first meaningful workspace UI within 2s p95 on target test network/fixture; list/board operations p95 API <500ms excluding LLM, measured against seeded 1,000 issues (paginated). Orchestrator returns run id <1s p95 independent of runtime; progress status retrievable.
- Durable data, immutable history, concurrency version check, stable keys, idempotent plan publish, retry/backoff and cancellation; no partial publish.
- Date-only fields use project timezone; timestamps UTC on wire, formatted in user locale. Secrets never in UI bundle. Limit request size, sanitize Markdown and reject injected commands in documents.
