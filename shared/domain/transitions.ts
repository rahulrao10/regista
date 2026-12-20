import type {
  EffectiveRole,
  IssueResolution,
  IssueStatus,
} from "../contracts/enums";
import type { Issue, IssueSummary } from "../contracts/dto";
import { canPerform } from "./permissions";

const ALLOWED_STANDARD_TRANSITIONS: Record<IssueStatus, readonly IssueStatus[]> = {
  TODO: ["IN_PROGRESS"],
  IN_PROGRESS: ["TODO", "IN_REVIEW"],
  IN_REVIEW: ["IN_PROGRESS", "DONE"],
  DONE: ["IN_PROGRESS", "CLOSED"],
  CLOSED: ["TODO"],
};

export interface TransitionCheckInput {
  issue: Issue;
  toStatus: IssueStatus;
  role: EffectiveRole;
  allProjectIssues: IssueSummary[];
  resolution?: IssueResolution | null;
  reason?: string;
}

export interface TransitionCheckResult {
  allowed: boolean;
  code?: "INVALID_TRANSITION" | "BLOCKED_ISSUE" | "FORBIDDEN" | "VALIDATION_ERROR";
  message?: string;
  nextResolution: IssueResolution | null;
}

export function toIssueSummary({ id, key, title, type, status, resolution, parentId, archivedAt }: Issue): IssueSummary {
  return { id, key, title, type, status, resolution, parentId, archivedAt };
}

export function getUnresolvedBlockers<T extends IssueSummary>(
  issue: Issue,
  allProjectIssues: T[]
): T[] {
  if (!issue.dependsOn.length) return [];
  const byId = new Map(allProjectIssues.map((item) => [item.id, item]));
  const unresolved: T[] = [];
  for (const depId of issue.dependsOn) {
    const dep = byId.get(depId);
    if (!dep || dep.archivedAt) {
      if (dep) unresolved.push(dep);
      continue;
    }
    const satisfied =
      (dep.status === "DONE" || dep.status === "CLOSED") &&
      dep.resolution === "COMPLETED";
    if (!satisfied) {
      unresolved.push(dep);
    }
  }
  return unresolved;
}

export function getOpenDescendants<T extends IssueSummary>(
  issueId: string,
  allProjectIssues: T[]
): T[] {
  const byParent = new Map<string, T[]>();
  for (const item of allProjectIssues) {
    if (item.archivedAt || !item.parentId) continue;
    const list = byParent.get(item.parentId) ?? [];
    list.push(item);
    byParent.set(item.parentId, list);
  }
  const open: T[] = [];
  const stack = [...(byParent.get(issueId) ?? [])];
  const visited = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    if (cur.status !== "DONE" && cur.status !== "CLOSED") {
      open.push(cur);
    }
    const children = byParent.get(cur.id);
    if (children) stack.push(...children);
  }
  return open;
}

export function validateStatusTransition(
  input: TransitionCheckInput
): TransitionCheckResult {
  const { issue, toStatus, role, allProjectIssues, resolution, reason } = input;
  const fromStatus = issue.status;

  if (fromStatus === toStatus) {
    return { allowed: true, nextResolution: issue.resolution };
  }

  if (!canPerform(role, "ISSUE_EDIT_STATUS")) {
    return {
      allowed: false,
      code: "FORBIDDEN",
      message: "Your role does not allow changing issue status.",
      nextResolution: issue.resolution,
    };
  }

  // Lead/Admin cancel from any nonterminal status to CLOSED with CANCELLED or DUPLICATE + reason
  const isCancelTransition =
    toStatus === "CLOSED" &&
    fromStatus !== "DONE" &&
    fromStatus !== "CLOSED" &&
    (resolution === "CANCELLED" || resolution === "DUPLICATE");

  if (isCancelTransition) {
    if (!canPerform(role, "ISSUE_CLOSE_OR_REOPEN_CLOSED")) {
      return {
        allowed: false,
        code: "FORBIDDEN",
        message: "Only a Project Lead or Admin can cancel an issue.",
        nextResolution: issue.resolution,
      };
    }
    if (!reason || !reason.trim()) {
      return {
        allowed: false,
        code: "VALIDATION_ERROR",
        message: "A reason is required to cancel or mark an issue as duplicate.",
        nextResolution: issue.resolution,
      };
    }
    const openChildren = getOpenDescendants(issue.id, allProjectIssues);
    if (openChildren.length > 0) {
      return {
        allowed: false,
        code: "INVALID_TRANSITION",
        message: `Cannot close while ${openChildren.length} descendant item(s) remain open.`,
        nextResolution: issue.resolution,
      };
    }
    return { allowed: true, nextResolution: resolution };
  }

  const allowedTargets = ALLOWED_STANDARD_TRANSITIONS[fromStatus];
  if (!allowedTargets.includes(toStatus)) {
    return {
      allowed: false,
      code: "INVALID_TRANSITION",
      message: `Cannot move directly from ${fromStatus.replace("_", " ")} to ${toStatus.replace("_", " ")}.`,
      nextResolution: issue.resolution,
    };
  }

  // Lead/Admin gate for closing DONE or reopening CLOSED
  if (fromStatus === "DONE" && toStatus === "CLOSED") {
    if (!canPerform(role, "ISSUE_CLOSE_OR_REOPEN_CLOSED")) {
      return {
        allowed: false,
        code: "FORBIDDEN",
        message: "Only a Project Lead or Admin can close a completed issue.",
        nextResolution: issue.resolution,
      };
    }
  }

  if (fromStatus === "CLOSED" && toStatus === "TODO") {
    if (!canPerform(role, "ISSUE_CLOSE_OR_REOPEN_CLOSED")) {
      return {
        allowed: false,
        code: "FORBIDDEN",
        message: "Only a Project Lead or Admin can reopen a closed issue.",
        nextResolution: issue.resolution,
      };
    }
    if (!reason || !reason.trim()) {
      return {
        allowed: false,
        code: "VALIDATION_ERROR",
        message: "A reopen reason is required when reopening a closed issue.",
        nextResolution: issue.resolution,
      };
    }
    return { allowed: true, nextResolution: null };
  }

  // Blocked check: cannot enter IN_PROGRESS, IN_REVIEW, or DONE while unresolved blockers exist
  if (
    toStatus === "IN_PROGRESS" ||
    toStatus === "IN_REVIEW" ||
    toStatus === "DONE"
  ) {
    const blockers = getUnresolvedBlockers(issue, allProjectIssues);
    if (blockers.length > 0) {
      const keys = blockers.map((b) => b.key).join(", ");
      return {
        allowed: false,
        code: "BLOCKED_ISSUE",
        message: `Blocked by unresolved dependency: ${keys}. Complete or unlink blockers first.`,
        nextResolution: issue.resolution,
      };
    }
  }

  // Open descendants block completion
  if (toStatus === "DONE" || toStatus === "CLOSED") {
    const openChildren = getOpenDescendants(issue.id, allProjectIssues);
    if (openChildren.length > 0) {
      return {
        allowed: false,
        code: "INVALID_TRANSITION",
        message: `Cannot complete while ${openChildren.length} child item(s) remain open.`,
        nextResolution: issue.resolution,
      };
    }
  }

  let nextResolution: IssueResolution | null = issue.resolution;
  if (toStatus === "DONE") {
    nextResolution = "COMPLETED";
  } else if (toStatus === "CLOSED") {
    nextResolution = issue.resolution ?? "COMPLETED";
  } else {
    // Reopening from DONE to IN_PROGRESS or moving to nonterminal clears resolution
    nextResolution = null;
  }

  return { allowed: true, nextResolution };
}

export function getAllowedNextStatuses(
  issue: Issue,
  role: EffectiveRole,
  allProjectIssues: IssueSummary[]
): Array<{ status: IssueStatus; allowed: boolean; reason?: string }> {
  const allStatuses: IssueStatus[] = [
    "TODO",
    "IN_PROGRESS",
    "IN_REVIEW",
    "DONE",
    "CLOSED",
  ];
  return allStatuses.map((status) => {
    if (status === issue.status) {
      return { status, allowed: true };
    }
    const check = validateStatusTransition({
      issue,
      toStatus: status,
      role,
      allProjectIssues,
      reason: status === "TODO" && issue.status === "CLOSED" ? "Reopen" : undefined,
    });
    return { status, allowed: check.allowed, reason: check.message };
  });
}
