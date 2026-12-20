# Regista personal workspace UI specification

## P0 tasks

| ID | Deliverable | Acceptance check |
| --- | --- | --- |
| UI-PW-01 | Simplify the shell | One account menu at top right. Workspace tools remain reachable from the rail footer on desktop and mobile. |
| UI-PW-02 | Make My Work the daily starting page | A member can find urgent work, see who is waiting and update an eligible issue without switching projects. |
| UI-PW-03 | Add a workspace People directory | Members can find a visible colleague by name, project or declared skill without opening admin settings. |
| UI-PW-04 | Give every visible member a profile | A stable link shows shared work and contact details. Only the owner can edit personal fields. |
| UI-PW-05 | Connect names and avatars to profiles | A user can preview a colleague, open their profile and return to the same issue or board position. |
| UI-PW-06 | Separate personal preferences from administration | Members can manage their own profile and appearance without workspace administration rights. |

**Status — P0 implemented, 20 December 2026.** P1 and P2 have not been started. The existing [UI v2 specification](08_UI_V2_IMPLEMENTATION_SPECIFICATION.md) defers profiles in its redesign scope. This specification introduces them as a separate feature with explicit permissions, data requirements and tests. It does not change an accepted ADR or expand existing access rights.

**Release goal.** An employee can open Regista, choose the next issue, discover who depends on it and contact that person. The entire flow must work with no third-party connections, no model access and no admin privileges.

## P0 interaction requirements

All paths below are relative to `/w/:workspaceKey`. Keep the existing project routes, permission checks and approval flow.

### UI-PW-01 · Shell and navigation

| Location | Contents and behavior |
| --- | --- |
| Upper left | Keep the workspace mark and name. Link to the workspace home. Show a switcher only when another workspace is accessible. |
| Main rail | My Work, Projects, People and the existing permission-gated New project action. Retain the current project shortcuts until favourites ship. |
| Lower left | Move Workspace settings here for admins. Add Invite teammates only for authorized users, opening the existing invite form. Offer a keyboard shortcuts dialog listing implemented shortcuts including global search. Omit unavailable actions. |
| Header | Retain the project switcher, global search, issue creation, Reggie and unread notifications. Keep a single account trigger at the right edge. |
| Account menu | Name, email and role, then View profile, Personal settings, Appearance and Sign out. Move the standalone theme toggle here. Keep the role switcher and reset controls fixture-only. |

Remove the static employee block at the bottom of the rail. Use flexible space above the footer. A short footer is intentional for members with fewer permissions. In the collapsed rail, provide accessible names and tooltips. On mobile, move rail actions into the drawer and preserve account access in the header.

**Check.** Open the same project as an admin and a viewer. Confirm the viewer sees no admin shortcuts. Collapse the rail, open the account menu by keyboard and close it with Escape. Focus returns to the trigger. Search, Reggie and notifications still work independently.

### UI-PW-02 · My Work

Use `/my-work` as the default authenticated destination when there is no valid requested URL. Preserve invitation flows, authorized deep links and project-specific navigation. Update both the index redirect and the successful sign-in fallback where applicable.

| Desktop, 12 columns | Content |
| --- | --- |
| Full width | My Work, local issue filter and four clickable counts for Total open, In progress, Ready to start and Blocked. |
| Main, 8 columns | Needs attention followed by the assigned work queue. Keep status changes inline. |
| Side, 4 columns | People waiting on me, then recent changes to my issues. Suppress empty optional sections. |
| Narrow layout | Stack attention, assigned work, dependencies and recent changes in that order. Keep due date, status and blocker text visible. |

**Queue rules**

1. Start with the canonical assigned, nonterminal issues in authorized active projects. Preserve the existing `q` search parameter. Add a single group filter in the URL. Selecting Total open clears the group. Counts reflect the search before the group filter. Label the existing combined active bucket **In progress & review** if its count includes both statuses.
2. Show overdue items first, followed by items due today. Compare date-only deadlines with the member's calendar date in their selected timezone, falling back to the browser timezone. Never shift a date-only value through UTC midnight. Skip undated items in this section.
3. Render remaining issues once in the existing In progress & review, Ready to start and Blocked groups. Within each group sort by earliest deadline, undated last, then highest priority and finally issue key. An urgent blocked issue stays visibly blocked even when promoted to Needs attention. Derive edit eligibility from the issue and permissions, never its position.
4. Retain project, type, key, title, priority, points, due date, status and blocker links. Preserve `moveIssue` and its version check. On conflict, explain the change inline and offer refresh. Revalidate counts and affected views after a successful mutation.
5. For **People waiting on me**, follow direct unresolved dependency links from my assigned blockers to visible open dependents. Count distinct dependent issues and distinct other assignees. An unassigned dependent contributes only to the issue count. Link to the affected work. Exclude hidden records before calculating totals.
6. Show up to five recent committed changes on my visible assigned issues, newest first. Include actor, action, target and time. Deduplicate by event ID. A failed activity request must leave the queue usable.

**Worked example.** A task due today blocks two issues assigned to the same teammate. It appears once in Needs attention, contributes once to Total open and shows “2 issues waiting · 1 teammate”. If one dependent becomes inaccessible, both the count and drill-down immediately reflect only the remaining issue.

| State | Expected response |
| --- | --- |
| No assignments | Show “All caught up”, Browse projects and any permitted recent changes. Hide the row of zero counters. |
| Filters return zero rows | Keep the query and show “No matching work” with Clear filters. |
| Access or service error | Show a scoped error with Retry. Never report success or an empty queue after a failed request. |
| Slow refresh | Retain the current usable content, indicate updating and ignore outdated responses. |

### UI-PW-03 · Workspace People

Add `/people` to the primary rail. Keep `/p/:projectKey/people` for project roles, skills and capacity planning. Keep membership administration in workspace settings.

- Use a compact directory with avatar, name, optional job title, declared skills and visible shared projects. Search by name and filter by project or skill. Preserve filters and pagination in the URL.
- Default to current workspace members the viewer may discover. Until an explicit wider directory policy is approved, ordinary members see themselves and people in shared accessible projects. Use existing admin membership access for admins.
- Only derive skills from memberships visible to the viewer. Hide unavailable fields, distinguish an empty directory from no matches and provide Clear filters. Do not expose a private project's existence through counts or filter options.
- Link each name to its profile. Back restores query, filters, scroll position and focus. Keep Invite teammates permission-gated.

**Check.** A member sharing one project with a colleague finds them by a visible skill. Searching for a skill declared only in a hidden project returns no match for that colleague.

### UI-PW-04 · Member profiles

Use `/people/:userId` with a stable opaque ID. Resolve workspace membership and visibility on every request. Provide a People breadcrumb, avatar or initials, name, optional title, local time and a single contextual action. Show Edit profile to the owner and Copy work email to others only when the address is visible.

- **Overview** places Working with me, skills and recent shared work in the main column. The secondary column holds visible contact details, timezone and project memberships. Keep the header compact. Omit blank fields for visitors and offer setup prompts only to the owner.
- **Work** lists current visible assignments with project, key, title, status and deadline. Link to issue detail using the original project route.
- **Projects** lists accessible memberships with each project role clearly distinguished from job title and workspace permission level.
- **Activity** lists committed events the viewer can already read. Preserve the selected tab in the URL. Show a quiet empty state when there is no shared history.

Exclude private drafts, capacity notes, time-off reasons, hidden projects and employee rankings. Do not aggregate another person's private My Work response into their profile. Reuse the standard unavailable page for unknown and inaccessible identities.

**Check.** Open the same profile as its owner, a teammate and a user from a different workspace. Verify actions and response payloads for each, including direct links after membership revocation.

### UI-PW-05 · Interactive names and avatars

Start with project People, issue assignees and authors, board cards, Overview workload rows and activity entries. Use a shared member link built around the existing avatar. Leave decorative avatars inside account controls, selects and existing buttons noninteractive.

- A name is a normal profile link. A separate accessible preview trigger opens a compact card with name, visible role, local time, up to three skills and View profile. Allow pointer hover, keyboard focus and touch. No information depends on hover alone.
- Keep the preview open when moving into it. Escape dismisses it and restores focus. On touch, the explicit View profile action navigates. Avoid nested buttons, accidental card navigation and drag starts.
- Use the same server-filtered data as the profile. Fall back to initials and a plain name if a preview is unavailable. Clear cached data on logout, workspace switch or access loss.

**Check.** Preview a board assignee without opening or dragging the issue. Navigate to the profile and return to the same column and card. Repeat using keyboard and touch.

### UI-PW-06 · Personal settings

Add `/preferences` for the signed-in member. Both Edit profile and the account menu lead here. Keep `/settings` admin-only.

| Section | Editable in P0 | Guardrail |
| --- | --- | --- |
| Profile | Display name, job title, short bio, Working with me and timezone | Use initials when an image is absent. Keep sign-in email, workspace role, project roles and planning capacity outside this form. |
| Photo | Upload, change or remove | Cropped to a square in the browser and saved right away, apart from the profile form. Without a photo, initials are shown. |
| Appearance | Light, Dark and System, as a three-position slider | Reuse the current theme store and persistence. The account shortcut and settings must agree after reload. |

Use labelled controls, inline validation, Save changes and Cancel. Preserve unsaved input on errors, warn on navigation with dirty fields and announce success. A save refreshes the account header, directory, previews and profile together. The server derives the owner from the session and rejects attempts to modify another identity or inject privileged fields.

**Check.** Save a title and timezone, reload and verify the profile. Cancel a second edit and confirm the prior values remain. A viewer can change their own appearance without acquiring any project mutation controls.

## Implementation and verification

**Suggested sequence.** Establish visibility rules and typed projections first. Build the shell and My Work independently of the directory. Deliver directory, profiles and preferences together, then enable preview triggers. Only expose links once their destinations work.

| Area | Starting point | Required work |
| --- | --- | --- |
| Navigation | `src/app/ui/regista/app-shell.tsx`, `src/app/routes/index.tsx`, `src/app/lib/page-info.ts` | Wire navigation, titles, focus and return URLs. Limit Reggie context to data visible on the current page. |
| Daily work | `src/app/routes/w.$workspaceKey/my-work.tsx` | Reuse canonical assignments and workflow rules. Extend typed reads for reverse dependencies and recent changes where needed. |
| Identity | `src/app/routes/w.$workspaceKey/p.$projectKey/people.tsx`, `src/app/ui/regista/primitives.tsx` | Reuse identity display primitives. Define separate directory, preview, profile and self-edit projections. |
| Data | `shared/`, `src/adapters/`, `server/` | Define Zod contracts and WorkspaceApi methods before consuming them. Implement matching fixture and HTTP behavior with server-side authorization before searching, counting or paginating. |

Preserve [FR-001, FR-002, FR-004–006, FR-031–032 and FR-036](02_FUNCTIONAL_REQUIREMENTS.md), [UI-03, UI-09 and UI-12](03_UI_UX_SPECIFICATION.md) and the [UI v2 design contract](08_UI_V2_IMPLEMENTATION_SPECIFICATION.md). Adopt new profile visibility and edit permissions in the owning functional and API specs before release. No route-local mock data or direct database reads from UI code.

### P0 release checklist

- [ ] Extend [AT-03, AT-04 and AT-10](06_IMPLEMENTATION_PLAN.md) for reassignment, blocked deadlines, stale versions, completed work, duplicate dependencies and archived projects. Verify Board, List, Detail and My Work agree.
- [x] Test directory search, profile reads, previews and self-edits with fixture and HTTP adapters. Verify hidden memberships, counts and activity never appear in payloads. Repeat after access removal.
- [ ] Run AT-11 at 1440, 1280, 1024 and 390 px. Check expanded and collapsed navigation, drawer focus, long names, absent images, loading, errors, empty results and keyboard-only operation.
- [ ] Check Light, Dark and System, visible 2 px focus rings, non-color status cues, reduced motion and no page overflow. Use semantic tokens, Space Grotesk and tabular numerals. Reserve violet for Reggie and Planner.
- [ ] Verify the complete daily flow with zero integrations connected. Run type, lint, unit, integration and applicable Playwright checks and capture desktop and mobile results for the implementation review.

## P1 · Connected work and follow-up

1. **GitHub.** Prioritize review requests and open pull requests linked to visible issues. Show repository, PR title, check status and a source link. Keep “review requested from me” distinct from “my issue is in review”.
2. **Google Calendar.** Show the next events for today in the member's timezone. Keep event details private to that member. Show busy-only data when titles are restricted.
3. **Inbox and focus.** Add a full notification history, read/unread filters, starred and recent projects, and people results in global search. Keep the bell for quick access.
4. **Reggie briefing.** Offer an optional read-only summary of deadlines and blockers with links to supporting issues. Keep the queue usable when generation fails.

Put personal connection controls in preferences and workspace-wide configuration behind the appropriate admin permission. Request minimum read scopes, support disconnect, show last successful sync and isolate provider failures. Do not publish private calendar or repository data on employee profiles. Add Slack, Drive or Notion only after the first two providers are useful.

## P2 · Later exploration

Consider customizable panels, team pages, reporting lines, GitLab, Outlook and Figma after validating the daily flow. Do not ship empty tabs, inactive connectors or placeholder navigation.
