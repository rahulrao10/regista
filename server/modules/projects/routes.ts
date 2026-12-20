import { Router } from "express";
import {
  CreateProjectInputSchema,
  UpdateProjectInputSchema,
  UpsertCapacityInputSchema,
  WorkspaceApiError,
} from "@shared/contracts";
import type {
  CapacityWindow,
  Issue,
  Project,
  ProjectVersion,
  ProjectMember,
  ProjectMemberDetail,
  ProjectRole,
  User,
} from "@shared/contracts";
import { canPerform, currentOrNextWindow, getExecutableLeaves, isOpenStatus } from "@shared/domain";
import { getDb, withTransaction } from "../../db/client";
import { deleteProject } from "./delete-project";
import { sseBus, type OutboxRecord } from "../../lib/outbox";
import { createProject } from "./create-project";
import { makeId } from "../../lib/crypto";
import {
  asyncHandler,
  requireProjectAccess,
  requireWorkspaceAccess,
} from "../../middleware";

export const projectRouter = Router();

projectRouter.get(
  "/workspaces/:workspaceKey/projects",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const includeArchived = req.query.includeArchived === "true";

    const query: Record<string, unknown> = { workspaceId: ws.id };
    if (!includeArchived) {
      query.active = true;
      query.archivedAt = null;
    }

    let projects = await db.collection<Project>("projects").find(query).toArray();
    if (req.workspaceRole !== "ADMIN") {
      const memberships = await db
        .collection<ProjectMember>("projectMembers")
        .find({ workspaceId: ws.id, userId: req.authUser!.id, active: true })
        .toArray();
      const allowedIds = new Set(memberships.map((m) => m.projectId));
      projects = projects.filter((p) => allowedIds.has(p.id));
    }

    const enriched = await Promise.all(
      projects.map(async (p) => {
        const [memberCount, openIssueCount] = await Promise.all([
          db
            .collection("projectMembers")
            .countDocuments({ projectId: p.id, active: true }),
          db.collection("issues").countDocuments({
            projectId: p.id,
            archivedAt: null,
            type: { $ne: "EPIC" },
            status: { $nin: ["DONE", "CLOSED"] },
          }),
        ]);
        return { ...p, memberCount, openIssueCount };
      })
    );

    res.status(200).json({ data: enriched });
  })
);

projectRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const p = req.projectDoc!;
    const [memberCount, openIssueCount] = await Promise.all([
      db
        .collection("projectMembers")
        .countDocuments({ projectId: p.id, active: true }),
      db.collection("issues").countDocuments({
        projectId: p.id,
        archivedAt: null,
        type: { $ne: "EPIC" },
        status: { $nin: ["DONE", "CLOSED"] },
      }),
    ]);
    res.status(200).json({ data: { ...p, memberCount, openIssueCount } });
  })
);

/** A cheap check for open pages. Comments don't change contextVersion, so the last event is included. */
projectRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/version",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const { id, workspaceId, contextVersion } = req.projectDoc!;
    const last = await db.collection<OutboxRecord>("outbox")
      .findOne({ workspaceId, projectId: id }, { sort: { seq: -1 }, projection: { eventId: 1 } });
    const version: ProjectVersion = { contextVersion, lastEventId: last?.eventId ?? null };
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).json({ data: version });
  })
);

projectRouter.post(
  "/workspaces/:workspaceKey/projects",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const isLeadAnywhere =
      req.workspaceRole === "ADMIN" ||
      (await db.collection("projectMembers").countDocuments({
        workspaceId: ws.id,
        userId: req.authUser!.id,
        role: "LEAD",
        active: true,
      })) > 0;

    if (!isLeadAnywhere) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins or Project Leads can create projects.",
      });
    }

    const parsed = CreateProjectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const err of parsed.error.issues) {
        fieldErrors[err.path.join(".")] = err.message;
      }
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Invalid project input.",
        fieldErrors,
      });
    }

    const created = await withTransaction(async (session, txDb) => {
      const project = await createProject(txDb, session, {
        workspaceId: ws.id,
        data: parsed.data,
        members: [{ userId: req.authUser!.id, role: "LEAD", skillTags: [] }],
      });
      return { ...project, memberCount: 1, openIssueCount: 0 };
    });

    res.status(201).json({ data: created });
  })
);

projectRouter.patch(
  "/workspaces/:workspaceKey/projects/:projectKey",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    if (!canPerform(req.effectiveRole!, "PROJECT_MANAGE_MEMBERS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can update project settings.",
      });
    }
    const parsed = UpdateProjectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Invalid project settings update.",
      });
    }
    const db = await getDb();
    const project = req.projectDoc!;
    const now = new Date().toISOString();
    const setPatch: Record<string, unknown> = { updatedAt: now };

    if (parsed.data.archive === true) {
      setPatch.active = false;
      setPatch.archivedAt = now;
    } else if (parsed.data.archive === false) {
      setPatch.active = true;
      setPatch.archivedAt = null;
    } else {
      if (!project.active || project.archivedAt) {
        throw new WorkspaceApiError({
          status: 422,
          code: "ARCHIVED_READONLY",
          message: "Archived projects are read-only.",
        });
      }
      if (parsed.data.name !== undefined) setPatch.name = parsed.data.name;
      if (parsed.data.objective !== undefined) setPatch.objective = parsed.data.objective;
      if (parsed.data.description !== undefined) setPatch.description = parsed.data.description;
      if (parsed.data.timezone !== undefined) setPatch.timezone = parsed.data.timezone;
      if (parsed.data.targetDate !== undefined) setPatch.targetDate = parsed.data.targetDate;
    }

    await db.collection("projects").updateOne(
      { id: project.id },
      { $set: setPatch, $inc: { contextVersion: 1 } }
    );
    const updated = await db
      .collection<Project>("projects")
      .findOne({ id: project.id });
    res.status(200).json({ data: updated });
  })
);

projectRouter.delete(
  "/workspaces/:workspaceKey/projects/:projectKey",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    if (!canPerform(req.effectiveRole!, "PROJECT_DELETE")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can delete a project.",
      });
    }
    const workspace = req.workspaceDoc!;
    const project = req.projectDoc!;
    await withTransaction((session, txDb) => deleteProject(txDb, session, workspace, project));
    // Tell anyone with the project open. The stored events are gone with it.
    const seq = Date.now();
    sseBus.emitCommitted({
      eventId: `evt_${seq}_deleted`, seq, workspaceId: workspace.id, projectId: project.id,
      type: "PROJECT_DELETED", entityId: project.id, version: 1, timestamp: new Date(seq).toISOString(),
    });
    res.status(204).end();
  })
);

// People & Capacity
projectRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/members",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    const includeCapacity = canPerform(req.effectiveRole!, "CAPACITY_VIEW_DETAILED");

    const [pMembers, projectIssues] = await Promise.all([
      db
        .collection<ProjectMember>("projectMembers")
        .find({ projectId: project.id })
        .toArray(),
      db
        .collection<Issue>("issues")
        .find({ projectId: project.id, archivedAt: null })
        .toArray(),
    ]);

    const userIds = pMembers.map((m) => m.userId);
    const [users, caps] = await Promise.all([
      db.collection<User>("users").find({ id: { $in: userIds } }).toArray(),
      includeCapacity
        ? db
            .collection<CapacityWindow>("capacityWindows")
            .find({ workspaceId: ws.id, userId: { $in: userIds } })
            .toArray()
        : Promise.resolve([]),
    ]);

    const userMap = new Map(
      users.map((u) => [
        u.id,
        {
          id: u.id,
          email: u.email,
          name: u.name,
          initials: u.initials,
          avatarColor: u.avatarColor,
          active: u.active,
        },
      ])
    );
    const today = new Date().toISOString().slice(0, 10);
    const capMap = new Map(userIds.map((id) => [id, currentOrNextWindow(caps.filter((c) => c.userId === id), today)]));
    const openLeaves = getExecutableLeaves(projectIssues).filter((i) =>
      isOpenStatus(i.status)
    );

    const details: ProjectMemberDetail[] = pMembers
      .filter((m) => userMap.has(m.userId))
      .map((m) => {
        const user = userMap.get(m.userId)!;
        const cap = capMap.get(m.userId) ?? null;
        const userLeaves = openLeaves.filter((i) => i.assigneeId === m.userId);
        const committedPoints = userLeaves.reduce(
          (sum, i) => sum + (i.storyPoints ?? 0),
          0
        );
        const unestimatedCount = userLeaves.filter(
          (i) => i.storyPoints === null
        ).length;
        const usable = cap?.usablePoints ?? null;
        const remainingPoints =
          usable === null || unestimatedCount > 0
            ? null
            : usable - committedPoints;

        return {
          id: m.id,
          workspaceId: m.workspaceId,
          projectId: m.projectId,
          userId: m.userId,
          role: m.role,
          active: m.active,
          skillTags: m.skillTags,
          availabilityNotes: m.availabilityNotes,
          version: m.version,
          user,
          ...(includeCapacity
            ? {
                capacityWindow: cap,
                committedPoints,
                unestimatedCount,
                remainingPoints,
              }
            : {}),
        };
      });

    res.status(200).json({ data: details });
  })
);

projectRouter.patch(
  "/workspaces/:workspaceKey/projects/:projectKey/members/:userId",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const project = req.projectDoc!;
    if (!project.active || project.archivedAt) {
      throw new WorkspaceApiError({
        status: 422,
        code: "ARCHIVED_READONLY",
        message: "Archived projects are read-only.",
      });
    }
    if (!canPerform(req.effectiveRole!, "PROJECT_MANAGE_MEMBERS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can edit roster entries.",
      });
    }

    const targetUserId = req.params.userId;
    const role = req.body?.role as ProjectRole | undefined;
    const active =
      typeof req.body?.active === "boolean" ? req.body.active : undefined;
    const skillTags = Array.isArray(req.body?.skillTags)
      ? Array.from(
          new Set(
            (req.body.skillTags as unknown[])
              .map((s) => String(s).trim().toLowerCase())
              .filter(Boolean)
          )
        )
      : undefined;
    const availabilityNotes =
      typeof req.body?.availabilityNotes === "string"
        ? req.body.availabilityNotes
        : undefined;

    await withTransaction(async (session, db) => {
      const pm = await db
        .collection<ProjectMember>("projectMembers")
        .findOne({ projectId: project.id, userId: targetUserId }, { session });
      if (!pm) {
        throw new WorkspaceApiError({
          status: 404,
          code: "NOT_FOUND",
          message: "Project member not found.",
        });
      }
      if (
        pm.role === "LEAD" &&
        ((role && role !== "LEAD") || active === false)
      ) {
        const leads = await db.collection("projectMembers").countDocuments(
          { projectId: project.id, role: "LEAD", active: true },
          { session }
        );
        if (leads <= 1) {
          throw new WorkspaceApiError({
            status: 422,
            code: "VALIDATION_ERROR",
            message: "Cannot demote or remove the last active Project Lead.",
          });
        }
      }
      const setPatch: Record<string, unknown> = {};
      if (role !== undefined) setPatch.role = role;
      if (active !== undefined) setPatch.active = active;
      if (skillTags !== undefined) setPatch.skillTags = skillTags;
      if (availabilityNotes !== undefined) {
        setPatch.availabilityNotes = availabilityNotes;
      }
      await db
        .collection("projectMembers")
        .updateOne(
          { projectId: project.id, userId: targetUserId },
          { $set: setPatch, $inc: { version: 1 } },
          { session }
        );
      await db
        .collection("projects")
        .updateOne(
          { id: project.id },
          { $inc: { contextVersion: 1 } },
          { session }
        );
    });

    const db = await getDb();
    const updated = await db
      .collection<ProjectMember>("projectMembers")
      .findOne({ projectId: project.id, userId: targetUserId });
    const user = await db.collection<User>("users").findOne({ id: targetUserId });
    res.status(200).json({ data: { ...updated, user } });
  })
);

projectRouter.put(
  "/workspaces/:workspaceKey/capacity/:userId",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const isLeadAnywhere =
      req.workspaceRole === "ADMIN" ||
      (await db.collection("projectMembers").countDocuments({
        workspaceId: ws.id,
        userId: req.authUser!.id,
        role: "LEAD",
        active: true,
      })) > 0;
    if (!isLeadAnywhere) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can edit planning-window capacity.",
      });
    }

    const parsed = UpsertCapacityInputSchema.safeParse(req.body);
    if (!parsed.success || parsed.data.windowEnd < parsed.data.windowStart) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid capacity window dates or points.",
      });
    }

    const targetUserId = req.params.userId;
    // Edit the same window when it exists, otherwise the one the People page shows.
    const windows = await db
      .collection<CapacityWindow>("capacityWindows")
      .find({ workspaceId: ws.id, userId: targetUserId })
      .toArray();
    const existing = windows.find((w) =>
      w.windowStart === parsed.data.windowStart && w.windowEnd === parsed.data.windowEnd
    ) ?? currentOrNextWindow(windows, new Date().toISOString().slice(0, 10));

    if (existing) {
      await db.collection("capacityWindows").updateOne(
        { id: existing.id },
        {
          $set: {
            windowStart: parsed.data.windowStart,
            windowEnd: parsed.data.windowEnd,
            usablePoints: parsed.data.usablePoints,
            availabilityPercent: parsed.data.availabilityPercent,
            timeOffSummary: parsed.data.timeOffSummary,
          },
          $inc: { version: 1 },
        }
      );
      const refreshed = await db
        .collection<CapacityWindow>("capacityWindows")
        .findOne({ id: existing.id });
      res.status(200).json({ data: refreshed });
      return;
    }

    const created: CapacityWindow = {
      id: makeId("cap"),
      workspaceId: ws.id,
      userId: targetUserId,
      windowStart: parsed.data.windowStart,
      windowEnd: parsed.data.windowEnd,
      usablePoints: parsed.data.usablePoints,
      availabilityPercent: parsed.data.availabilityPercent,
      timeOffSummary: parsed.data.timeOffSummary,
      version: 1,
    };
    await db.collection("capacityWindows").insertOne(created);
    res.status(201).json({ data: created });
  })
);
