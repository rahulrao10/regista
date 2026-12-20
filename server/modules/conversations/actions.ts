import type { ClientSession, Db } from "mongodb";
import {
  WorkspaceApiError,
  type ActivityEvent, type CapacityWindow, type CardPart, type ConfirmProjectInput, type Issue, type Notification, type Project,
  type PublishConversationPlanInput, type SavePlanInput,
} from "@shared/contracts";
import { evaluatePlan, summarizePlan } from "@shared/domain";
import { withTransaction } from "../../db/client";
import { makeId, sanitizeText } from "../../lib/crypto";
import { sseBus, type OutboxRecord } from "../../lib/outbox";
import { createProject } from "../projects/create-project";
import { planningProject, type PlannerScope } from "./access";
import { addEvent, announce, assertIdle, conversations, findConversation, latestPlan, messages, plans, type ConversationDoc, type PlanDoc } from "./store";
import { loadTeam } from "./team";
import { newPlanRevision } from "./tools";

const now = () => new Date().toISOString();
const conflict = (message: string, code: "VERSION_CONFLICT" | "STALE_PLAN" = "VERSION_CONFLICT") =>
  new WorkspaceApiError({ status: 409, code, message });
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** These are user decisions. They are deliberately not available to the model. */

/** Create the project and its members from a confirmed setup card. Returns false if already done. */
export async function confirmProject(scope: PlannerScope, id: string, input: ConfirmProjectInput): Promise<boolean> {
  const created = await withTransaction(async (session, db) => {
    const conversation = await findConversation(db, scope, id, session);
    const message = await messages(db).findOne({ conversationId: id, parts: { $elemMatch: { type: "card", id: input.cardId } } }, { session });
    const part = message?.parts.find((entry): entry is CardPart => entry.type === "card" && entry.id === input.cardId);
    if (!message || part?.card.kind !== "project_setup") {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "That project setup is unavailable." });
    }
    if (conversation.projectId) {
      if (part.state === "RESOLVED") return false;
      throw conflict("This conversation already has a project.");
    }
    assertIdle(conversation);
    if (part.state !== "ACTIVE") throw conflict("Reggie has proposed a newer setup. Use the latest card.");

    const window = { start: input.windowStart, end: input.windowEnd };
    const { members } = await loadTeam(db, scope, null, window, session);
    const candidates = new Map(members.map((person) => [person.userId, person]));
    const chosen = new Map(input.team.map((entry) => [entry.userId, entry]));
    if ([...chosen.keys()].some((userId) => !candidates.has(userId))) {
      throw conflict("Someone on this team is no longer available. Ask Reggie to update the setup.");
    }
    // The person creating a project always leads it.
    chosen.set(scope.user.id, { ...chosen.get(scope.user.id), userId: scope.user.id, role: "LEAD" });

    const project = await createProject(db, session, {
      workspaceId: scope.workspace.id,
      data: { name: input.name, key: input.key, objective: input.objective, description: "", timezone: input.timezone, targetDate: input.targetDate },
      members: [...chosen.values()].map(({ userId, role }) => ({ userId, role, skillTags: (candidates.get(userId)?.skills ?? []).slice(0, 20) })),
    });
    for (const { userId, capacityPoints } of chosen.values()) {
      if (capacityPoints !== undefined) await saveCapacity(db, session, scope, userId, window, capacityPoints);
    }
    const card: CardPart["card"] = {
      ...part.card, name: input.name, key: input.key, objective: input.objective, targetDate: input.targetDate,
      windowStart: window.start, windowEnd: window.end, createdKey: project.key,
      team: part.card.team.map((person) => {
        const entry = chosen.get(person.userId);
        const points = entry?.capacityPoints;
        return {
          ...person, included: Boolean(entry), role: entry?.role ?? person.role,
          ...(points === undefined ? {} : {
            usablePoints: points, remainingPoints: person.unestimatedCount ? null : points - person.committedPoints,
          }),
        };
      }),
    };
    await messages(db).updateOne({ _id: message._id },
      { $set: { "parts.$[part].state": "RESOLVED", "parts.$[part].card": card } },
      { session, arrayFilters: [{ "part.id": part.id }] });
    await conversations(db).updateOne({ _id: id }, { $set: { projectId: project.id, title: project.name, window } }, { session });
    await addEvent(db, session, id, `Project ${project.key} created with ${plural(chosen.size, "person", "people")}`,
      [{ label: "Open project", href: `/w/${scope.workspace.key}/p/${project.key}/overview` }]);
    return true;
  });
  if (created) announce(id);
  return created;
}

async function saveCapacity(
  db: Db, session: ClientSession, scope: PlannerScope, userId: string, window: { start: string; end: string }, usablePoints: number,
): Promise<void> {
  const collection = db.collection<CapacityWindow>("capacityWindows");
  const key = { workspaceId: scope.workspace.id, userId, windowStart: window.start, windowEnd: window.end };
  const updated = await collection.updateOne(key, { $set: { usablePoints }, $inc: { version: 1 } }, { session });
  if (!updated.matchedCount) {
    await collection.insertOne({ id: makeId("cap"), ...key, usablePoints, availabilityPercent: 100, timeOffSummary: "", version: 1 }, { session });
  }
}

async function currentDraft(
  db: Db, session: ClientSession, scope: PlannerScope, id: string, revision: number,
): Promise<{ conversation: ConversationDoc; plan: PlanDoc; project: Project }> {
  const conversation = await findConversation(db, scope, id, session);
  const plan = await latestPlan(db, id, session);
  if (!conversation.projectId || !plan) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "There's no plan here yet." });
  if (plan.revision !== revision) throw conflict("The plan has changed since you opened it. Review the latest version.");
  const project = await planningProject(db, scope, { id: conversation.projectId }, { session, write: true });
  return { conversation, plan, project };
}

/** Save the user's edits as a new revision, and check skills and capacity again. */
export async function savePlan(scope: PlannerScope, id: string, input: SavePlanInput): Promise<void> {
  await withTransaction(async (session, db) => {
    const { conversation, plan, project } = await currentDraft(db, session, scope, id, input.revision);
    assertIdle(conversation);
    if (plan.publication) throw conflict("This plan's issues were already created. Edit them on the board.");
    const window = { start: input.windowStart, end: input.windowEnd };
    const previous = new Map(plan.items.map((item) => [item.tempId, item]));
    const items = input.items.map((item) => {
      const before = previous.get(item.tempId);
      const kept = before && before.assigneeId === item.assigneeId ? before.overrideReason : null;
      return {
        ...item,
        // Null lets Regista choose. Otherwise the user's choice is kept, in our words.
        overrideReason: !item.overrideReason ? null : kept ?? (item.assigneeId ? "Chosen by you" : "Left unassigned by you"),
      };
    });
    const { members } = await loadTeam(db, scope, project.id, window, session);
    const evaluated = evaluatePlan(items, members);
    if (evaluated.blockingErrors.length) {
      throw new WorkspaceApiError({ status: 422, code: "PLAN_INVALID", message: evaluated.blockingErrors[0] });
    }
    const next = newPlanRevision({ conversation, projectId: project.id, previous: plan, window, evaluated, author: "USER", authorId: scope.user.id });
    await plans(db).insertOne(next, { session });
    // The card stays where it is and shows the new revision.
    await messages(db).updateMany(
      { conversationId: id, parts: { $elemMatch: { type: "card", state: "ACTIVE", "card.kind": "plan" } } },
      { $set: { "parts.$[part].card": summarizePlan(next.items, next.revision) } },
      { session, arrayFilters: [{ "part.type": "card", "part.state": "ACTIVE", "part.card.kind": "plan" }] });
    await conversations(db).updateOne({ _id: id }, { $set: { window, updatedAt: now() } }, { session });
  });
  announce(id);
}

/** Create every issue in an approved plan, or none of them. Repeating the request changes nothing. */
export async function publishPlan(scope: PlannerScope, id: string, input: PublishConversationPlanInput): Promise<void> {
  const outbox = await withTransaction(async (session, db): Promise<OutboxRecord | null> => {
    // Publishing one plan at a time per workspace stops two plans from spending the same capacity.
    await db.collection("workspaces").updateOne({ id: scope.workspace.id }, { $inc: { planLock: 1 } }, { session });
    const { conversation, plan, project } = await currentDraft(db, session, scope, id, input.revision);
    if (plan.publication) return null;
    assertIdle(conversation);

    const { members } = await loadTeam(db, scope, project.id, { start: plan.windowStart, end: plan.windowEnd }, session);
    const check = evaluatePlan(plan.items, members);
    const assignees = (items: PlanDoc["items"]) => items.map(({ tempId, assigneeId }) => `${tempId}:${assigneeId ?? ""}`).join("|");
    if (check.blockingErrors.length || assignees(check.items) !== assignees(plan.items)) {
      throw conflict("The team or its workload changed since this plan was checked. Recheck it before creating issues.", "STALE_PLAN");
    }
    const acknowledged = new Set(input.acknowledgedWarnings);
    if (check.warnings.some(({ id: warning }) => !acknowledged.has(warning))) {
      throw conflict("This plan has new warnings. Recheck and review them before creating issues.", "STALE_PLAN");
    }

    const { items } = plan;
    const updated = await db.collection<Project>("projects").findOneAndUpdate(
      { id: project.id }, { $inc: { seq: items.length, contextVersion: 1 } }, { session, returnDocument: "after" });
    if (!updated) throw conflict("That project is unavailable.");
    const first = updated.seq - items.length + 1;
    const [top] = await db.collection<Issue>("issues").find({ projectId: project.id, status: "TODO" }, { session }).sort({ rank: -1 }).limit(1).toArray();
    const ids = new Map(items.map(({ tempId }) => [tempId, makeId("iss")]));
    const at = now();
    const issues = items.map((item, index): Issue => ({
      id: ids.get(item.tempId) as string, workspaceId: scope.workspace.id, projectId: project.id, projectKey: project.key,
      key: `${project.key}-${first + index}`, number: first + index,
      title: item.title, description: sanitizeText(item.description), type: item.type, status: "TODO", priority: item.priority,
      storyPoints: item.storyPoints, assigneeId: item.assigneeId, reporterId: scope.user.id,
      parentId: item.parentTempId ? ids.get(item.parentTempId) ?? null : null,
      dependsOn: item.dependsOnTempIds.flatMap((tempId) => ids.get(tempId) ?? []),
      acceptanceCriteria: item.acceptanceCriteria, labels: [], requiredSkills: item.requiredSkills, startDate: null, dueDate: null,
      resolution: null, rank: (top?.rank ?? 0) + 100 * (index + 1), version: 1,
      provenance: { kind: "ORCHESTRATOR", runId: id, revisionId: plan._id, draftItemId: item.tempId, requirementRefs: [] },
      createdAt: at, updatedAt: at, completedAt: null, closedAt: null, archivedAt: null,
    }));
    await db.collection<Issue>("issues").insertMany(issues, { session });
    const links = issues.flatMap(({ id: dependentId, dependsOn }) => dependsOn.map((blockerId) => ({
      workspaceId: scope.workspace.id, projectId: project.id, blockerId, dependentId,
    })));
    if (links.length) await db.collection("issueDependencies").insertMany(links, { session });

    const seq = Date.now();
    const eventId = makeId("evt");
    await db.collection<ActivityEvent>("activityEvents").insertMany(issues.map((issue) => ({
      id: makeId("act"), eventId: makeId("evt"), workspaceId: scope.workspace.id, projectId: project.id, projectKey: project.key,
      issueId: issue.id, issueKey: issue.key, issueTitle: issue.title, action: "ISSUE_CREATED",
      actorId: scope.user.id, actorName: scope.user.name, createdAt: at,
      diffs: [{ field: "title", before: null, after: issue.title }, { field: "priority", before: null, after: issue.priority }],
    })), { session });
    const record: OutboxRecord = {
      eventId, seq, workspaceId: scope.workspace.id, projectId: project.id, type: "PLAN_PUBLISHED", entityId: plan._id, version: plan.revision, timestamp: at,
    };
    await db.collection<OutboxRecord>("outbox").insertOne({ ...record }, { session });

    const base = `/w/${scope.workspace.key}/p/${project.key}`;
    const owners = [...new Set(issues.flatMap(({ assigneeId }) => assigneeId && assigneeId !== scope.user.id ? [assigneeId] : []))];
    if (owners.length) {
      await db.collection<Notification>("notifications").insertMany(owners.map((recipientId) => {
        const mine = issues.filter(({ assigneeId }) => assigneeId === recipientId);
        return {
          id: makeId("ntf"), workspaceId: scope.workspace.id, recipientId, eventId, type: "ASSIGNED",
          title: mine.length === 1 ? `Assigned ${mine[0].key}: ${mine[0].title}` : `Assigned ${mine.length} issues in ${project.name}`,
          body: mine.map(({ key }) => key).join(", ").slice(0, 200),
          targetUrl: mine.length === 1 ? `${base}/issues/${mine[0].key}` : `${base}/list`, readAt: null, createdAt: at,
        };
      }), { session });
    }

    await plans(db).updateOne({ _id: plan._id }, { $set: { publication: {
      publishedAt: at, issues: issues.map((issue, index) => ({ tempId: items[index].tempId, issueId: issue.id, issueKey: issue.key })),
    } } }, { session });
    await messages(db).updateMany(
      { conversationId: id, parts: { $elemMatch: { type: "card", state: "ACTIVE", "card.kind": "plan" } } },
      { $set: { "parts.$[part].state": "RESOLVED" } },
      { session, arrayFilters: [{ "part.type": "card", "part.state": "ACTIVE", "part.card.kind": "plan" }] });
    await addEvent(db, session, id, `${plural(issues.length, "issue")} created in ${project.key}`,
      [{ label: "Open board", href: `${base}/board` }, { label: "Open list", href: `${base}/list` }]);
    return record;
  });
  if (outbox) {
    sseBus.emitCommitted(outbox);
    announce(id);
  }
}
