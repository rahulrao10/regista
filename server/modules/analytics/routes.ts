import { Router } from "express";
import { ISSUE_PRIORITY_RANK, WorkspaceApiError } from "@shared/contracts";
import type {
  ActivityEvent,
  CapacityWindow,
  Issue,
  Notification,
  Project,
  ProjectMember,
  User,
} from "@shared/contracts";
import {
  canPerform,
  computeOverviewMetrics,
  currentOrNextWindow,
  getUnresolvedBlockers,
  isOpenStatus,
} from "@shared/domain";
import { getDb } from "../../db/client";
import {
  asyncHandler,
  requireProjectAccess,
  requireWorkspaceAccess,
} from "../../middleware";

export const analyticsRouter = Router();

function decorateIssue(issue: Issue, projectIssues: Issue[]): Issue {
  const blockers = getUnresolvedBlockers(issue, projectIssues);
  return {
    ...issue,
    isBlocked: blockers.length > 0,
    unresolvedBlockerKeys: blockers.map((b) => b.key),
  };
}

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
    const ws = req.workspaceDoc!;
    const userId = req.authUser!.id;
    const q = String(req.query.q || "").trim().toLowerCase();

    let activeProjects = await db
      .collection<Project>("projects")
      .find({ workspaceId: ws.id, active: true, archivedAt: null })
      .toArray();
    if (req.workspaceRole !== "ADMIN") {
      const memberships = await db
        .collection<ProjectMember>("projectMembers")
        .find({ workspaceId: ws.id, userId, active: true })
        .toArray();
      const allowedIds = new Set(memberships.map((m) => m.projectId));
      activeProjects = activeProjects.filter((p) => allowedIds.has(p.id));
    }

    const projectIds = activeProjects.map((p) => p.id);
    const allOpen = await db
      .collection<Issue>("issues")
      .find({ projectId: { $in: projectIds }, archivedAt: null })
      .toArray();

    const byProject = new Map<string, Issue[]>();
    for (const item of allOpen) {
      const list = byProject.get(item.projectId) ?? [];
      list.push(item);
      byProject.set(item.projectId, list);
    }

    const myOpen: Issue[] = [];
    for (const item of allOpen) {
      if (item.assigneeId !== userId || item.type === "EPIC" || !isOpenStatus(item.status)) {
        continue;
      }
      if (q && !item.title.toLowerCase().includes(q) && !item.key.toLowerCase().includes(q)) {
        continue;
      }
      myOpen.push(decorateIssue(item, byProject.get(item.projectId) ?? []));
    }

    const sorter = (a: Issue, b: Issue) => {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      const diff = ISSUE_PRIORITY_RANK[b.priority] - ISSUE_PRIORITY_RANK[a.priority];
      return diff !== 0 ? diff : a.key.localeCompare(b.key);
    };

    const blocked = myOpen.filter((i) => i.isBlocked).sort(sorter);
    const inProgress = myOpen
      .filter((i) => !i.isBlocked && (i.status === "IN_PROGRESS" || i.status === "IN_REVIEW"))
      .sort(sorter);
    const readyToStart = myOpen
      .filter((i) => !i.isBlocked && i.status === "TODO")
      .sort(sorter);

    const today = new Date().toISOString().slice(0, 10);
    const plus7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const dueSoon = myOpen.filter(
      (i) => i.dueDate !== null && i.dueDate >= today && i.dueDate <= plus7
    ).length;

    res.status(200).json({
      data: {
        readyToStart,
        inProgress,
        blocked,
        counts: {
          totalOpen: myOpen.length,
          readyToStart: readyToStart.length,
          inProgress: inProgress.length,
          blocked: blocked.length,
          dueSoon,
        },
      },
    });
  })
);

analyticsRouter.get(
  "/workspaces/:workspaceKey/search",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const q = String(req.query.q || "").trim().toLowerCase();

    let projects = await db
      .collection<Project>("projects")
      .find({ workspaceId: ws.id })
      .toArray();
    if (req.workspaceRole !== "ADMIN") {
      const memberships = await db
        .collection<ProjectMember>("projectMembers")
        .find({ workspaceId: ws.id, userId: req.authUser!.id, active: true })
        .toArray();
      const allowed = new Set(memberships.map((m) => m.projectId));
      projects = projects.filter((p) => allowed.has(p.id));
    }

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
