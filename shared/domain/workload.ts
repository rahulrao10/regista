import type {
  ActivityEvent,
  CapacityWindow,
  EpicProgressRow,
  Issue,
  IssueSummary,
  OverviewMetrics,
  PlanRun,
  User,
  WorkloadRow,
} from "../contracts/dto";
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
} from "../contracts/enums";
import { getUnresolvedBlockers } from "./transitions";

/**
 * Executable leaves: non-archived, non-Epic issues that do NOT have active child subtasks.
 * Guarantees Epics and parent stories with subtasks are never double-counted (FR-032 / ADR-0004).
 */
export function getExecutableLeaves<T extends IssueSummary>(projectIssues: T[]): T[] {
  const active = projectIssues.filter((i) => !i.archivedAt);
  const parentIdsWithActiveChildren = new Set<string>();
  for (const item of active) {
    if (item.parentId) {
      parentIdsWithActiveChildren.add(item.parentId);
    }
  }
  return active.filter(
    (item) =>
      item.type !== "EPIC" && !parentIdsWithActiveChildren.has(item.id)
  );
}

export function isOpenStatus(status: Issue["status"]): boolean {
  return status !== "DONE" && status !== "CLOSED";
}

function addDaysDateOnly(dateOnly: string, days: number): string {
  const [y, m, d] = dateOnly.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function computeWorkloadRows(params: {
  projectIssues: Issue[];
  members: Array<{
    user: User;
    capacityWindow?: CapacityWindow | null;
  }>;
  includeCapacityDetails: boolean;
}): WorkloadRow[] {
  const { projectIssues, members, includeCapacityDetails } = params;
  const openLeaves = getExecutableLeaves(projectIssues).filter((i) =>
    isOpenStatus(i.status)
  );

  const byUser = new Map<
    string,
    { openLeafCount: number; estimatedPoints: number; unestimatedCount: number }
  >();
  const unassigned = { openLeafCount: 0, estimatedPoints: 0, unestimatedCount: 0 };

  for (const leaf of openLeaves) {
    if (!leaf.assigneeId) {
      unassigned.openLeafCount += 1;
      if (leaf.storyPoints === null) unassigned.unestimatedCount += 1;
      else unassigned.estimatedPoints += leaf.storyPoints;
      continue;
    }
    const bucket = byUser.get(leaf.assigneeId) ?? {
      openLeafCount: 0,
      estimatedPoints: 0,
      unestimatedCount: 0,
    };
    bucket.openLeafCount += 1;
    if (leaf.storyPoints === null) bucket.unestimatedCount += 1;
    else bucket.estimatedPoints += leaf.storyPoints;
    byUser.set(leaf.assigneeId, bucket);
  }

  const rows: WorkloadRow[] = members.map(({ user, capacityWindow }) => {
    const stats = byUser.get(user.id) ?? {
      openLeafCount: 0,
      estimatedPoints: 0,
      unestimatedCount: 0,
    };
    const usable = capacityWindow?.usablePoints ?? null;
    // Unknown capacity or any unestimated existing leaf => unknown residual (FR-032)
    const remaining =
      usable === null || stats.unestimatedCount > 0
        ? null
        : usable - stats.estimatedPoints;
    const capacityStatus: WorkloadRow["capacityStatus"] =
      usable === null || remaining === null
        ? "UNKNOWN"
        : remaining < 0
          ? "OVERLOADED"
          : "OK";

    return {
      userId: user.id,
      name: user.name,
      initials: user.initials,
      avatarColor: user.avatarColor,
      ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
      openLeafCount: stats.openLeafCount,
      estimatedPoints: stats.estimatedPoints,
      unestimatedCount: stats.unestimatedCount,
      ...(includeCapacityDetails
        ? {
            usableCapacity: usable,
            remainingCapacity: remaining,
            capacityStatus,
          }
        : {}),
    };
  });

  rows.push({
    userId: null,
    name: "Unassigned",
    initials: "—",
    avatarColor: "#64748B",
    openLeafCount: unassigned.openLeafCount,
    estimatedPoints: unassigned.estimatedPoints,
    unestimatedCount: unassigned.unestimatedCount,
    ...(includeCapacityDetails
      ? {
          usableCapacity: null,
          remainingCapacity: null,
          capacityStatus: "UNKNOWN" as const,
        }
      : {}),
  });

  return rows;
}

export function computeEpicProgress(projectIssues: Issue[]): EpicProgressRow[] {
  const active = projectIssues.filter((i) => !i.archivedAt);
  const epics = active.filter((i) => i.type === "EPIC");
  const leaves = getExecutableLeaves(active);
  const byId = new Map(active.map((i) => [i.id, i]));

  const rootEpicFor = (issue: Issue): string | null => {
    let cur: Issue | undefined = issue;
    const seen = new Set<string>();
    while (cur && cur.parentId && !seen.has(cur.id)) {
      seen.add(cur.id);
      const p = byId.get(cur.parentId);
      if (!p) return null;
      if (p.type === "EPIC") return p.id;
      cur = p;
    }
    return null;
  };

  const leavesByEpic = new Map<string, Issue[]>();
  for (const leaf of leaves) {
    const epicId = rootEpicFor(leaf);
    if (!epicId) continue;
    const list = leavesByEpic.get(epicId) ?? [];
    list.push(leaf);
    leavesByEpic.set(epicId, list);
  }

  return epics.map((epic) => {
    const desc = leavesByEpic.get(epic.id) ?? [];
    const cancelled = desc.filter(
      (i) =>
        i.status === "CLOSED" &&
        (i.resolution === "CANCELLED" || i.resolution === "DUPLICATE")
    );
    const activeSet = desc.filter((i) => !cancelled.includes(i));
    const completed = activeSet.filter(
      (i) =>
        (i.status === "DONE" || i.status === "CLOSED") &&
        i.resolution === "COMPLETED"
    );
    const inProgress = activeSet.filter(
      (i) => i.status === "IN_PROGRESS" || i.status === "IN_REVIEW"
    );
    const todo = activeSet.filter((i) => i.status === "TODO");
    const pct =
      activeSet.length === 0
        ? 0
        : Math.round((completed.length / activeSet.length) * 100);

    return {
      epicId: epic.id,
      epicKey: epic.key,
      epicTitle: epic.title,
      completedLeaves: completed.length,
      activeLeaves: activeSet.length,
      cancelledLeaves: cancelled.length,
      inProgressLeaves: inProgress.length,
      todoLeaves: todo.length,
      percentComplete: pct,
    };
  });
}

export function computeOverviewMetrics(params: {
  projectIssues: Issue[];
  activity: ActivityEvent[];
  members: Array<{ user: User; capacityWindow?: CapacityWindow | null }>;
  planRuns: PlanRun[];
  nowIso: string;
  includeCapacityDetails: boolean;
}): OverviewMetrics {
  const {
    projectIssues,
    activity,
    members,
    planRuns,
    nowIso,
    includeCapacityDetails,
  } = params;

  const inScope = projectIssues.filter((i) => !i.archivedAt);
  const nowMs = Date.parse(nowIso);
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const todayDateOnly = nowIso.slice(0, 10);
  const plus7DateOnly = addDaysDateOnly(todayDateOnly, 7);

  const createdLast7d = inScope.filter(
    (i) => Date.parse(i.createdAt) >= sevenDaysAgoMs
  ).length;

  const updatedIssueIds = new Set<string>();
  for (const ev of activity) {
    if (
      ev.issueId &&
      ev.action !== "ISSUE_CREATED" &&
      Date.parse(ev.createdAt) >= sevenDaysAgoMs
    ) {
      updatedIssueIds.add(ev.issueId);
    }
  }
  const updatedLast7d = inScope.filter((i) => updatedIssueIds.has(i.id)).length;

  const completedLast7d = inScope.filter(
    (i) =>
      (i.status === "DONE" || i.status === "CLOSED") &&
      i.resolution === "COMPLETED" &&
      i.completedAt !== null &&
      Date.parse(i.completedAt) >= sevenDaysAgoMs
  ).length;

  const dueNext7d = inScope.filter(
    (i) =>
      isOpenStatus(i.status) &&
      i.dueDate !== null &&
      i.dueDate >= todayDateOnly &&
      i.dueDate <= plus7DateOnly
  ).length;

  const overdueCount = inScope.filter(
    (i) =>
      isOpenStatus(i.status) &&
      i.dueDate !== null &&
      i.dueDate < todayDateOnly
  ).length;

  const total = inScope.length;
  const pct = (count: number) =>
    total === 0 ? 0 : Math.round((count / total) * 100);

  const statusDistribution = ISSUE_STATUSES.map((status) => {
    const count = inScope.filter((i) => i.status === status).length;
    return { status, count, percent: pct(count) };
  });

  const priorityDistribution = ISSUE_PRIORITIES.map((priority) => {
    const count = inScope.filter((i) => i.priority === priority).length;
    return { priority, count, percent: pct(count) };
  });

  const typeDistribution = ISSUE_TYPES.map((type) => {
    const count = inScope.filter((i) => i.type === type).length;
    return { type, count, percent: pct(count) };
  });

  const openLeaves = getExecutableLeaves(inScope).filter((i) =>
    isOpenStatus(i.status)
  );
  const unassignedLeafCount = openLeaves.filter((i) => !i.assigneeId).length;
  const unestimatedLeafCount = openLeaves.filter(
    (i) => i.storyPoints === null
  ).length;
  const blockedLeafCount = openLeaves.filter(
    (i) => getUnresolvedBlockers(i, inScope).length > 0
  ).length;

  const sortedRuns = [...planRuns].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  const latestRun = sortedRuns[0] ?? null;
  const pendingBlockersCount = latestRun
    ? latestRun.findings.filter(
        (f) => f.severity === "BLOCKER" && f.status === "OPEN"
      ).length
    : 0;

  const recentActivity = [...activity]
    .sort((a, b) => {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return diff !== 0 ? diff : b.eventId.localeCompare(a.eventId);
    })
    .slice(0, 20);

  return {
    windowReferenceDate: todayDateOnly,
    counters: {
      completedLast7d,
      updatedLast7d,
      createdLast7d,
      dueNext7d,
      overdueCount,
    },
    totalInScope: total,
    statusDistribution,
    priorityDistribution,
    typeDistribution,
    workload: computeWorkloadRows({
      projectIssues: inScope,
      members,
      includeCapacityDetails,
    }),
    epicProgress: computeEpicProgress(inScope),
    recentActivity,
    planningAttention: {
      latestRunId: latestRun?.id ?? null,
      latestRunStatus: latestRun?.status ?? null,
      latestRunTitle: latestRun?.title ?? null,
      pendingBlockersCount,
      unassignedLeafCount,
      blockedLeafCount,
      unestimatedLeafCount,
    },
  };
}
