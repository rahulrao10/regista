import type { ClientSession, Db } from "mongodb";
import { WorkspaceApiError, type Project, type ProjectMember, type User, type Workspace } from "@shared/contracts";
import { getDb } from "../../db/client";
import type { AuthenticatedRequest } from "../../middleware";

export type PlannerScope = {
  workspace: Workspace;
  user: User;
  isAdmin: boolean;
  leadProjectIds: string[];
};

const canPlan = ({ isAdmin, leadProjectIds }: PlannerScope) => isAdmin || leadProjectIds.length > 0;

/** Planning is for Admins and Leads. Page questions are open to every member. */
export function requirePlanner(scope: PlannerScope): void {
  if (!canPlan(scope)) {
    throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only Admins and Project Leads can plan with Reggie." });
  }
}

async function leadProjects(db: Db, workspaceId: string, userId: string, session?: ClientSession): Promise<string[]> {
  const rows = await db.collection<ProjectMember>("projectMembers")
    .find({ workspaceId, userId, active: true, role: "LEAD" }, { session })
    .project<Pick<ProjectMember, "projectId">>({ projectId: 1, _id: 0 }).toArray();
  return rows.map(({ projectId }) => projectId);
}

export async function plannerScope(req: AuthenticatedRequest): Promise<PlannerScope> {
  const { workspaceDoc: workspace, authUser: user } = req;
  if (!workspace || !user) {
    throw new WorkspaceApiError({ status: 401, code: "UNAUTHORIZED", message: "Sign in to use Reggie." });
  }
  const isAdmin = req.workspaceRole === "ADMIN";
  const leadProjectIds = isAdmin ? [] : await leadProjects(await getDb(), workspace.id, user.id);
  return { workspace, user, isAdmin, leadProjectIds };
}

/** Load a project the user may plan. Reads current roles, so it can recheck inside a transaction. */
export async function planningProject(
  db: Db, scope: PlannerScope, filter: { id: string } | { key: string }, options: { session?: ClientSession; write?: boolean } = {},
): Promise<Project> {
  const { session, write } = options;
  const project = await db.collection<Project>("projects")
    .findOne({ workspaceId: scope.workspace.id, ...filter }, { session, projection: { _id: 0 } });
  if (!project) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "That project is unavailable." });
  const admin = await db.collection("workspaceMembers").findOne(
    { workspaceId: scope.workspace.id, userId: scope.user.id, active: true, role: "ADMIN" }, { session });
  if (!admin && !(await leadProjects(db, scope.workspace.id, scope.user.id, session)).includes(project.id)) {
    throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only Admins and this project's Leads can plan it." });
  }
  if (write && (!project.active || project.archivedAt)) {
    throw new WorkspaceApiError({ status: 422, code: "ARCHIVED_READONLY", message: "Archived projects are read-only." });
  }
  return project;
}
