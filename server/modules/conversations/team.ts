import type { ClientSession, Db } from "mongodb";
import type { CapacityWindow, Issue, Project, ProjectMember, TeamCandidate, User, WorkspaceMember } from "@shared/contracts";
import { computeWorkloadRows, defaultPlanningWindow, windowCovering } from "@shared/domain";
import type { PlannerScope } from "./access";

export type PlanningWindow = { start: string; end: string };
export type Team = { members: TeamCandidate[]; window: PlanningWindow };

/**
 * People the planner may suggest, with capacity for one planning window.
 * With a project: its Leads and Members. Without: teammates this user already works with.
 */
export async function loadTeam(
  db: Db, scope: PlannerScope, projectId: string | null, window: PlanningWindow | null, session?: ClientSession,
): Promise<Team> {
  const workspaceId = scope.workspace.id;
  const [projects, workspaceMembers] = [
    await db.collection<Project>("projects").find({ workspaceId, active: true, archivedAt: null }, { session })
      .project<Pick<Project, "id">>({ id: 1, _id: 0 }).toArray(),
    await db.collection<WorkspaceMember>("workspaceMembers").find({ workspaceId, active: true }, { session }).toArray(),
  ];
  const activeIds = projects.map(({ id }) => id);
  const visibleIds = projectId ? [projectId] : scope.isAdmin ? activeIds : activeIds.filter((id) => scope.leadProjectIds.includes(id));
  const memberships = await db.collection<ProjectMember>("projectMembers")
    .find({ workspaceId, projectId: { $in: visibleIds }, active: true }, { session }).toArray();

  const inWorkspace = new Set(workspaceMembers.map(({ userId }) => userId));
  const contributors = memberships.filter(({ role }) => role !== "VIEWER").map(({ userId }) => userId);
  // Admins can also pick people who have no project yet, but not people who only view.
  const viewers = new Set(memberships.filter(({ role }) => role === "VIEWER").map(({ userId }) => userId));
  const extra = projectId ? [] : scope.isAdmin
    ? [...inWorkspace].filter((id) => !viewers.has(id) || id === scope.user.id) : [scope.user.id];
  const candidateIds = [...new Set([...contributors, ...extra])].filter((id) => inWorkspace.has(id));

  const users = await db.collection<User>("users").find({ id: { $in: candidateIds }, active: true }, { session })
    .project<User>({ _id: 0, id: 1, name: 1, initials: 1, avatarColor: 1, avatarUrl: 1 }).toArray();
  const windows = await db.collection<CapacityWindow>("capacityWindows")
    .find({ workspaceId, userId: { $in: candidateIds } }, { session }).toArray();
  // Workload covers every active project, so people aren't double-booked.
  const issues = await db.collection<Issue>("issues").find({ workspaceId, projectId: { $in: activeIds }, archivedAt: null }, { session })
    .project<Issue>({ _id: 0, id: 1, parentId: 1, type: 1, status: 1, archivedAt: 1, assigneeId: 1, storyPoints: 1 }).toArray();

  const planning = window ?? defaultPlanningWindow(windows, new Date().toISOString().slice(0, 10));
  const rows = new Map(computeWorkloadRows({
    projectIssues: issues,
    members: users.map((user) => ({
      user, capacityWindow: windowCovering(windows.filter(({ userId }) => userId === user.id), planning.start, planning.end),
    })),
    includeCapacityDetails: true,
  }).map((row) => [row.userId, row]));

  const members = users.map((user): TeamCandidate => {
    const row = rows.get(user.id);
    return {
      userId: user.id, name: user.name, initials: user.initials, avatarColor: user.avatarColor, ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
      skills: [...new Set(memberships.filter(({ userId }) => userId === user.id)
        .flatMap(({ skillTags }) => skillTags.map((skill) => skill.trim().toLowerCase())))].filter(Boolean),
      usablePoints: row?.usableCapacity ?? null,
      committedPoints: row?.estimatedPoints ?? 0,
      unestimatedCount: row?.unestimatedCount ?? 0,
      remainingPoints: row?.remainingCapacity ?? null,
    };
  }).sort((a, b) => a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId));
  return { members, window: planning };
}
