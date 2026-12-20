import { ISSUE_PRIORITY_RANK, type EffectiveRole, type IssueStatus } from "../contracts/enums";
import type { ActivityEvent, Issue, MyWorkGroup, MyWorkResponse, MyWorkWaiting, User } from "../contracts/dto";
import { getAllowedNextStatuses, getUnresolvedBlockers } from "./transitions";
import { isOpenStatus } from "./workload";

export function withBlockers(issue: Issue, projectIssues: Issue[]): Issue {
  const blockers = getUnresolvedBlockers(issue, projectIssues);
  return { ...issue, isBlocked: blockers.length > 0, unresolvedBlockerKeys: blockers.map(({ key }) => key) };
}

/** Earliest deadline first, undated last, then highest priority, then key. */
export function compareWork(a: Issue, b: Issue): number {
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  }
  return ISSUE_PRIORITY_RANK[b.priority] - ISSUE_PRIORITY_RANK[a.priority] || a.key.localeCompare(b.key, undefined, { numeric: true });
}

export function workGroup(issue: Pick<Issue, "isBlocked" | "status">): MyWorkGroup {
  if (issue.isBlocked) return "blocked";
  return issue.status === "TODO" ? "ready" : "active";
}

/** The calendar date somewhere, as YYYY-MM-DD. Deadlines are dates, so they are compared as text. */
export function dateIn(timeZone: string | null | undefined, at: string | Date): string {
  const options = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const format = (zone: string) => {
    const parts = new Intl.DateTimeFormat("en-US", { ...options, timeZone: zone }).formatToParts(new Date(at));
    const part = (type: string) => parts.find((item) => item.type === type)!.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
  try {
    return format(timeZone || "UTC");
  } catch {
    return format("UTC");
  }
}

/** Overdue, then due today. Everything else stays in its group. */
export function splitAttention(issues: Issue[], today: string): { attention: Issue[]; rest: Issue[] } {
  const urgent = (issue: Issue) => issue.dueDate !== null && issue.dueDate <= today;
  return { attention: issues.filter(urgent).sort(compareWork), rest: issues.filter((issue) => !urgent(issue)).sort(compareWork) };
}

/** "Waiting" totals. Unassigned work counts as an issue but not as a person. */
export function waitingTotals(waiting: MyWorkWaiting[], userId: string): { issues: number; people: number } {
  const dependents = waiting.flatMap((entry) => entry.dependents);
  return {
    issues: new Set(dependents.map(({ id }) => id)).size,
    people: new Set(dependents.flatMap(({ assignee }) => assignee && assignee.id !== userId ? [assignee.id] : [])).size,
  };
}

type Input = {
  userId: string;
  /** Unarchived issues in projects this person can open. Nothing else may be counted. */
  issues: Issue[];
  roleFor: (projectKey: string) => EffectiveRole | null;
  people: Map<string, Pick<User, "id" | "name" | "initials" | "avatarColor" | "avatarUrl">>;
  q?: string;
  nowIso: string;
  timezone?: string | null;
};

const ownedBy = (userId: string) => (issue: Issue) => issue.assigneeId === userId && issue.type !== "EPIC" && isOpenStatus(issue.status);

/** Open issues that directly depend on open issues assigned to this person. */
export function findDependents(userId: string, issues: Issue[]): Array<{ blocker: Issue; dependents: Issue[] }> {
  const owned = ownedBy(userId);
  const byBlocker = new Map<string, Issue[]>();
  for (const issue of issues) {
    if (!isOpenStatus(issue.status) || issue.archivedAt) continue;
    for (const id of new Set(issue.dependsOn)) byBlocker.set(id, [...(byBlocker.get(id) ?? []), issue]);
  }
  return issues.filter(owned).sort(compareWork).flatMap((blocker) => {
    const dependents = (byBlocker.get(blocker.id) ?? []).filter(({ projectId }) => projectId === blocker.projectId);
    return dependents.length ? [{ blocker, dependents: dependents.sort(compareWork) }] : [];
  });
}

export function buildMyWork({ userId, issues, roleFor, people, q, nowIso, timezone = null }: Input): MyWorkResponse {
  const byProject = new Map<string, Issue[]>();
  for (const issue of issues) byProject.set(issue.projectId, [...(byProject.get(issue.projectId) ?? []), issue]);

  const search = q?.trim().toLowerCase();
  const mine = issues
    .filter(ownedBy(userId))
    .filter(({ title, key }) => !search || title.toLowerCase().includes(search) || key.toLowerCase().includes(search))
    .map((issue) => withBlockers(issue, byProject.get(issue.projectId)!))
    .sort(compareWork);
  const group = (name: MyWorkGroup) => mine.filter((issue) => workGroup(issue) === name);
  const [inProgress, readyToStart, blocked] = [group("active"), group("ready"), group("blocked")];

  const nextStatuses: Record<string, IssueStatus[]> = {};
  for (const issue of mine) {
    const role = roleFor(issue.projectKey);
    nextStatuses[issue.id] = role
      ? getAllowedNextStatuses(issue, role, byProject.get(issue.projectId)!).filter(({ status, allowed }) => allowed && status !== issue.status).map(({ status }) => status)
      : [];
  }

  const today = dateIn(timezone, nowIso);
  const nextWeek = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  return {
    inProgress, readyToStart, blocked, nextStatuses, asOf: nowIso, timezone,
    counts: {
      totalOpen: mine.length, inProgress: inProgress.length, readyToStart: readyToStart.length, blocked: blocked.length,
      dueSoon: mine.filter(({ dueDate }) => dueDate !== null && dueDate >= today && dueDate <= nextWeek).length,
    },
    waiting: findDependents(userId, issues).map(({ blocker, dependents }) => ({
      blockerId: blocker.id, blockerKey: blocker.key, blockerTitle: blocker.title, projectKey: blocker.projectKey,
      dependents: dependents.map(({ id, key, title, status, assigneeId }) => {
        const person = assigneeId ? people.get(assigneeId) : undefined;
        return {
          id, key, title, status,
          assignee: person ? { id: person.id, name: person.name, initials: person.initials, avatarColor: person.avatarColor, ...(person.avatarUrl ? { avatarUrl: person.avatarUrl } : {}) } : null,
        };
      }),
    })),
  };
}

export const RECENT_CHANGES = 5;

/** Newest first, each committed event once. */
export function recentChanges(events: ActivityEvent[]): ActivityEvent[] {
  const unique = new Map(events.map((event) => [event.eventId, event]));
  return [...unique.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.eventId.localeCompare(a.eventId))
    .slice(0, RECENT_CHANGES);
}
