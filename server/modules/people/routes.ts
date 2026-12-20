import { Router } from "express";
import { MEMBER_ACTIVITY_LIMIT, photoPath, WorkspaceApiError } from "@shared/contracts";
import type { ActivityEvent, Issue, ProjectMember, WorkspaceMember } from "@shared/contracts";
import {
  buildDirectory, buildPreview, buildProfile, currentAssignments, findPerson, initialsOf, ownProfile, parsePhoto, parseProfileUpdate, photoMissing,
  profileConflict, visiblePeople, visibleUserIds, type PeopleScope, type PersonRecord,
} from "@shared/domain";
import { getDb } from "../../db/client";
import { generateToken } from "../../lib/crypto";
import { accessibleProjects } from "../../lib/accessible-projects";
import { asyncHandler, requireWorkspaceAccess, type AuthenticatedRequest } from "../../middleware";

export const peopleRouter = Router();

const PERSON_FIELDS = {
  _id: 0, id: 1, email: 1, name: 1, initials: 1, avatarColor: 1, avatarUrl: 1, active: 1,
  jobTitle: 1, bio: 1, workingWithMe: 1, timezone: 1, profileVersion: 1,
} as const;

/** Reads only the people this viewer may see, checked again on every request. */
async function loadPeople(req: AuthenticatedRequest) {
  const db = await getDb();
  const workspaceId = req.workspaceDoc!.id;
  const [projects, members] = await Promise.all([
    accessibleProjects(req),
    db.collection<WorkspaceMember>("workspaceMembers").find({ workspaceId, active: true }).toArray(),
  ]);
  const memberships = await db.collection<ProjectMember>("projectMembers")
    .find({ projectId: { $in: projects.map(({ id }) => id) }, active: true }).toArray();
  const scope: PeopleScope = { viewer: { id: req.authUser!.id, role: req.workspaceRole! }, projects, memberships, members };
  const users = await db.collection("users")
    .find({ id: { $in: visibleUserIds(scope) }, active: true }, { projection: PERSON_FIELDS }).toArray();
  return { db, scope, people: visiblePeople(scope, users as unknown as PersonRecord[]), projectIds: projects.map(({ id }) => id) };
}

const text = (value: unknown) => typeof value === "string" ? value : undefined;

peopleRouter.get("/workspaces/:workspaceKey/people", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { scope, people } = await loadPeople(req);
  const { q, project, skill, page } = req.query;
  res.status(200).json({ data: buildDirectory(scope, people, { q: text(q), project: text(project), skill: text(skill), page: Number(page) || 1 }) });
}));

async function assignedIssues(req: AuthenticatedRequest) {
  const { db, people, projectIds } = await loadPeople(req);
  const person = findPerson(people, req.params.userId);
  const issues = await db.collection<Issue>("issues")
    .find({ workspaceId: req.workspaceDoc!.id, assigneeId: person.user.id, projectId: { $in: projectIds }, archivedAt: null }).toArray();
  return { person, issues };
}

peopleRouter.get("/workspaces/:workspaceKey/people/:userId", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { person, issues } = await assignedIssues(req);
  res.status(200).json({ data: buildProfile(person, issues, req.authUser!.id) });
}));

peopleRouter.get("/workspaces/:workspaceKey/people/:userId/preview", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { people } = await loadPeople(req);
  res.status(200).json({ data: buildPreview(findPerson(people, req.params.userId)) });
}));

peopleRouter.get("/workspaces/:workspaceKey/people/:userId/work", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  res.status(200).json({ data: currentAssignments((await assignedIssues(req)).issues) });
}));

peopleRouter.get("/workspaces/:workspaceKey/people/:userId/activity", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { db, people, projectIds } = await loadPeople(req);
  const person = findPerson(people, req.params.userId);
  const events = await db.collection<ActivityEvent>("activityEvents")
    .find({ projectId: { $in: projectIds }, actorId: person.user.id, issueId: { $ne: null } }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(MEMBER_ACTIVITY_LIMIT).toArray();
  res.status(200).json({ data: events });
}));

peopleRouter.get("/workspaces/:workspaceKey/me/profile", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const db = await getDb();
  const user = await db.collection("users").findOne({ id: req.authUser!.id }, { projection: PERSON_FIELDS });
  if (!user) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Your profile couldn't be found." });
  res.status(200).json({ data: ownProfile(user as unknown as PersonRecord) });
}));

peopleRouter.patch("/workspaces/:workspaceKey/me/profile", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { expectedVersion, ...fields } = parseProfileUpdate(req.body);
  const db = await getDb();
  const id = req.authUser!.id;
  // The person always comes from the session. Records from before profiles existed count as version 0.
  const { matchedCount } = await db.collection("users").updateOne(
    { id, profileVersion: expectedVersion === 0 ? { $in: [0, null] } : expectedVersion },
    { $set: {
      ...fields,
      ...(fields.name === req.authUser!.name ? {} : { initials: initialsOf(fields.name) }),
      profileVersion: expectedVersion + 1,
    } },
  );
  if (!matchedCount) throw profileConflict();
  res.status(200).json({ data: { ...fields, email: req.authUser!.email, version: expectedVersion + 1 } });
}));

type StoredPhoto = { id: string; userId: string; image: string; createdAt: string };

peopleRouter.put("/workspaces/:workspaceKey/me/photo", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const image = parsePhoto(req.body?.image);
  const db = await getDb();
  const userId = req.authUser!.id;
  const id = generateToken();
  // Saved before it is linked, and old ones go last, so the link always works.
  await db.collection<StoredPhoto>("profilePhotos").insertOne({ id, userId, image, createdAt: new Date().toISOString() });
  await db.collection("users").updateOne({ id: userId }, { $set: { avatarUrl: photoPath(id) } });
  await db.collection<StoredPhoto>("profilePhotos").deleteMany({ userId, id: { $ne: id } });
  res.status(204).end();
}));

peopleRouter.delete("/workspaces/:workspaceKey/me/photo", requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const db = await getDb();
  const userId = req.authUser!.id;
  await db.collection("users").updateOne({ id: userId }, { $unset: { avatarUrl: "" } });
  await db.collection<StoredPhoto>("profilePhotos").deleteMany({ userId });
  res.status(204).end();
}));

peopleRouter.get("/photos/:photoId", asyncHandler(async (req, res) => {
  if (!req.authUser) throw new WorkspaceApiError({ status: 401, code: "UNAUTHORIZED", message: "Sign-in is required." });
  const db = await getDb();
  const photo = await db.collection<StoredPhoto>("profilePhotos").findOne({ id: req.params.photoId });
  if (!photo) throw photoMissing();
  const members = db.collection<WorkspaceMember>("workspaceMembers");
  const mine = await members.find({ userId: req.authUser.id, active: true }).toArray();
  const shared = await members.findOne({ userId: photo.userId, active: true, workspaceId: { $in: mine.map(({ workspaceId }) => workspaceId) } });
  if (!shared) throw photoMissing();
  res.status(200).json({ data: { image: photo.image } });
}));
