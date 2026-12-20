import type { DraftPlanItem, PlanAllocationMemberRow } from "../contracts/dto";
import { ISSUE_PRIORITY_RANK, UNASSIGNED_REASON_LABELS, type UnassignedReasonCode } from "../contracts/enums";
import type { PlanCard, TeamCandidate } from "../contracts/conversation";
import { validateDraftDag } from "./hierarchy";

export type EvaluatedPlan = {
  items: DraftPlanItem[];
  ledger: PlanAllocationMemberRow[];
  warnings: Array<{ id: string; message: string }>;
  blockingErrors: string[];
};

export function planLeaves(items: DraftPlanItem[]): DraftPlanItem[] {
  const parents = new Set(items.map(({ parentTempId }) => parentTempId));
  return items.filter(({ type, tempId }) => type !== "EPIC" && !parents.has(tempId));
}

export function summarizePlan(items: DraftPlanItem[], revision: number): PlanCard {
  const leaves = planLeaves(items);
  return {
    kind: "plan", revision,
    epics: items.filter(({ type }) => type === "EPIC").length,
    tasks: leaves.length,
    points: leaves.reduce((sum, { storyPoints }) => sum + (storyPoints ?? 0), 0),
    unassigned: leaves.filter(({ assigneeId }) => !assigneeId).length,
  };
}

/** Remove an item and everything below it, along with links to what was removed. */
export function removePlanItems(items: DraftPlanItem[], tempIds: string[]): DraftPlanItem[] {
  const removed = new Set(tempIds);
  for (let size = -1; size !== removed.size;) {
    size = removed.size;
    for (const { tempId, parentTempId } of items) if (parentTempId && removed.has(parentTempId)) removed.add(tempId);
  }
  return items.filter(({ tempId }) => !removed.has(tempId))
    .map((item) => ({ ...item, dependsOnTempIds: item.dependsOnTempIds.filter((id) => !removed.has(id)) }));
}

const normalize = (skill: string) => skill.trim().toLowerCase();

/** Prerequisites first, then priority, then the order in the plan. */
function allocationOrder(leaves: DraftPlanItem[]): DraftPlanItem[] {
  const pending = [...leaves];
  const ids = new Set(leaves.map(({ tempId }) => tempId));
  const placed = new Set<string>();
  const order: DraftPlanItem[] = [];
  while (pending.length) {
    const ready = pending.filter(({ dependsOnTempIds }) => dependsOnTempIds.every((id) => !ids.has(id) || placed.has(id)));
    const next = (ready.length ? ready : pending)
      .reduce((best, item) => ISSUE_PRIORITY_RANK[item.priority] > ISSUE_PRIORITY_RANK[best.priority] ? item : best);
    pending.splice(pending.indexOf(next), 1);
    placed.add(next.tempId);
    order.push(next);
  }
  return order;
}

/**
 * Validates a proposal and assigns its tasks. Pure and deterministic, so publishing can
 * run it again and detect whether the team or its workload changed since review.
 * An item with an overrideReason keeps the person a lead chose.
 */
export function evaluatePlan(input: DraftPlanItem[], team: TeamCandidate[]): EvaluatedPlan {
  const leafIds = new Set(planLeaves(input).map(({ tempId }) => tempId));
  const items: DraftPlanItem[] = input.map((item) => leafIds.has(item.tempId)
    ? { ...item, requiredSkills: [...new Set(item.requiredSkills.map(normalize).filter(Boolean))] }
    // Containers never carry points or an owner, so work is not counted twice.
    : { ...item, storyPoints: null, assigneeId: null, assignmentReason: null, unassignedReason: null, overrideReason: null, alternativeAssigneeIds: [] });
  const leaves = items.filter(({ tempId }) => leafIds.has(tempId));
  const byId = new Map(items.map((item) => [item.tempId, item]));

  const blockingErrors = validateDraftDag(items).length
    ? ["Some tasks have a circular or missing link. Ask Reggie to fix the dependencies."] : [];
  if (!leaves.length) blockingErrors.push("The plan has no tasks yet.");
  if (leaves.some(({ dependsOnTempIds }) => dependsOnTempIds.some((id) => byId.get(id)?.type === "EPIC"))) {
    blockingErrors.push("A task can't depend on an epic. Link it to a task instead.");
  }

  const proposed = new Map(team.map(({ userId }) => [userId, 0]));
  const remaining = (person: TeamCandidate) =>
    person.remainingPoints === null ? null : person.remainingPoints - (proposed.get(person.userId) ?? 0);
  const reserve = (userId: string, points: number) => proposed.set(userId, (proposed.get(userId) ?? 0) + points);

  for (const item of leaves) {
    item.alternativeAssigneeIds = [];
    item.unassignedReason = null;
    if (!item.overrideReason) {
      item.assigneeId = null;
      item.assignmentReason = null;
    } else if (item.assigneeId) {
      if (!team.some(({ userId }) => userId === item.assigneeId)) {
        blockingErrors.push(`The person chosen for “${item.title}” is no longer on the project.`);
      }
      item.assignmentReason = item.overrideReason;
      reserve(item.assigneeId, item.storyPoints ?? 0);
    } else {
      item.assignmentReason = null;
    }
  }

  for (const item of allocationOrder(leaves)) {
    if (item.overrideReason) continue;
    const skilled = team.filter(({ skills }) => {
      const declared = new Set(skills.map(normalize));
      return item.requiredSkills.every((skill) => declared.has(skill));
    });
    const points = item.storyPoints;
    const known = skilled.filter((person) => remaining(person) !== null);
    const feasible = points === null ? [] : known
      .filter((person) => (remaining(person) ?? 0) >= points)
      .sort((a, b) => (remaining(b) ?? 0) - (remaining(a) ?? 0) || a.userId.localeCompare(b.userId));
    const chosen = feasible[0];
    if (chosen && points !== null) {
      reserve(chosen.userId, points);
      item.assigneeId = chosen.userId;
      item.alternativeAssigneeIds = feasible.slice(1).map(({ userId }) => userId);
      item.assignmentReason = `${item.requiredSkills.length ? `Matches ${item.requiredSkills.join(", ")}` : "Available"} · ${remaining(chosen)} pts left`;
      continue;
    }
    const reason: UnassignedReasonCode = !team.length ? "NO_ELIGIBLE_MEMBER"
      : !skilled.length ? "MISSING_SKILL"
      : points === null ? "UNKNOWN_ESTIMATE"
      : !known.length ? "UNKNOWN_CAPACITY" : "INSUFFICIENT_CAPACITY";
    item.unassignedReason = reason;
  }

  const ledger: PlanAllocationMemberRow[] = team.map((person) => {
    const residual = remaining(person);
    return {
      userId: person.userId, userName: person.name, initials: person.initials, avatarColor: person.avatarColor, ...(person.avatarUrl ? { avatarUrl: person.avatarUrl } : {}),
      skills: person.skills, usableCapacity: person.usablePoints, baselineCommittedPoints: person.committedPoints,
      proposedPoints: proposed.get(person.userId) ?? 0, residualPoints: residual,
      unestimatedBaselineCount: person.unestimatedCount, overloaded: residual !== null && residual < 0,
    };
  });

  const warnings: EvaluatedPlan["warnings"] = [];
  const count = (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`;
  const byReason = new Map<UnassignedReasonCode, number>();
  for (const { unassignedReason } of leaves) {
    if (unassignedReason) byReason.set(unassignedReason, (byReason.get(unassignedReason) ?? 0) + 1);
  }
  for (const [reason, total] of byReason) {
    warnings.push({ id: `unassigned:${reason}:${total}`, message: `${count(total)} unassigned: ${UNASSIGNED_REASON_LABELS[reason].toLowerCase()}.` });
  }
  for (const row of ledger) {
    if (row.overloaded) warnings.push({ id: `overloaded:${row.userId}:${row.residualPoints}`, message: `${row.userName} would be ${-(row.residualPoints ?? 0)} points over capacity.` });
    else if (row.residualPoints === null && row.proposedPoints > 0) warnings.push({ id: `unknown:${row.userId}`, message: `${row.userName} has work in this plan, but their capacity isn't known.` });
  }
  const large = leaves.filter(({ storyPoints }) => (storyPoints ?? 0) > 13).length;
  if (large) warnings.push({ id: `large:${large}`, message: `${count(large)} over 13 points. Consider splitting.` });

  return { items, ledger, warnings, blockingErrors };
}
