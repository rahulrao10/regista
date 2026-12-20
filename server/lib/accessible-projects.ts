import type { Project, ProjectMember } from "@shared/contracts";
import { getDb } from "../db/client";
import type { AuthenticatedRequest } from "../middleware";

/** Projects the signed-in person can open in this workspace. Admins can open all of them. */
export async function accessibleProjects(req: AuthenticatedRequest, opts?: { includeArchived?: boolean }): Promise<Project[]> {
  const db = await getDb();
  const workspaceId = req.workspaceDoc!.id;
  const [projects, memberships] = await Promise.all([
    db.collection<Project>("projects").find({ workspaceId, ...(opts?.includeArchived ? {} : { active: true, archivedAt: null }) }).toArray(),
    req.workspaceRole === "ADMIN"
      ? null
      : db.collection<ProjectMember>("projectMembers").find({ workspaceId, userId: req.authUser!.id, active: true }).toArray(),
  ]);
  if (!memberships) return projects;
  const allowed = new Set(memberships.map(({ projectId }) => projectId));
  return projects.filter(({ id }) => allowed.has(id));
}
