import { Router } from "express";
import rateLimit from "express-rate-limit";
import { WorkspaceApiError, type CapacityWindow, type Issue, type Project, type ProjectMember, type User, type WorkspaceMember } from "@shared/contracts";
import { ProjectDraftVersionSchema, ReviewProjectDraftSchema, SaveProjectBriefSchema, projectDraftPrompt, type PreviewPerson, type ProjectDraftResult } from "@shared/contracts/project-draft";
import { computeWorkloadRows } from "@shared/domain";
import { assignDraftTasks, previewTasks } from "@shared/domain/project-plan-draft";
import { getDb } from "../../db/client";
import { asyncHandler, requireWorkspaceAccess, type AuthenticatedRequest } from "../../middleware";
import { generateGeminiDraft } from "./generate-plan";
import { projectDraftStore } from "./store";
import type { ZodType } from "zod";

export const projectDraftRouter = Router();
const draftLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  keyGenerator: (req) => (req as AuthenticatedRequest).authUser?.id ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new WorkspaceApiError({
    status: 429, code: "RATE_LIMITED", message: "Too many draft requests. Try again in a minute.",
  })),
});

const draftPath = "/workspaces/:workspaceKey/project-drafts";

async function draftAccess(req: AuthenticatedRequest) {
  const workspaceId = req.workspaceDoc?.id;
  const userId = req.authUser?.id;
  if (!workspaceId || !userId) {
    throw new WorkspaceApiError({ status: 401, code: "UNAUTHORIZED", message: "Sign in to draft a project plan." });
  }
  const db = await getDb();
  const isAdmin = req.workspaceRole === "ADMIN";
  const scopedLeadProjects = isAdmin ? [] : await db.collection<ProjectMember>("projectMembers")
    .find({ workspaceId, userId, active: true, role: "LEAD" })
    .project<Pick<ProjectMember, "projectId">>({ projectId: 1, _id: 0 }).toArray();
  if (!isAdmin && !scopedLeadProjects.length) {
    throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only Admins and Project Leads can draft a plan." });
  }
  return { owner: { workspaceId, userId }, db, isAdmin, scopedLeadProjects };
}

function parseDraft<T>(schema: ZodType<T>, value: unknown): T {
  const input = schema.safeParse(value);
  if (input.success) return input.data;
  throw new WorkspaceApiError({
    status: 400, code: "VALIDATION_ERROR", message: input.error.issues[0]?.message ?? "Check the project draft.",
  });
}

projectDraftRouter.get(draftPath, requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { owner } = await draftAccess(req);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ data: await projectDraftStore.list(owner) });
}));

projectDraftRouter.get(`${draftPath}/:draftId`, requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { owner } = await draftAccess(req);
  const id = parseDraft(ProjectDraftVersionSchema.shape.id, req.params.draftId);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ data: await projectDraftStore.load(owner, id) });
}));

projectDraftRouter.post(`${draftPath}/brief`, requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { owner } = await draftAccess(req);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ data: await projectDraftStore.accept(owner, parseDraft(SaveProjectBriefSchema, req.body)) });
}));

projectDraftRouter.post(`${draftPath}/review`, requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const { owner } = await draftAccess(req);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ data: await projectDraftStore.review(owner, parseDraft(ReviewProjectDraftSchema, req.body)) });
}));

projectDraftRouter.post(
  `${draftPath}/plan`, requireWorkspaceAccess, draftLimiter,
  asyncHandler(async (req, res) => {
    const { owner, db, isAdmin, scopedLeadProjects } = await draftAccess(req);
    const { workspaceId } = owner;
    const version = parseDraft(ProjectDraftVersionSchema, req.body);
    const input = projectDraftPrompt(await projectDraftStore.readBrief(owner, version));

    const now = new Date();
    const start = now.toISOString().slice(0, 10);
    const end = new Date(now.getTime() + 13 * 86400000).toISOString().slice(0, 10);
    const [projects, workspaceMembers] = await Promise.all([
      db.collection<Project>("projects").find({ workspaceId, active: true, archivedAt: null })
        .project<Pick<Project, "id">>({ id: 1, _id: 0 }).toArray(),
      db.collection<WorkspaceMember>("workspaceMembers").find({ workspaceId, active: true })
        .project<Pick<WorkspaceMember, "userId">>({ userId: 1, _id: 0 }).toArray(),
    ]);
    const activeIds = projects.map(({ id }) => id);
    const leadIds = new Set(scopedLeadProjects.map(({ projectId }) => projectId));
    const visibleIds = isAdmin ? activeIds : activeIds.filter((id) => leadIds.has(id));
    const workspaceUserIds = workspaceMembers.map(({ userId: id }) => id);
    const memberships = await db.collection<ProjectMember>("projectMembers").find({
      workspaceId, projectId: { $in: visibleIds }, userId: { $in: workspaceUserIds },
      active: true, role: { $in: ["LEAD", "MEMBER"] },
    }).toArray();
    const candidateIds = [...new Set(memberships.map((member) => member.userId))];
    const [users, capacity, issues] = await Promise.all([
      db.collection<User>("users").find({ id: { $in: candidateIds }, active: true })
        .project<User>({ _id: 0, id: 1, name: 1, initials: 1, avatarColor: 1 }).toArray(),
      db.collection<CapacityWindow>("capacityWindows").find({
        workspaceId, userId: { $in: candidateIds }, windowStart: { $lte: start }, windowEnd: { $gte: end },
      }).sort({ windowStart: -1, windowEnd: 1 }).toArray(),
      db.collection<Issue>("issues").find({ workspaceId, projectId: { $in: activeIds }, archivedAt: null })
        .project<Issue>({ _id: 0, id: 1, parentId: 1, type: 1, status: 1, archivedAt: 1, assigneeId: 1, storyPoints: 1 }).toArray(),
    ]);
    const workload = computeWorkloadRows({
      projectIssues: issues,
      members: users.map((user) => ({ user, capacityWindow: capacity.find((window) => window.userId === user.id) })),
      includeCapacityDetails: true,
    });
    const team: PreviewPerson[] = users.map((user) => ({
      id: user.id,
      name: user.name,
      skills: [...new Set(memberships.filter((member) => member.userId === user.id)
        .flatMap((member) => member.skillTags).map((skill) => skill.trim().toLowerCase()).filter(Boolean))],
      remaining: workload.find(({ userId: id }) => id === user.id)?.remainingCapacity ?? null,
    })).sort((a, b) => (b.remaining ?? -Infinity) - (a.remaining ?? -Infinity) || a.id.localeCompare(b.id));

    const { plan, questions } = await generateGeminiDraft(input, [...new Set(team.flatMap(({ skills }) => skills))], req.requestId);
    assignDraftTasks(plan, team);
    const assignedIds = new Set(previewTasks(plan).map(({ assigneeId }) => assigneeId));
    const result: ProjectDraftResult = {
      plan, questions, window: { start, end },
      team: team.filter(({ id }) => assignedIds.has(id)).map((person) => ({ ...person, remaining: null })),
    };
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ data: await projectDraftStore.savePlan(owner, version, result) });
  })
);
