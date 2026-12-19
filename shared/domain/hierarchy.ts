import type { Issue } from "../contracts/dto";
import type { IssueType } from "../contracts/enums";

export interface ValidationOutcome {
  valid: boolean;
  code?: "INVALID_HIERARCHY" | "CYCLE_DETECTED";
  message?: string;
}

export function canTypeHaveParent(
  childType: IssueType,
  parentType: IssueType | null
): ValidationOutcome {
  if (!parentType) {
    return { valid: true };
  }
  if (childType === "EPIC") {
    return {
      valid: false,
      code: "INVALID_HIERARCHY",
      message: "An Epic cannot have a parent issue.",
    };
  }
  if (parentType === "SUBTASK") {
    return {
      valid: false,
      code: "INVALID_HIERARCHY",
      message: "A Subtask cannot have child issues.",
    };
  }
  if (childType === "SUBTASK" && parentType === "EPIC") {
    return {
      valid: false,
      code: "INVALID_HIERARCHY",
      message: "A Subtask must belong to a Story, Task, Bug, or Feature (not directly to an Epic).",
    };
  }
  if (childType !== "SUBTASK" && parentType !== "EPIC") {
    return {
      valid: false,
      code: "INVALID_HIERARCHY",
      message: `${childType} items can only have an Epic as parent.`,
    };
  }
  return { valid: true };
}

export function validateParentAssignment(
  issueId: string,
  childType: IssueType,
  newParentId: string | null,
  projectId: string,
  allProjectIssues: Issue[]
): ValidationOutcome {
  if (!newParentId) return { valid: true };
  if (newParentId === issueId) {
    return {
      valid: false,
      code: "CYCLE_DETECTED",
      message: "An issue cannot be its own parent.",
    };
  }

  const byId = new Map(allProjectIssues.map((i) => [i.id, i]));
  const parent = byId.get(newParentId);
  if (!parent || parent.projectId !== projectId) {
    return {
      valid: false,
      code: "INVALID_HIERARCHY",
      message: "Parent issue must exist in the same project.",
    };
  }
  if (parent.archivedAt) {
    return {
      valid: false,
      code: "INVALID_HIERARCHY",
      message: "Cannot link to an archived parent issue.",
    };
  }

  const typeCheck = canTypeHaveParent(childType, parent.type);
  if (!typeCheck.valid) return typeCheck;

  // Walk upward to prevent hierarchy cycle
  let cursor: Issue | undefined = parent;
  const seen = new Set<string>([issueId]);
  while (cursor) {
    if (seen.has(cursor.id)) {
      return {
        valid: false,
        code: "CYCLE_DETECTED",
        message: "Parent assignment would create a hierarchy cycle.",
      };
    }
    seen.add(cursor.id);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }

  return { valid: true };
}

export function validateDependencies(
  issueId: string,
  newDependsOn: string[],
  projectId: string,
  allProjectIssues: Issue[]
): ValidationOutcome {
  const uniqueDeps = Array.from(new Set(newDependsOn));
  const byId = new Map(allProjectIssues.map((i) => [i.id, i]));

  for (const depId of uniqueDeps) {
    if (depId === issueId) {
      return {
        valid: false,
        code: "CYCLE_DETECTED",
        message: "An issue cannot depend on itself.",
      };
    }
    const target = byId.get(depId);
    if (!target || target.projectId !== projectId) {
      return {
        valid: false,
        code: "INVALID_HIERARCHY",
        message: "Dependencies must belong to the same project.",
      };
    }
    if (target.archivedAt) {
      return {
        valid: false,
        code: "INVALID_HIERARCHY",
        message: "Cannot depend on an archived issue.",
      };
    }
    if (target.type === "EPIC") {
      return {
        valid: false,
        code: "INVALID_HIERARCHY",
        message: "Dependencies must reference actionable issues, not Epics.",
      };
    }
  }

  // DFS from every proposed dependency to verify we never reach issueId
  const graph = new Map<string, string[]>();
  for (const item of allProjectIssues) {
    if (item.archivedAt) continue;
    graph.set(item.id, item.id === issueId ? uniqueDeps : item.dependsOn);
  }
  graph.set(issueId, uniqueDeps);

  const visited = new Set<string>();
  const stack = [...uniqueDeps];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === issueId) {
      return {
        valid: false,
        code: "CYCLE_DETECTED",
        message: "Dependency link would introduce a cycle.",
      };
    }
    if (visited.has(cur)) continue;
    visited.add(cur);
    const next = graph.get(cur);
    if (next) stack.push(...next);
  }

  return { valid: true };
}

export function validateDraftDag(
  items: Array<{ tempId: string; type: IssueType; parentTempId: string | null; dependsOnTempIds: string[] }>
): string[] {
  const errors: string[] = [];
  const byId = new Map<string, (typeof items)[number]>();
  for (const item of items) {
    if (byId.has(item.tempId)) {
      errors.push(`Duplicate draft item ID: ${item.tempId}`);
    }
    byId.set(item.tempId, item);
  }

  for (const item of items) {
    if (item.parentTempId) {
      const parent = byId.get(item.parentTempId);
      if (!parent) {
        errors.push(`Draft item ${item.tempId} references unknown parent ${item.parentTempId}.`);
      } else {
        const res = canTypeHaveParent(item.type, parent.type);
        if (!res.valid && res.message) errors.push(`${item.tempId}: ${res.message}`);
      }
    }
    for (const dep of item.dependsOnTempIds) {
      if (dep === item.tempId) {
        errors.push(`Draft item ${item.tempId} cannot depend on itself.`);
      } else if (!byId.has(dep)) {
        errors.push(`Draft item ${item.tempId} depends on unknown item ${dep}.`);
      }
    }
  }

  // Kahn's topological check for cycles
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const item of items) {
    inDegree.set(item.tempId, 0);
    adj.set(item.tempId, []);
  }
  for (const item of items) {
    for (const dep of item.dependsOnTempIds) {
      if (!byId.has(dep)) continue;
      adj.get(dep)!.push(item.tempId);
      inDegree.set(item.tempId, (inDegree.get(item.tempId) ?? 0) + 1);
    }
  }
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  let visitedCount = 0;
  while (queue.length) {
    const cur = queue.shift()!;
    visitedCount += 1;
    for (const nxt of adj.get(cur) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 1) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  if (visitedCount < items.length) {
    errors.push("Draft dependency graph contains a cycle.");
  }

  return errors;
}
