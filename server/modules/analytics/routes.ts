import { Router } from "express";
import { WorkspaceApiError } from "@shared/contracts";
import type {
  ActivityEvent,
  CapacityWindow,
  Issue,
  Notification,
  ProjectMember,
  User,
} from "@shared/contracts";
import {
  RECENT_CHANGES,
  buildMyWork,
  canPerform,
  computeOverviewMetrics,
  currentOrNextWindow,
  findDependents,
  recentChanges,
  resolveEffectiveRole,
} from "@shared/domain";
import { getDb } from "../../db/client";
import { accessibleProjects } from "../../lib/accessible-projects";
import {
  asyncHandler,
  requireProjectAccess,
  requireWorkspaceAccess,
} from "../../middleware";

export const analyticsRouter = Router();

analyticsRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/overview",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    const includeCapacityDetails = canPerform(
      req.effectiveRole!,
      "CAPACITY_VIEW_DETAILED"
    );

    const [projectIssues, projectActivity, pMembers] = await Promise.all([
      db.collection<Issue>("issues").find({ projectId: project.id }).toArray(),
      db
        .collection<ActivityEvent>("activityEvents")
        .find({ projectId: project.id })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      db
        .collection<ProjectMember>("projectMembers")
        .find({ projectId: project.id, active: true, role: { $ne: "VIEWER" } })
        .toArray(),
    ]);

    const userIds = pMembers.map((m) => m.userId);
    const [users, caps] = await Promise.all([
      db.collection<User>("users").find({ id: { $in: userIds } }).toArray(),
      db
        .collection<CapacityWindow>("capacityWindows")
        .find({ workspaceId: ws.id, userId: { $in: userIds } })
        .toArray(),
    ]);
    const userMap = new Map(users.map((u) => [u.id, u]));
    const today = new Date().toISOString().slice(0, 10);
    const capMap = new Map(userIds.map((id) => [id, currentOrNextWindow(caps.filter((c) => c.userId === id), today)]));

    const members = pMembers
      .filter((m) => userMap.has(m.userId))
      .map((m) => ({
        user: userMap.get(m.userId)!,
        capacityWindow: capMap.get(m.userId) ?? null,
      }));

    const metrics = computeOverviewMetrics({
      projectIssues,
      activity: projectActivity,
      members,
      planRuns: [],
      nowIso: new Date().toISOString(),
      includeCapacityDetails,
    });

    res.status(200).json({ data: metrics });
  })
);

analyticsRouter.get(
  "/workspaces/:workspaceKey/my-work",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const projects = await accessibleProjects(req);
    const projectIds = projects.map(({ id }) => id);
    const [issues, memberships, me] = await Promise.all([
      db.collection<Issue>("issues").find({ projectId: { $in: projectIds }, archivedAt: null }, { projection: { _id: 0 } }).toArray(),
      db.collection<ProjectMember>("projectMembers").find({ workspaceId: req.workspaceDoc!.id, userId, active: true }).toArray(),
      // "Today" follows the timezone the member chose.
      db.collection("users").findOne({ id: userId }, { projection: { _id: 0, timezone: 1 } }),
    ]);
    const waitingOn = findDependents(userId, issues).flatMap(({ dependents }) => dependents.flatMap(({ assigneeId }) => assigneeId ?? []));
    const people = waitingOn.length
      ? await db.collection<User>("users").find({ id: { $in: [...new Set(waitingOn)] } }, { projection: { _id: 0, id: 1, name: 1, initials: 1, avatarColor: 1, avatarUrl: 1 } }).toArray()
      : [];
    const projectRoles = new Map(memberships.map(({ projectId, role }) => [projectId, role]));
    const roles = new Map(projects.map(({ id, key }) => [key, resolveEffectiveRole(req.workspaceRole!, projectRoles.get(id) ?? null)]));
    res.status(200).json({
      data: buildMyWork({
        userId, issues, q: String(req.query.q || ""), nowIso: new Date().toISOString(), timezone: me?.timezone ?? null,
        roleFor: (projectKey) => roles.get(projectKey) ?? null,
        people: new Map(people.map((person) => [person.id, person])),
      }),
    });
  })
);

// Separate from the queue, so a problem here can't take My Work down.
analyticsRouter.get(
  "/workspaces/:workspaceKey/my-work/changes",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const projectIds = (await accessibleProjects(req)).map(({ id }) => id);
    const issues = await db.collection<Issue>("issues")
      .find({ projectId: { $in: projectIds }, assigneeId: req.authUser!.id, archivedAt: null }, { projection: { _id: 0, id: 1 } })
      .toArray();
    const events = await db.collection<ActivityEvent>("activityEvents")
      .find({ issueId: { $in: issues.map(({ id }) => id) } }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(RECENT_CHANGES * 4)
      .toArray();
    res.status(200).json({ data: recentChanges(events) });
  })
);

analyticsRouter.get(
  "/workspaces/:workspaceKey/search",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const q = String(req.query.q || "").trim().toLowerCase();
    const projects = await accessibleProjects(req, { includeArchived: true });

    const allowedProjectIds = projects.map((p) => p.id);
    const matchedProjects = projects.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.key.toLowerCase().includes(q)
    );

    const issues = await db
      .collection<Issue>("issues")
      .find({
        projectId: { $in: allowedProjectIds },
        archivedAt: null,
      })
      .limit(200)
      .toArray();

    const matchedIssues = issues
      .filter(
        (i) =>
          !q ||
          i.key.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q)
      )
      .slice(0, 20);

    res.status(200).json({
      data: { projects: matchedProjects, issues: matchedIssues },
    });
  })
);

analyticsRouter.get(
  "/workspaces/:workspaceKey/notifications",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const items = await db
      .collection<Notification>("notifications")
      .find({ workspaceId: ws.id, recipientId: req.authUser!.id })
      .sort({ createdAt: -1 })
      .limit(40)
      .toArray();
    res.status(200).json({ data: items });
  })
);

analyticsRouter.patch(
  "/workspaces/:workspaceKey/notifications/:notificationId",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const readAt = new Date().toISOString();
    const resUpd = await db.collection<Notification>("notifications").findOneAndUpdate(
      {
        id: req.params.notificationId,
        workspaceId: req.workspaceDoc!.id,
        recipientId: req.authUser!.id,
      },
      { $set: { readAt } },
      { returnDocument: "after" }
    );
    if (!resUpd) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Notification not found.",
      });
    }
    res.status(200).json({ data: resUpd });
  })
);
