import { randomUUID } from "node:crypto";
import type { ClientSession, Db } from "mongodb";
import {
  CONVERSATION_LIMITS, WorkspaceApiError,
  type CardPart, type ConversationDetail, type ConversationMessage, type ConversationPlan,
  type ConversationSummary, type MessagePart, type Project, type SendMessageInput,
} from "@shared/contracts";
import { getDb, withTransaction } from "../../db/client";
import { sseBus } from "../../lib/outbox";
import { makeId, sha256 } from "../../lib/crypto";
import { planningProject, requirePlanner, type PlannerScope } from "./access";

/** Longer than one model call, and renewed on every step. */
const LEASE_MS = 120_000;
export const INTERRUPTED = "Reggie was interrupted before finishing. Try again.";

export type ConversationDoc = {
  _id: string;
  workspaceId: string;
  ownerId: string;
  /** Missing means PLAN. */
  kind?: "PLAN" | "PAGE";
  projectId: string | null;
  title: string;
  seq: number;
  turn: { id: string; messageId: string; leaseExpiresAt: string } | null;
  summary: { text: string; throughSeq: number } | null;
  window: { start: string; end: string } | null;
  createdAt: string;
  updatedAt: string;
};
export type MessageDoc = Omit<ConversationMessage, "id"> & {
  _id: string;
  conversationId: string;
  clientMessageId?: string;
  /** A failed or stopped reply the user retried. Kept for audit, hidden from chat and context. */
  replaced?: boolean;
  promptVersion?: string;
  model?: string;
  usage?: { inputTokens: number; outputTokens: number };
};
export type SourceDoc = { _id: string; conversationId: string; name: string; text: string; createdAt: string };
export type PlanDoc = Omit<ConversationPlan, "id"> & { _id: string; conversationId: string; projectId: string; authorId: string };

export const conversations = (db: Db) => db.collection<ConversationDoc>("conversations");
export const messages = (db: Db) => db.collection<MessageDoc>("conversationMessages");
export const sources = (db: Db) => db.collection<SourceDoc>("conversationSources");
export const plans = (db: Db) => db.collection<PlanDoc>("planRevisions");

const now = () => new Date().toISOString();

function toMessage(doc: MessageDoc): ConversationMessage {
  return {
    id: doc._id, seq: doc.seq, role: doc.role, status: doc.status, parts: doc.parts,
    error: doc.error, createdAt: doc.createdAt, endedAt: doc.endedAt, ...(doc.page ? { page: doc.page } : {}),
  };
}

export function toPlan(doc: PlanDoc): ConversationPlan {
  const { _id: id, revision, windowStart, windowEnd, items, ledger, warnings, blockingErrors, author, createdAt, publication } = doc;
  return { id, revision, windowStart, windowEnd, items, ledger, warnings, blockingErrors, author, createdAt, publication };
}

export const channel = (id: string) => `conversation:${id}`;
export const announce = (id: string, message?: MessageDoc) =>
  sseBus.emit(channel(id), message ? toMessage(message) : null);

export async function findConversation(db: Db, scope: PlannerScope, id: string, session?: ClientSession): Promise<ConversationDoc> {
  const doc = await conversations(db).findOne({ _id: id, workspaceId: scope.workspace.id, ownerId: scope.user.id }, { session });
  if (!doc) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "That conversation is unavailable." });
  if (doc.kind !== "PAGE") requirePlanner(scope);
  if (doc.projectId) await planningProject(db, scope, { id: doc.projectId }, { session });
  return doc;
}

/** End a turn whose server stopped responding, so the user can retry it. */
async function expireTurn(db: Db, doc: ConversationDoc): Promise<ConversationDoc> {
  const { turn } = doc;
  if (!turn || turn.leaseExpiresAt > now()) return doc;
  await endTurn(doc._id, turn.id, { status: "FAILED", error: INTERRUPTED, expiredBefore: now() });
  return await conversations(db).findOne({ _id: doc._id }) ?? doc;
}

function summarize(doc: ConversationDoc, project?: Pick<Project, "key" | "name">): ConversationSummary {
  return {
    id: doc._id, title: doc.title, running: Boolean(doc.turn), updatedAt: doc.updatedAt,
    project: project ? { key: project.key, name: project.name } : null,
  };
}

export async function listConversations(scope: PlannerScope, projectKey?: string): Promise<ConversationSummary[]> {
  requirePlanner(scope);
  const db = await getDb();
  const project = projectKey ? await planningProject(db, scope, { key: projectKey.toUpperCase() }) : null;
  const docs = await conversations(db)
    .find({ workspaceId: scope.workspace.id, ownerId: scope.user.id, kind: { $ne: "PAGE" }, ...(project ? { projectId: project.id } : {}) })
    .sort({ updatedAt: -1 }).limit(50).toArray();
  const ids = docs.flatMap(({ projectId }) => projectId ? [projectId] : []);
  const projects = await db.collection<Project>("projects").find({ id: { $in: ids } }).toArray();
  return docs.filter(({ projectId }) => !projectId || scope.isAdmin || scope.leadProjectIds.includes(projectId))
    .map((doc) => summarize(doc, projects.find(({ id }) => id === doc.projectId)));
}

export async function loadDetail(scope: PlannerScope, id: string): Promise<ConversationDetail> {
  const db = await getDb();
  const doc = await expireTurn(db, await findConversation(db, scope, id));
  const [rows, plan, project] = await Promise.all([
    messages(db).find({ conversationId: id, replaced: { $ne: true } }).sort({ seq: 1 }).toArray(),
    latestPlan(db, id),
    doc.projectId ? db.collection<Project>("projects").findOne({ id: doc.projectId }) : null,
  ]);
  return {
    ...summarize(doc, project ?? undefined), messages: rows.map(toMessage), plan: plan ? toPlan(plan) : null,
    pollForUpdates: process.env.VERCEL === "1",
  };
}

export async function latestPlan(db: Db, conversationId: string, session?: ClientSession): Promise<PlanDoc | null> {
  return plans(db).findOne({ conversationId }, { session, sort: { revision: -1 } });
}

/** The ID comes from the first message, so a repeated request finds the same conversation. */
export async function createConversation(scope: PlannerScope, projectKey: string | null, title: string, clientMessageId: string, kind: "PLAN" | "PAGE" = "PLAN"): Promise<string> {
  if (kind === "PLAN") requirePlanner(scope);
  const db = await getDb();
  const project = projectKey && kind === "PLAN" ? await planningProject(db, scope, { key: projectKey.toUpperCase() }, { write: true }) : null;
  const _id = `conv_${sha256(`${scope.workspace.id}:${scope.user.id}:${clientMessageId}`).slice(0, 24)}`;
  await conversations(db).updateOne({ _id }, { $setOnInsert: {
    workspaceId: scope.workspace.id, ownerId: scope.user.id, kind, projectId: project?.id ?? null,
    title: title.replace(/\s+/g, " ").trim().slice(0, 80) || "New conversation",
    seq: 0, turn: null, summary: null, window: null, createdAt: now(), updatedAt: now(),
  } }, { upsert: true });
  return _id;
}

export type Turn = { conversationId: string; id: string; messageId: string };

/**
 * Start one reply. Without a message it continues from what is already saved, as a retry or
 * after a confirmed card. The conversation write makes parallel starts conflict and re-check.
 */
export async function beginTurn(scope: PlannerScope, id: string, message: SendMessageInput | null, retry = false): Promise<Turn | null> {
  await expireTurn(await getDb(), await findConversation(await getDb(), scope, id));
  return withTransaction(async (session, db) => {
    const doc = await findConversation(db, scope, id, session);
    if (message && await messages(db).findOne({ conversationId: id, clientMessageId: message.clientMessageId }, { session })) return null;
    if (doc.projectId) await planningProject(db, scope, { id: doc.projectId }, { session, write: true });
    if (doc.turn) {
      throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Reggie is still working on the last message." });
    }
    const last = await messages(db).findOne({ conversationId: id, replaced: { $ne: true } }, { session, sort: { seq: -1 } });
    if (retry) {
      if (last?.role !== "assistant" || (last.status !== "FAILED" && last.status !== "STOPPED")) {
        throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "There's nothing to retry." });
      }
      // A card it already showed is still in use, so that reply stays in view.
      if (!last.parts.some(({ type }) => type === "card")) {
        await messages(db).updateOne({ _id: last._id }, { $set: { replaced: true } }, { session });
      }
    }
    let seq = doc.seq;
    if (message) {
      const saved = await sources(db).find({ conversationId: id }, { session }).toArray();
      const added = message.attachments.map(({ name, text }): SourceDoc => ({ _id: makeId("src"), conversationId: id, name, text, createdAt: now() }));
      if ([...saved, ...added].reduce((sum, { text }) => sum + text.length, 0) > CONVERSATION_LIMITS.sourceTotal) {
        throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Attachments can total up to 100,000 characters per conversation." });
      }
      if (added.length) await sources(db).insertMany(added, { session });
      await settleCards(db, session, id, "questions", "RESOLVED");
      await messages(db).insertOne({
        _id: makeId("msg"), conversationId: id, seq: ++seq, role: "user", status: "COMPLETE", error: null,
        clientMessageId: message.clientMessageId, createdAt: now(), endedAt: now(), ...(message.page ? { page: message.page.label } : {}),
        parts: [
          ...added.map(({ _id, name, text }): MessagePart => ({ type: "attachment", sourceId: _id, name, size: text.length })),
          ...(message.text ? [{ type: "text" as const, text: message.text }] : []),
        ],
      }, { session });
    }
    const turn = { id: randomUUID(), messageId: makeId("msg"), leaseExpiresAt: lease() };
    await messages(db).insertOne({
      _id: turn.messageId, conversationId: id, seq: ++seq, role: "assistant", status: "RUNNING",
      parts: [], error: null, createdAt: now(), endedAt: null,
    }, { session });
    await conversations(db).updateOne({ _id: id }, { $set: { seq, turn, updatedAt: now() } }, { session });
    return { conversationId: id, id: turn.id, messageId: turn.messageId };
  });
}

const lease = () => new Date(Date.now() + LEASE_MS).toISOString();

export class TurnEndedError extends Error {}

/**
 * Save a running reply and, in the same transaction, anything a step produced.
 * Throws once the turn was stopped or expired, so late work is never saved.
 */
export async function saveProgress(turn: Turn, parts: MessagePart[], commit?: (db: Db, session: ClientSession) => Promise<void>): Promise<void> {
  const saved = await withTransaction(async (session, db) => {
    const owned = await conversations(db).updateOne(
      { _id: turn.conversationId, "turn.id": turn.id }, { $set: { "turn.leaseExpiresAt": lease() } }, { session });
    if (!owned.matchedCount) throw new TurnEndedError();
    await commit?.(db, session);
    return messages(db).findOneAndUpdate({ _id: turn.messageId }, { $set: { parts } }, { session, returnDocument: "after" });
  });
  if (saved) announce(turn.conversationId, saved);
}

export async function endTurn(conversationId: string, turnId: string, result: {
  status: "COMPLETE" | "FAILED" | "STOPPED"; error?: string; parts?: MessagePart[]; expiredBefore?: string;
  meta?: Pick<MessageDoc, "promptVersion" | "model" | "usage">;
}): Promise<boolean> {
  const ended = await withTransaction(async (session, db) => {
    const doc = await conversations(db).findOneAndUpdate({
      _id: conversationId, "turn.id": turnId,
      ...(result.expiredBefore ? { "turn.leaseExpiresAt": { $lte: result.expiredBefore } } : {}),
    }, { $set: { turn: null, updatedAt: now() } }, { session });
    if (!doc?.turn) return false;
    const message = await messages(db).findOne({ _id: doc.turn.messageId }, { session });
    const open = result.status === "STOPPED" ? "STOPPED" as const : "FAILED" as const;
    const parts = (result.parts ?? message?.parts ?? []).map((part): MessagePart =>
      part.type === "activity" && part.status === "RUNNING" ? { ...part, status: open, endedAt: now() } : part);
    await messages(db).updateOne({ _id: doc.turn.messageId }, {
      $set: { status: result.status, error: result.error ?? null, parts, endedAt: now(), ...result.meta },
    }, { session });
    return true;
  });
  if (ended) announce(conversationId);
  return ended;
}

/** Close cards of one kind so only the newest can be acted on. */
export async function settleCards(
  db: Db, session: ClientSession, conversationId: string, kind: CardPart["card"]["kind"], state: "RESOLVED" | "SUPERSEDED",
): Promise<void> {
  await messages(db).updateMany(
    { conversationId, parts: { $elemMatch: { type: "card", state: "ACTIVE", "card.kind": kind } } },
    { $set: { "parts.$[part].state": state } },
    { session, arrayFilters: [{ "part.type": "card", "part.state": "ACTIVE", "part.card.kind": kind }] });
}

/** Record something the user did outside the chat box, such as confirming a card. */
export async function addEvent(
  db: Db, session: ClientSession, conversationId: string, text: string, links: Array<{ label: string; href: string }> = [],
): Promise<void> {
  const doc = await conversations(db).findOneAndUpdate({ _id: conversationId },
    { $inc: { seq: 1 }, $set: { updatedAt: now() } }, { session, returnDocument: "after" });
  if (!doc) return;
  await messages(db).insertOne({
    _id: makeId("msg"), conversationId, seq: doc.seq, role: "event", status: "COMPLETE", error: null,
    parts: [{ type: "event", text, links }], createdAt: now(), endedAt: now(),
  }, { session });
}

export function assertIdle(doc: ConversationDoc): void {
  if (doc.turn && doc.turn.leaseExpiresAt > now()) {
    throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Wait for Reggie to finish, or stop the reply first." });
  }
}
