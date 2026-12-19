# Regista — Product Requirements Document (PRD)
**Status:** Draft v0.1 · Layer 1 · 19 December 2026

## 1. Product vision

A project execution workspace that combines the control of a manual issue tracker with a planning orchestrator. A lead supplies a project brief, requirements, constraints and team availability. The orchestrator examines completeness, decomposes the work, estimates complexity and urgency separately, resolves dependency order, recommends owners and presents a reviewable plan. Once approved, it materializes normal issues in the workspace. Employees execute the same work through familiar board/list/detail views and the lead can see progress and bottlenecks.

The orchestrator is not a standalone chatbot or an employee surveillance system. The project records are the source of truth; an employee should be able to work normally if the orchestration service is unavailable.

## 2. Personas and jobs to be done

| Persona | Need | Evidence of success |
|---|---|---|
| Workspace admin | Create workspaces, manage membership and policy | Only authorized people can reach workspace/project data |
| Project lead / PM | Convert ambiguous requirements into a feasible execution plan, review work and intervene | Validated, traceable task set with explicit blockers, owners and override controls |
| Employee / contributor | Know what to do next, priority, acceptance criteria and dependencies | My Work and issue detail expose a clear next action; status and comments can be updated |
| Viewer / stakeholder | Understand delivery progress and risk without changing data | Overview, list and timeline when enabled are read-only and accurate |

A workspace is the organizational boundary. A project represents a delivery initiative. Epics represent large outcomes inside a project. Stories, tasks, bugs and features represent work. A subtask is an optional further decomposition of a leaf issue. The orchestrator acts under a lead's authorization.

## 3. Primary user journeys

### Manual workspace
1. Admin creates workspace and invites employees; lead creates project with key, name, objective and member list.
2. Lead creates an epic and stories/tasks; assigns employees, enters priority, story points and target dates.
3. Employee opens My Work, views details and acceptance criteria, progresses status and comments.
4. Board drag/drop and list inline edits update the same issue. Overview recalculates from the same data.
5. Lead checks workload, overdue work and blocked dependencies; changes assignments if needed.

### AI-assisted project kickoff
1. Lead creates project or opens existing project → selects Requirements.
2. Adds project brief or versioned requirement document, expected outcome, milestones, exclusions and constraints.
3. Orchestrator checks for missing/contradictory/ambiguous scope, asks targeted questions and links findings to source sections.
4. Lead answers or records an assumption. Orchestrator generates a draft plan: epics, leaf issues, acceptance criteria, dependencies, priorities, proposed story points, suggested assignees, unassigned/blocking reasons and risks.
5. Lead reviews plan, filters issues and workload, edits or requests revision, then approves an exact version.
6. System validates the current requirements, member availability and dependencies again; publishes the plan as ordinary issues with provenance and logs.
7. Team executes in the workspace. Changes to requirements or availability can produce a revised draft, never silently overwrite live issue edits.

## 4. MVP vs follow-up

| Workstream | P0 Foundation UI (G1) | P0 persisted core (G2) | P0 Orchestrator beta (G3) | Later (G4+) |
|---|---|---|---|---|
| Workspace | Shell, project switcher, My Work, auth screen | Sessions, invites, RBAC | Authorized run context | Organization hierarchy, SSO |
| Issues | Issue create/edit, detail, Board, List, search | CRUD, comments, hierarchy, audit, filters, ranks, dependencies | Plan-generated issues | Custom fields, automation rules |
| Overview | Metrics, status/type/priority, activity, workload, epic progress | Server-derived metrics | Unassigned/blocked plan feedback | Custom dashboards |
| Docs | Requirements text/editor, revision UI | Versioned documents linked to project | Extract/check, clarifications and source mapping | Rich attachments, external ingestion |
| People | Member roster, role/skills/capacity UI | Roster and capacity data | Candidate matching and allocation review | External calendars, staffing policies |
| Orchestrator | Interactive fixture flow with simulated runs | API contract scaffold, disabled live mode | Async runs, draft/approval/commit and audit | Triggered replanning, controlled auto assignment |
| Additional views | Timeline and Forms intentionally deferred, no fake enabled links | — | — | Date-based timeline; request intake forms |

Not included in beta: exact Jira UI/branding; Atlassian marketplace/Confluence replica; Scrum sprint ceremonies; billing; cross-tenant sharing; full chat; native mobile; autonomous code execution; employee ranking or HR decisions.

## 5. Product principles
- **Manual work always works.** No core path depends on an LLM.
- **One canonical issue.** Board, List, My Work and Overview are derived views, never separate issue datasets.
- **Know why.** AI suggestions show sources, assumptions, estimate rationale, dependencies and assignment reason; humans retain authority.
- **No silent uncertainty.** Missing requirements, incomplete skills or capacity, impossible dates and conflicts are visible; no invented factual certainty.
- **UI first, not mock-only forever.** Fixtures mirror production contracts and simulate errors, permissions, concurrency and orchestration states; real adapters replace fixtures without rewriting screens.
- **Distinct identity.** Familiar task-management conventions, original design system and visual expression.

## 6. Proposed targets for pilot acceptance (not measured results)

| Metric | Target/definition |
|---|---|
| Core workflow completion | All P0 scenarios in Layer 6 pass in fixture and persisted modes as applicable |
| Plan requirement coverage | Every approved in-scope requirement maps to at least one issue or explicit approved exception |
| Structural validity | Zero invalid references, duplicate temporary IDs, prohibited transitions or dependency cycles in published plans |
| Allocation validity | Zero assignments outside project membership/eligibility or known capacity, unless explicitly authorized non-hard exceptions |
| Human review | 100% of beta plan publications linked to lead approval + immutable proposal version |
| Duplicate effects | Zero duplicate issue creation on retries or double clicks |
| User experience | Test 5 representative leads/contributors; at least 4 finish kickoff → approved plan → first status update unaided (proposed) |
| Planning usefulness | Track plans accepted/edited/rejected, missing-requirement findings confirmed by leads, proportion of issues requiring rework; establish baseline before setting numerical model-quality targets |

## 7. Release criteria

G1 is accepted on frontend behavior, consistency, source permission, keyboard usability and design review; no claim of backend readiness. G2 is independently useful without AI. G3 requires an end-to-end approved plan with traceable tasks, capacity-aware allocation, idempotence, access control, failure handling and observable audit history.

See Layers 2–6 for implementation details.
