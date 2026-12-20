import type { ClientSession, Db } from "mongodb";
import { WorkspaceApiError, type CreateProjectInput, type Project, type ProjectMember } from "@shared/contracts";
import { makeId } from "../../lib/crypto";

/** Create a project and its members. Call this inside a transaction. */
export async function createProject(db: Db, session: ClientSession, input: {
  workspaceId: string;
  data: CreateProjectInput;
  members: Array<Pick<ProjectMember, "userId" | "role" | "skillTags">>;
}): Promise<Project> {
  const { workspaceId, data, members } = input;
  if (await db.collection("projects").findOne({ workspaceId, key: data.key }, { session })) {
    throw new WorkspaceApiError({
      status: 409,
      code: "DUPLICATE_KEY",
      message: `Project key '${data.key}' already exists.`,
      fieldErrors: { key: `Project key '${data.key}' is already in use.` },
    });
  }
  const now = new Date().toISOString();
  const project: Project = {
    id: makeId("proj"),
    workspaceId,
    key: data.key,
    name: data.name,
    objective: data.objective,
    description: data.description,
    timezone: data.timezone,
    targetDate: data.targetDate,
    seq: 0,
    pointScale: [1, 2, 3, 5, 8, 13, 21],
    active: true,
    archivedAt: null,
    contextVersion: 1,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection("projects").insertOne(project, { session });
  await db.collection("projectMembers").insertMany(members.map((member): ProjectMember => ({
    id: makeId("pm"),
    workspaceId,
    projectId: project.id,
    ...member,
    active: true,
    availabilityNotes: "",
    version: 1,
  })), { session });
  return project;
}
