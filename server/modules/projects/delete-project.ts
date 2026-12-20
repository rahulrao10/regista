import type { ClientSession, Db } from "mongodb";
import { WorkspaceApiError, type Project, type Workspace } from "@shared/contracts";

/** Everything stored with a projectId. Add new project-owned collections here. */
const PROJECT_COLLECTIONS = [
  "projectMembers", "issues", "issueDependencies", "comments", "documents", "docRevisions",
  "activityEvents", "outbox", "planRevisions", "conversations",
];

/** Permanently removes a project and all its data. People and their capacity belong to the workspace and stay. */
export async function deleteProject(db: Db, session: ClientSession, workspace: Workspace, project: Project): Promise<void> {
  const { deletedCount } = await db.collection("projects").deleteOne({ id: project.id, workspaceId: workspace.id }, { session });
  if (!deletedCount) {
    throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: `Project '${project.key}' not found.` });
  }

  const chats = await db.collection<{ _id: string; projectId: string }>("conversations")
    .find({ projectId: project.id }, { session, projection: { _id: 1 } }).toArray();
  const conversationId = { $in: chats.map(({ _id }) => _id) };
  await db.collection("conversationMessages").deleteMany({ conversationId }, { session });
  await db.collection("conversationSources").deleteMany({ conversationId }, { session });

  for (const name of PROJECT_COLLECTIONS) await db.collection(name).deleteMany({ projectId: project.id }, { session });

  // These point at the project without storing its ID.
  const path = `/w/${workspace.key}/p/${project.key}/`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await db.collection("notifications").deleteMany({ workspaceId: workspace.id, targetUrl: { $regex: `^${path}` } }, { session });
  await db.collection("idempotencyKeys").deleteMany({ workspaceId: workspace.id, "response.projectId": project.id }, { session });
}
