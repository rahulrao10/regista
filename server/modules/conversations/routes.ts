import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z, type ZodTypeAny, type output } from "zod";
import {
  ConfirmProjectInputSchema, PublishConversationPlanInputSchema, SavePlanInputSchema, SendMessageInputSchema,
  PageContextSchema, StartConversationInputSchema, WorkspaceApiError, type ConversationMessage, type PageContext,
} from "@shared/contracts";
import { getDb } from "../../db/client";
import { sseBus } from "../../lib/outbox";
import { keepJobAlive } from "../../lib/background";
import { asyncHandler, requireWorkspaceAccess, type AuthenticatedRequest } from "../../middleware";
import { plannerScope, type PlannerScope } from "./access";
import { confirmProject, publishPlan, savePlan } from "./actions";
import { cancelTurn, runTurn } from "./agent";
import { beginTurn, channel, conversations, createConversation, endTurn, findConversation, listConversations, loadDetail, type Turn } from "./store";

export const conversationRouter = Router();
const base = "/workspaces/:workspaceKey/conversations";

const turnLimiter = rateLimit({
  windowMs: 60_000,
  max: 15,
  keyGenerator: (req) => (req as AuthenticatedRequest).authUser?.id ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new WorkspaceApiError({
    status: 429, code: "RATE_LIMITED", message: "You're sending messages quickly. Try again in a minute.",
  })),
});

function parse<T extends ZodTypeAny>(schema: T, value: unknown): output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fieldErrors = Object.fromEntries(result.error.issues.map(({ path, message }) => [path.join("."), message]));
  throw new WorkspaceApiError({
    status: 400, code: "VALIDATION_ERROR", message: result.error.issues[0]?.message ?? "Check what you entered.", fieldErrors,
  });
}

/** The reply is saved as it progresses, so the request doesn't wait for it. */
async function runInBackground(scope: PlannerScope, turn: Turn | null, requestId: string, page?: PageContext) {
  if (turn) await keepJobAlive(runTurn(scope, turn, requestId, page));
}

const handle = (status: number, run: (scope: PlannerScope, req: AuthenticatedRequest) => Promise<string>) =>
  asyncHandler(async (req, res) => {
    const scope = await plannerScope(req);
    const id = await run(scope, req);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(status).json({ data: await loadDetail(scope, id) });
  });

conversationRouter.get(base, requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const scope = await plannerScope(req);
  const project = typeof req.query.project === "string" ? req.query.project : undefined;
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ data: await listConversations(scope, project) });
}));

conversationRouter.post(base, requireWorkspaceAccess, turnLimiter, handle(202, async (scope, req) => {
  const { projectKey, message, kind } = parse(StartConversationInputSchema, req.body);
  const id = await createConversation(scope, projectKey, message.text || message.attachments[0].name, message.clientMessageId, kind);
  try {
    await runInBackground(scope, await beginTurn(scope, id, message), req.requestId, message.page);
  } catch (error) {
    // Don't leave an empty conversation behind when the first message is rejected.
    await conversations(await getDb()).deleteOne({ _id: id, seq: 0 });
    throw error;
  }
  return id;
}));

conversationRouter.get(`${base}/:id`, requireWorkspaceAccess, handle(200, async (_scope, req) => req.params.id));

conversationRouter.post(`${base}/:id/messages`, requireWorkspaceAccess, turnLimiter, handle(202, async (scope, req) => {
  const message = parse(SendMessageInputSchema, req.body);
  await runInBackground(scope, await beginTurn(scope, req.params.id, message), req.requestId, message.page);
  return req.params.id;
}));

conversationRouter.post(`${base}/:id/retry`, requireWorkspaceAccess, turnLimiter, handle(202, async (scope, req) => {
  const { page } = parse(z.object({ page: PageContextSchema.optional() }), req.body ?? {});
  await runInBackground(scope, await beginTurn(scope, req.params.id, null, true), req.requestId, page);
  return req.params.id;
}));

conversationRouter.post(`${base}/:id/stop`, requireWorkspaceAccess, handle(200, async (scope, req) => {
  const { turn } = await findConversation(await getDb(), scope, req.params.id);
  if (turn) {
    await endTurn(req.params.id, turn.id, { status: "STOPPED" });
    cancelTurn(turn.id);
  }
  return req.params.id;
}));

conversationRouter.post(`${base}/:id/project`, requireWorkspaceAccess, handle(201, async (scope, req) => {
  const { id } = req.params;
  if (await confirmProject(scope, id, parse(ConfirmProjectInputSchema, req.body))) {
    // The creator now leads this project, which the earlier role lookup doesn't include.
    const current = await plannerScope(req);
    await runInBackground(current, await beginTurn(current, id, null), req.requestId);
  }
  return id;
}));

conversationRouter.post(`${base}/:id/plan`, requireWorkspaceAccess, handle(200, async (scope, req) => {
  await savePlan(scope, req.params.id, parse(SavePlanInputSchema, req.body));
  return req.params.id;
}));

conversationRouter.post(`${base}/:id/publish`, requireWorkspaceAccess, handle(200, async (scope, req) => {
  await publishPlan(scope, req.params.id, parse(PublishConversationPlanInputSchema, req.body));
  return req.params.id;
}));

/** Live steps and replies. "message" carries one message; "refresh" asks the page to reload. */
conversationRouter.get(`${base}/:id/events`, requireWorkspaceAccess, asyncHandler(async (req, res) => {
  const scope = await plannerScope(req);
  await findConversation(await getDb(), scope, req.params.id);
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write(": connected\n\n");

  const send = (message: ConversationMessage | null) =>
    res.write(message ? `event: message\ndata: ${JSON.stringify(message)}\n\n` : "event: refresh\ndata: {}\n\n");
  const revoke = () => res.end();
  const revoked = `revoke:${scope.workspace.id}:${scope.user.id}`;
  sseBus.on(channel(req.params.id), send);
  sseBus.on(revoked, revoke);
  const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 25_000);
  req.on("close", () => {
    clearInterval(heartbeat);
    sseBus.off(channel(req.params.id), send);
    sseBus.off(revoked, revoke);
  });
}));
