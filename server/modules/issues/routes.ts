import { Router } from "express";
import {
  CreateIssueInputSchema,
  ISSUE_PRIORITY_RANK,
  MoveIssueInputSchema,
  UpdateIssueInputSchema,
  WorkspaceApiError,
} from "@shared/contracts";
import type {
  ActivityEvent,
  Comment,
  Issue,
  IssuePriority,
  IssueStatus,
  IssueType,
  Project,
  User,
} from "@shared/contracts";
import {
  canPerform,
  getUnresolvedBlockers,
  isOpenStatus,
  validateDependencies,
  validateParentAssignment,
  validateStatusTransition,
} from "@shared/domain";
import { getDb, withTransaction } from "../../db/client";
import { makeId, sanitizeText } from "../../lib/crypto";
import { appendActivityAndOutbox, sseBus, type OutboxRecord } from "../../lib/outbox";
import {
  asyncHandler,
  requireProjectAccess,
  requireWorkspaceAccess,
} from "../../middleware";

export const issuesRouter = Router();

function ensureMutable(project: Project): void {
  if (!project.active || project.archivedAt) {
    throw new WorkspaceApiError({
      status: 422,
      code: "ARCHIVED_READONLY",
      message: "Archived projects are read-only.",
    });
  }
}

function decorate(issue: Issue, projectIssues: Issue[]): Issue {
  const blockers = getUnresolvedBlockers(issue, projectIssues);
  return {
    ...issue,
    isBlocked: blockers.length > 0,
    unresolvedBlockerKeys: blockers.map((b) => b.key),
  };
}

function parseListQuery(q: Record<string, unknown>) {
  const asArray = (val: unknown): string[] => {
    if (!val) return [];
    return Array.isArray(val) ? val.map(String) : [String(val)];
  };
  return {
    q: q.q ? String(q.q).trim().toLowerCase() : "",
    assigneeIds: asArray(q.assigneeIds),
    statuses: asArray(q.statuses) as IssueStatus[],
    priorities: asArray(q.priorities) as IssuePriority[],
    types: asArray(q.types) as IssueType[],
    parentId: q.parentId ? String(q.parentId) : undefined,
    blocked: q.blocked === "true",
    overdue: q.overdue === "true",
    planRunId: q.planRunId ? String(q.planRunId) : undefined,
    includeArchived: q.includeArchived === "true",
    includeEpics: q.includeEpics !== "false",
    sort: q.sort ? String(q.sort) : "rank",
    sortDir: q.sortDir === "desc" ? "desc" : "asc",
    page: Math.max(1, Number(q.page || 1)),
    pageSize: Math.min(100, Math.max(10, Number(q.pageSize || 50))),
  };
}

issuesRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/issues",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const project = req.projectDoc!;
    const f = parseListQuery(req.query as Record<string, unknown>);

    const allProjectIssues = await db
      .collection<Issue>("issues")
      .find({ projectId: project.id })
      .toArray();
    const decoratedAll = allProjectIssues.map((i) => decorate(i, allProjectIssues));
    const byId = new Map(decoratedAll.map((i) => [i.id, i]));
    const today = new Date().toISOString().slice(0, 10);

    let matched = decoratedAll.filter((issue) => {
      if (!f.includeArchived && issue.archivedAt) return false;
      if (!f.includeEpics && issue.type === "EPIC") return false;
      if (f.q) {
        const hit =
          issue.key.toLowerCase().includes(f.q) ||
          issue.title.toLowerCase().includes(f.q) ||
          issue.description.toLowerCase().includes(f.q);
        if (!hit) return false;
      }
      if (f.assigneeIds.length) {
        const wantsUnassigned = f.assigneeIds.includes("__UNASSIGNED__");
        const hit =
          (wantsUnassigned && issue.assigneeId === null) ||
          (issue.assigneeId !== null && f.assigneeIds.includes(issue.assigneeId));
        if (!hit) return false;
      }
      if (f.statuses.length && !f.statuses.includes(issue.status)) return false;
      if (f.priorities.length && !f.priorities.includes(issue.priority)) return false;
      if (f.types.length && !f.types.includes(issue.type)) return false;
      if (f.parentId && issue.parentId !== f.parentId) return false;
      if (f.blocked && !issue.isBlocked) return false;
      if (
        f.overdue &&
        !(isOpenStatus(issue.status) && issue.dueDate && issue.dueDate < today)
      ) {
        return false;
      }
      if (f.planRunId && issue.provenance?.runId !== f.planRunId) return false;
      return true;
    });

    const dir = f.sortDir === "desc" ? -1 : 1;
    matched = [...matched].sort((a, b) => {
      let cmp = 0;
      switch (f.sort) {
        case "priority":
          cmp = ISSUE_PRIORITY_RANK[a.priority] - ISSUE_PRIORITY_RANK[b.priority];
          break;
        case "dueDate":
          cmp = (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99");
          break;
        case "updatedAt":
          cmp = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
          break;
        case "createdAt":
          cmp = Date.parse(a.createdAt) - Date.parse(b.createdAt);
          break;
        case "key":
          cmp = a.number - b.number;
          break;
        case "storyPoints":
          cmp = (a.storyPoints ?? -1) - (b.storyPoints ?? -1);
          break;
        default:
          cmp = a.rank - b.rank;
          break;
      }
      return cmp !== 0 ? cmp * dir : a.id.localeCompare(b.id);
    });

    const total = matched.length;
    const start = (f.page - 1) * f.pageSize;
    const pageItems = matched.slice(start, start + f.pageSize);

    const matchedIds = new Set(pageItems.map((i) => i.id));
    const ancestors = new Map<string, Issue>();
    for (const item of pageItems) {
      let pid = item.parentId;
      while (pid) {
        if (matchedIds.has(pid) || ancestors.has(pid)) break;
        const anc = byId.get(pid);
        if (!anc) break;
        ancestors.set(anc.id, anc);
        pid = anc.parentId;
      }
    }

    res.status(200).json({
      data: {
        items: pageItems,
        ancestorItems: Array.from(ancestors.values()),
        total,
        page: f.page,
        pageSize: f.pageSize,
      },
    });
  })
);

issuesRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueKey",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const project = req.projectDoc!;
    const keyParam = req.params.issueKey;

    const projectIssues = await db
      .collection<Issue>("issues")
      .find({ projectId: project.id })
      .toArray();
    const found = projectIssues.find(
      (i) => i.key.toUpperCase() === keyParam.toUpperCase() || i.id === keyParam
    );
    if (!found) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: `Issue '${keyParam}' not found.`,
      });
    }

    const [comments, activity, users] = await Promise.all([
      db
        .collection<Comment>("comments")
        .find({ issueId: found.id, deletedAt: null })
        .sort({ createdAt: 1 })
        .toArray(),
      db
        .collection<ActivityEvent>("activityEvents")
        .find({ issueId: found.id })
        .sort({ createdAt: -1 })
        .toArray(),
      db
        .collection<User>("users")
        .find({
          id: {
            $in: [found.reporterId, ...(found.assigneeId ? [found.assigneeId] : [])],
          },
        })
        .toArray(),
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

    const parent = found.parentId
      ? projectIssues.find((i) => i.id === found.parentId) ?? null
      : null;
    const children = projectIssues
      .filter((i) => i.parentId === found.id && !i.archivedAt)
      .map((c) => decorate(c, projectIssues));
    const blockers = found.dependsOn
      .map((id) => projectIssues.find((i) => i.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((b) => decorate(b, projectIssues));
    const dependents = projectIssues
      .filter((i) => i.dependsOn.includes(found.id) && !i.archivedAt)
      .map((d) => decorate(d, projectIssues));

    res.status(200).json({
      data: {
        issue: decorate(found, projectIssues),
        parent: parent ? decorate(parent, projectIssues) : null,
        children,
        blockers,
        dependents,
        comments,
        activity,
        assignee: found.assigneeId ? userMap.get(found.assigneeId) ?? null : null,
        reporter: userMap.get(found.reporterId) ?? req.authUser!,
      },
    });
  })
);

issuesRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/issues",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);
    if (!canPerform(req.effectiveRole!, "ISSUE_CREATE")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Viewers cannot create issues.",
      });
    }

    const parsed = CreateIssueInputSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const err of parsed.error.issues) {
        fieldErrors[err.path.join(".")] = err.message;
      }
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid issue fields.",
        fieldErrors,
      });
    }
    const data = parsed.data;
    if (data.startDate && data.dueDate && data.dueDate < data.startDate) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Due date must be on or after start date.",
        fieldErrors: { dueDate: "Due date cannot be earlier than start date." },
      });
    }

    const idempotencyKey = (req.headers["idempotency-key"] as string | undefined)?.trim();
    let committedOutbox: OutboxRecord | null = null;

    const created = await withTransaction(async (session, db) => {
      if (idempotencyKey) {
        const existingIdem = await db.collection("idempotencyKeys").findOne(
          { workspaceId: ws.id, key: idempotencyKey },
          { session }
        );
        if (existingIdem) {
          return existingIdem.response as Issue;
        }
      }

      if (data.assigneeId) {
        const eligible = await db.collection("projectMembers").findOne(
          {
            projectId: project.id,
            userId: data.assigneeId,
            active: true,
            role: { $ne: "VIEWER" },
          },
          { session }
        );
        if (!eligible) {
          throw new WorkspaceApiError({
            status: 422,
            code: "VALIDATION_ERROR",
            message: "Assignee must be an active eligible project member.",
          });
        }
      }

      const projectIssues = await db
        .collection<Issue>("issues")
        .find({ projectId: project.id }, { session })
        .toArray();
      const newId = makeId("iss");

      const parentCheck = validateParentAssignment(
        newId,
        data.type,
        data.parentId,
        project.id,
        projectIssues
      );
      if (!parentCheck.valid) {
        throw new WorkspaceApiError({
          status: 422,
          code: parentCheck.code ?? "INVALID_HIERARCHY",
          message: parentCheck.message ?? "Invalid parent assignment.",
        });
      }
      const depCheck = validateDependencies(
        newId,
        data.dependsOn,
        project.id,
        projectIssues
      );
      if (!depCheck.valid) {
        throw new WorkspaceApiError({
          status: 422,
          code: depCheck.code ?? "CYCLE_DETECTED",
          message: depCheck.message ?? "Invalid dependency link.",
        });
      }

      const updatedProject = await db
        .collection<Project>("projects")
        .findOneAndUpdate(
          { id: project.id },
          { $inc: { seq: 1, contextVersion: 1 } },
          { returnDocument: "after", session }
        );
      const nextNum = updatedProject!.seq;
      const maxRank = projectIssues
        .filter((i) => i.status === "TODO")
        .reduce((m, i) => Math.max(m, i.rank), 0);
      const now = new Date().toISOString();

      const issue: Issue = {
        id: newId,
        workspaceId: ws.id,
        projectId: project.id,
        projectKey: project.key,
        key: `${project.key}-${nextNum}`,
        number: nextNum,
        title: data.title,
        description: sanitizeText(data.description),
        type: data.type,
        status: "TODO",
        priority: data.priority,
        storyPoints: data.storyPoints,
        assigneeId: data.assigneeId,
        reporterId: req.authUser!.id,
        parentId: data.parentId,
        dependsOn: Array.from(new Set(data.dependsOn)),
        acceptanceCriteria: data.acceptanceCriteria,
        labels: data.labels,
        requiredSkills: data.requiredSkills,
        startDate: data.startDate,
        dueDate: data.dueDate,
        resolution: null,
        rank: maxRank + 100,
        version: 1,
        provenance: {
          kind: "MANUAL",
          runId: null,
          revisionId: null,
          draftItemId: null,
          requirementRefs: [],
        },
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        closedAt: null,
        archivedAt: null,
      };

      await db.collection("issues").insertOne(issue, { session });
      if (issue.dependsOn.length > 0) {
        await db.collection("issueDependencies").insertMany(
          issue.dependsOn.map((blockerId) => ({
            workspaceId: ws.id,
            projectId: project.id,
            blockerId,
            dependentId: issue.id,
          })),
          { session }
        );
      }

      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: issue.title,
          action: "ISSUE_CREATED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          diffs: [
            { field: "title", before: null, after: issue.title },
            { field: "priority", before: null, after: issue.priority },
          ],
        },
        outboxType: "ISSUE_CREATED",
        entityId: issue.id,
        entityVersion: issue.version,
        ...(issue.assigneeId
          ? {
              notify: {
                recipientId: issue.assigneeId,
                type: "ASSIGNED",
                title: `Assigned ${issue.key}: ${issue.title}`,
                body: `Priority ${issue.priority}`,
                targetUrl: `/w/${ws.key}/p/${project.key}/issues/${issue.key}`,
              },
            }
          : {}),
      });
      committedOutbox = outbox;

      const decorated = decorate(issue, [...projectIssues, issue]);
      if (idempotencyKey) {
        await db.collection("idempotencyKeys").insertOne(
          {
            workspaceId: ws.id,
            key: idempotencyKey,
            response: decorated,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
          { session }
        );
      }
      return decorated;
    });

    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(201).json({ data: created });
  })
);

issuesRouter.patch(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);

    const parsed = UpdateIssueInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid issue update payload.",
      });
    }
    const data = parsed.data;
    const planningTouched =
      data.priority !== undefined ||
      data.storyPoints !== undefined ||
      data.assigneeId !== undefined ||
      data.parentId !== undefined ||
      data.type !== undefined;

    if (planningTouched && !canPerform(req.effectiveRole!, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can update planning fields.",
      });
    }
    if (!canPerform(req.effectiveRole!, "ISSUE_EDIT_CONTENT")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Viewers cannot edit issues.",
      });
    }

    let committedOutbox: OutboxRecord | null = null;
    const updated = await withTransaction(async (session, db) => {
      const projectIssues = await db
        .collection<Issue>("issues")
        .find({ projectId: project.id }, { session })
        .toArray();
      const issue = projectIssues.find(
        (i) => i.id === req.params.issueId || i.key === req.params.issueId
      );
      if (!issue) {
        throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
      }
      if (issue.archivedAt) {
        throw new WorkspaceApiError({
          status: 422,
          code: "ARCHIVED_READONLY",
          message: "Restore archived issue before editing.",
        });
      }
      if (issue.version !== data.expectedVersion) {
        throw new WorkspaceApiError({
          status: 409,
          code: "VERSION_CONFLICT",
          message: "Issue was modified in another session. Reload to resolve conflicts.",
          details: { currentVersion: issue.version },
        });
      }

      const nextStart = data.startDate !== undefined ? data.startDate : issue.startDate;
      const nextDue = data.dueDate !== undefined ? data.dueDate : issue.dueDate;
      if (nextStart && nextDue && nextDue < nextStart) {
        throw new WorkspaceApiError({
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Due date cannot precede start date.",
        });
      }

      if (data.assigneeId !== undefined && data.assigneeId !== null) {
        const eligible = await db.collection("projectMembers").findOne(
          {
            projectId: project.id,
            userId: data.assigneeId,
            active: true,
            role: { $ne: "VIEWER" },
          },
          { session }
        );
        if (!eligible) {
          throw new WorkspaceApiError({
            status: 422,
            code: "VALIDATION_ERROR",
            message: "Selected assignee is not an active eligible project member.",
          });
        }
      }

      const nextType = data.type ?? issue.type;
      const nextParent = data.parentId !== undefined ? data.parentId : issue.parentId;
      if (data.type !== undefined || data.parentId !== undefined) {
        const parentCheck = validateParentAssignment(
          issue.id,
          nextType,
          nextParent,
          project.id,
          projectIssues
        );
        if (!parentCheck.valid) {
          throw new WorkspaceApiError({
            status: 422,
            code: parentCheck.code ?? "INVALID_HIERARCHY",
            message: parentCheck.message ?? "Invalid hierarchy.",
          });
        }
      }

      let nextResolution = issue.resolution;
      if (data.status !== undefined && data.status !== issue.status) {
        const check = validateStatusTransition({
          issue,
          toStatus: data.status,
          role: req.effectiveRole!,
          allProjectIssues: projectIssues,
          resolution: data.resolution,
          reason: data.reason,
        });
        if (!check.allowed) {
          throw new WorkspaceApiError({
            status: check.code === "FORBIDDEN" ? 403 : 422,
            code: check.code ?? "INVALID_TRANSITION",
            message: check.message ?? "Status transition denied.",
          });
        }
        nextResolution = check.nextResolution;
      }

      const diffs: ActivityEvent["diffs"] = [];
      const track = (field: string, before: unknown, after: unknown) => {
        const b = before === null || before === undefined ? null : String(before);
        const a = after === null || after === undefined ? null : String(after);
        if (b !== a) diffs.push({ field, before: b, after: a });
      };

      const now = new Date().toISOString();
      const prevAssignee = issue.assigneeId;
      const patch: Partial<Issue> = { updatedAt: now, version: issue.version + 1 };

      if (data.title !== undefined) {
        track("title", issue.title, data.title);
        patch.title = data.title;
      }
      if (data.description !== undefined) {
        patch.description = sanitizeText(data.description);
        track("description", "previous", "updated");
      }
      if (data.type !== undefined) {
        track("type", issue.type, data.type);
        patch.type = data.type;
      }
      if (data.priority !== undefined) {
        track("priority", issue.priority, data.priority);
        patch.priority = data.priority;
      }
      if (data.storyPoints !== undefined) {
        track("storyPoints", issue.storyPoints, data.storyPoints);
        patch.storyPoints = data.storyPoints;
      }
      if (data.assigneeId !== undefined) {
        track("assigneeId", issue.assigneeId, data.assigneeId);
        patch.assigneeId = data.assigneeId;
      }
      if (data.parentId !== undefined) {
        track("parentId", issue.parentId, data.parentId);
        patch.parentId = data.parentId;
      }
      if (data.acceptanceCriteria !== undefined) patch.acceptanceCriteria = data.acceptanceCriteria;
      if (data.labels !== undefined) patch.labels = data.labels;
      if (data.requiredSkills !== undefined) patch.requiredSkills = data.requiredSkills;
      if (data.startDate !== undefined) patch.startDate = data.startDate;
      if (data.dueDate !== undefined) patch.dueDate = data.dueDate;
      if (data.status !== undefined && data.status !== issue.status) {
        track("status", issue.status, data.status);
        patch.status = data.status;
        patch.resolution = nextResolution;
        if (data.status === "DONE") {
          patch.completedAt = now;
          patch.closedAt = null;
        } else if (data.status === "CLOSED") {
          patch.closedAt = now;
        } else {
          patch.completedAt = null;
          patch.closedAt = null;
        }
      }

      const updRes = await db.collection("issues").updateOne(
        { id: issue.id, version: data.expectedVersion },
        { $set: patch },
        { session }
      );
      if (updRes.modifiedCount !== 1) {
        throw new WorkspaceApiError({
          status: 409,
          code: "VERSION_CONFLICT",
          message: "Concurrent update detected.",
        });
      }
      await db
        .collection("projects")
        .updateOne({ id: project.id }, { $inc: { contextVersion: 1 } }, { session });

      const merged: Issue = { ...issue, ...patch };
      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: merged.title,
          action: "ISSUE_UPDATED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          reason: data.reason ?? null,
          diffs,
        },
        outboxType: "ISSUE_UPDATED",
        entityId: issue.id,
        entityVersion: merged.version,
        ...(merged.assigneeId && merged.assigneeId !== prevAssignee
          ? {
              notify: {
                recipientId: merged.assigneeId,
                type: "ASSIGNED",
                title: `Assigned ${merged.key}: ${merged.title}`,
                body: `Priority ${merged.priority}`,
                targetUrl: `/w/${ws.key}/p/${project.key}/issues/${merged.key}`,
              },
            }
          : {}),
      });
      committedOutbox = outbox;
      return decorate(merged, projectIssues.map((x) => (x.id === merged.id ? merged : x)));
    });

    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(200).json({ data: updated });
  })
);

issuesRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/move",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);

    const parsed = MoveIssueInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Invalid move payload." });
    }
    const data = parsed.data;
    let committedOutbox: OutboxRecord | null = null;

    const moved = await withTransaction(async (session, db) => {
      const projectIssues = await db
        .collection<Issue>("issues")
        .find({ projectId: project.id }, { session })
        .toArray();
      const issue = projectIssues.find(
        (i) => i.id === req.params.issueId || i.key === req.params.issueId
      );
      if (!issue) {
        throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
      }
      if (issue.version !== data.expectedVersion) {
        throw new WorkspaceApiError({
          status: 409,
          code: "VERSION_CONFLICT",
          message: "Issue changed in another session.",
        });
      }
      const check = validateStatusTransition({
        issue,
        toStatus: data.toStatus,
        role: req.effectiveRole!,
        allProjectIssues: projectIssues,
        resolution: data.resolution,
        reason: data.reason,
      });
      if (!check.allowed) {
        throw new WorkspaceApiError({
          status: check.code === "FORBIDDEN" ? 403 : 422,
          code: check.code ?? "INVALID_TRANSITION",
          message: check.message ?? "Move denied.",
        });
      }

      const lane = projectIssues
        .filter((i) => i.status === data.toStatus && i.id !== issue.id && !i.archivedAt)
        .sort((a, b) => a.rank - b.rank);
      const before = data.beforeIssueId ? lane.find((i) => i.id === data.beforeIssueId) : undefined;
      const after = data.afterIssueId ? lane.find((i) => i.id === data.afterIssueId) : undefined;
      let nextRank = lane.reduce((m, i) => Math.max(m, i.rank), 0) + 100;
      if (before && after) nextRank = (before.rank + after.rank) / 2;
      else if (before) nextRank = before.rank + 50;
      else if (after) nextRank = after.rank - 50;

      const now = new Date().toISOString();
      const patch: Partial<Issue> = {
        status: data.toStatus,
        resolution: check.nextResolution,
        rank: nextRank,
        version: issue.version + 1,
        updatedAt: now,
        ...(data.toStatus === "DONE"
          ? { completedAt: now, closedAt: null }
          : data.toStatus === "CLOSED"
            ? { closedAt: now }
            : issue.status !== data.toStatus
              ? { completedAt: null, closedAt: null }
              : {}),
      };

      const updRes = await db.collection("issues").updateOne(
        { id: issue.id, version: data.expectedVersion },
        { $set: patch },
        { session }
      );
      if (updRes.modifiedCount !== 1) {
        throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Concurrent move detected." });
      }
      await db
        .collection("projects")
        .updateOne({ id: project.id }, { $inc: { contextVersion: 1 } }, { session });

      const merged: Issue = { ...issue, ...patch };
      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: issue.title,
          action: "ISSUE_MOVED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          reason: data.reason ?? null,
          diffs: [{ field: "status", before: issue.status, after: data.toStatus }],
        },
        outboxType: "ISSUE_MOVED",
        entityId: issue.id,
        entityVersion: merged.version,
      });
      committedOutbox = outbox;
      return decorate(merged, projectIssues.map((x) => (x.id === merged.id ? merged : x)));
    });

    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(200).json({ data: moved });
  })
);

issuesRouter.put(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/dependencies",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);
    if (!canPerform(req.effectiveRole!, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only Leads or Admins can edit dependencies." });
    }
    const dependsOn = Array.isArray(req.body?.dependsOn)
      ? Array.from(new Set((req.body.dependsOn as unknown[]).map(String)))
      : [];
    const expectedVersion = Number(req.body?.expectedVersion);

    let committedOutbox: OutboxRecord | null = null;
    const updated = await withTransaction(async (session, db) => {
      const projectIssues = await db
        .collection<Issue>("issues")
        .find({ projectId: project.id }, { session })
        .toArray();
      const issue = projectIssues.find(
        (i) => i.id === req.params.issueId || i.key === req.params.issueId
      );
      if (!issue) {
        throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
      }
      if (issue.version !== expectedVersion) {
        throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Stale issue version." });
      }
      const check = validateDependencies(issue.id, dependsOn, project.id, projectIssues);
      if (!check.valid) {
        throw new WorkspaceApiError({
          status: 422,
          code: check.code ?? "CYCLE_DETECTED",
          message: check.message ?? "Invalid dependency cycle.",
        });
      }

      const now = new Date().toISOString();
      await db.collection("issues").updateOne(
        { id: issue.id, version: expectedVersion },
        { $set: { dependsOn, updatedAt: now, version: issue.version + 1 } },
        { session }
      );
      await db
        .collection("issueDependencies")
        .deleteMany({ projectId: project.id, dependentId: issue.id }, { session });
      if (dependsOn.length > 0) {
        await db.collection("issueDependencies").insertMany(
          dependsOn.map((blockerId) => ({
            workspaceId: ws.id,
            projectId: project.id,
            blockerId,
            dependentId: issue.id,
          })),
          { session }
        );
      }
      await db
        .collection("projects")
        .updateOne({ id: project.id }, { $inc: { contextVersion: 1 } }, { session });

      const merged: Issue = { ...issue, dependsOn, version: issue.version + 1, updatedAt: now };
      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: issue.title,
          action: "DEPENDENCIES_UPDATED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          diffs: [{ field: "dependsOn", before: issue.dependsOn.join(", ") || null, after: dependsOn.join(", ") || null }],
        },
        outboxType: "ISSUE_UPDATED",
        entityId: issue.id,
        entityVersion: merged.version,
      });
      committedOutbox = outbox;
      return decorate(merged, projectIssues.map((x) => (x.id === merged.id ? merged : x)));
    });

    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(200).json({ data: updated });
  })
);

issuesRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/archive",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);
    if (!canPerform(req.effectiveRole!, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only Leads or Admins can archive issues." });
    }
    const expectedVersion = Number(req.body?.expectedVersion);
    let committedOutbox: OutboxRecord | null = null;

    const archived = await withTransaction(async (session, db) => {
      const issue = await db.collection<Issue>("issues").findOne(
        { projectId: project.id, $or: [{ id: req.params.issueId }, { key: req.params.issueId }] },
        { session }
      );
      if (!issue) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
      if (issue.version !== expectedVersion) {
        throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Stale issue version." });
      }
      const [activeChildren, activeDeps] = await Promise.all([
        db.collection("issues").countDocuments({ projectId: project.id, parentId: issue.id, archivedAt: null }, { session }),
        db.collection("issues").countDocuments({ projectId: project.id, dependsOn: issue.id, archivedAt: null }, { session }),
      ]);
      if (activeChildren > 0 || activeDeps > 0) {
        throw new WorkspaceApiError({
          status: 422,
          code: "INVALID_HIERARCHY",
          message: "Cannot archive issue with active child items or dependent blockers.",
        });
      }
      const now = new Date().toISOString();
      await db.collection("issues").updateOne(
        { id: issue.id, version: expectedVersion },
        { $set: { archivedAt: now, updatedAt: now, version: issue.version + 1 } },
        { session }
      );
      await db.collection("projects").updateOne({ id: project.id }, { $inc: { contextVersion: 1 } }, { session });

      const merged: Issue = { ...issue, archivedAt: now, updatedAt: now, version: issue.version + 1 };
      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: issue.title,
          action: "ISSUE_ARCHIVED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          diffs: [{ field: "archivedAt", before: null, after: now }],
        },
        outboxType: "ISSUE_ARCHIVED",
        entityId: issue.id,
        entityVersion: merged.version,
      });
      committedOutbox = outbox;
      return merged;
    });

    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(200).json({ data: archived });
  })
);

issuesRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/restore",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);
    if (!canPerform(req.effectiveRole!, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only Leads or Admins can restore issues." });
    }
    const expectedVersion = Number(req.body?.expectedVersion);
    let committedOutbox: OutboxRecord | null = null;

    const restored = await withTransaction(async (session, db) => {
      const issue = await db.collection<Issue>("issues").findOne(
        { projectId: project.id, $or: [{ id: req.params.issueId }, { key: req.params.issueId }] },
        { session }
      );
      if (!issue) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
      if (issue.version !== expectedVersion) {
        throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Stale issue version." });
      }
      const now = new Date().toISOString();
      await db.collection("issues").updateOne(
        { id: issue.id, version: expectedVersion },
        { $set: { archivedAt: null, updatedAt: now, version: issue.version + 1 } },
        { session }
      );
      await db.collection("projects").updateOne({ id: project.id }, { $inc: { contextVersion: 1 } }, { session });
      const merged: Issue = { ...issue, archivedAt: null, updatedAt: now, version: issue.version + 1 };
      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: issue.title,
          action: "ISSUE_RESTORED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          diffs: [{ field: "archivedAt", before: "archived", after: null }],
        },
        outboxType: "ISSUE_RESTORED",
        entityId: issue.id,
        entityVersion: merged.version,
      });
      committedOutbox = outbox;
      return merged;
    });

    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(200).json({ data: restored });
  })
);

issuesRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/comments",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    ensureMutable(project);
    if (!canPerform(req.effectiveRole!, "COMMENT_WRITE")) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Viewers cannot comment." });
    }
    const body = sanitizeText(String(req.body?.body || "").trim());
    if (!body) {
      throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Comment cannot be empty." });
    }
    let committedOutbox: OutboxRecord | null = null;
    const comment = await withTransaction(async (session, db) => {
      const issue = await db.collection<Issue>("issues").findOne(
        { projectId: project.id, $or: [{ id: req.params.issueId }, { key: req.params.issueId }] },
        { session }
      );
      if (!issue) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
      const now = new Date().toISOString();
      const doc: Comment = {
        id: makeId("cmt"),
        workspaceId: ws.id,
        projectId: project.id,
        issueId: issue.id,
        authorId: req.authUser!.id,
        authorName: req.authUser!.name,
        authorInitials: req.authUser!.initials,
        authorColor: req.authUser!.avatarColor,
        body,
        version: 1,
        editedAt: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await db.collection("comments").insertOne(doc, { session });
      const { outbox } = await appendActivityAndOutbox(db, session, {
        activity: {
          workspaceId: ws.id,
          projectId: project.id,
          projectKey: project.key,
          issueId: issue.id,
          issueKey: issue.key,
          issueTitle: issue.title,
          action: "COMMENT_ADDED",
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          diffs: [{ field: "comment", before: null, after: body.slice(0, 80) }],
        },
        outboxType: "COMMENT_ADDED",
        entityId: issue.id,
        entityVersion: issue.version,
      });
      committedOutbox = outbox;
      return doc;
    });
    if (committedOutbox) sseBus.emitCommitted(committedOutbox);
    res.status(201).json({ data: comment });
  })
);

issuesRouter.patch(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/comments/:commentId",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const project = req.projectDoc!;
    ensureMutable(project);
    const db = await getDb();
    const comment = await db.collection<Comment>("comments").findOne({
      id: req.params.commentId,
      projectId: project.id,
      deletedAt: null,
    });
    if (!comment) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Comment not found." });
    if (comment.authorId !== req.authUser!.id) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Only the author can edit this comment." });
    }
    const expectedVersion = Number(req.body?.expectedVersion || 1);
    if (comment.version !== expectedVersion) {
      throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Comment version conflict." });
    }
    const body = sanitizeText(String(req.body?.body || "").trim());
    if (!body) throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Comment cannot be empty." });
    const now = new Date().toISOString();
    await db.collection("comments").updateOne(
      { id: comment.id, version: expectedVersion },
      { $set: { body, editedAt: now, updatedAt: now, version: comment.version + 1 } }
    );
    res.status(200).json({
      data: { ...comment, body, editedAt: now, updatedAt: now, version: comment.version + 1 },
    });
  })
);

issuesRouter.delete(
  "/workspaces/:workspaceKey/projects/:projectKey/issues/:issueId/comments/:commentId",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const project = req.projectDoc!;
    ensureMutable(project);
    const db = await getDb();
    const comment = await db.collection<Comment>("comments").findOne({
      id: req.params.commentId,
      projectId: project.id,
      deletedAt: null,
    });
    if (!comment) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Comment not found." });
    const isAuthor = comment.authorId === req.authUser!.id;
    const canMod = canPerform(req.effectiveRole!, "COMMENT_MODERATE");
    if (!isAuthor && !canMod) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Cannot delete another member's comment." });
    }
    await db.collection("comments").updateOne(
      { id: comment.id },
      { $set: { deletedAt: new Date().toISOString() } }
    );
    res.status(204).end();
  })
);
