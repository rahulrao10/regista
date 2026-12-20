import type { ActivityPart, CardPart, MessagePart, PageContext, Project } from "@shared/contracts";
import { getDb } from "../../db/client";
import { makeId } from "../../lib/crypto";
import { GeminiRequestError, generateGeminiTurn, type GeminiContent, type GeminiUsage } from "../../lib/gemini";
import type { PlannerScope } from "./access";
import { buildContents, clip, messagesToSummarize, repairLinks, stageOf, transcript, BUDGET } from "./context";
import { PROMPT_VERSION, SUMMARY_PROMPT, systemPrompt } from "./prompts/planner";
import {
  conversations, endTurn, latestPlan, messages, saveProgress, settleCards, sources, TurnEndedError, type Turn,
} from "./store";
import { loadTeam, type Team } from "./team";
import { isToolFailure, TOOLS, toolsFor, type ToolContext } from "./tools";

export const MAX_STEPS = 6;
const running = new Map<string, AbortController>();

class AgentError extends Error {}

const now = () => new Date().toISOString();

/** Stop in-progress provider work. The saved turn decides what counts, so this is only a shortcut. */
export function cancelTurn(turnId: string): void {
  running.get(turnId)?.abort();
}

/** Run one reply in the background. Never rejects: failures end the turn so the user can retry. */
export async function runTurn(scope: PlannerScope, turn: Turn, requestId?: string, page?: PageContext): Promise<void> {
  const controller = new AbortController();
  let timedOut = false;
  const deadline = process.env.VERCEL === "1" ? setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 240_000) : undefined;
  running.set(turn.id, controller);
  const parts: MessagePart[] = [];
  try {
    const meta = await reply(scope, turn, parts, controller.signal, page);
    await endTurn(turn.conversationId, turn.id, { status: "COMPLETE", parts, meta });
  } catch (error) {
    if (error instanceof TurnEndedError || (controller.signal.aborted && !timedOut)) return;
    const provider = error instanceof GeminiRequestError ? error : null;
    console.error("[Regista] Reggie turn failed", {
      requestId, conversationId: turn.conversationId,
      ...(timedOut ? { stage: "deadline" } : provider ? provider.diagnostics : error instanceof AgentError ? { stage: error.message } : { stage: "internal", stack: (error as Error)?.stack }),
    });
    await endTurn(turn.conversationId, turn.id, {
      status: "FAILED", parts, meta: { promptVersion: PROMPT_VERSION },
      error: failureMessage(provider),
    }).catch((failure) => console.error("[Regista] Reggie turn could not be closed", { requestId, name: (failure as Error)?.name }));
  } finally {
    clearTimeout(deadline);
    running.delete(turn.id);
  }
}

function failureMessage(provider: GeminiRequestError | null): string {
  if (provider?.diagnostics.stage === "configuration") return "Reggie isn't set up on this server yet. Ask an admin to add the Gemini settings.";
  if (provider?.diagnostics.httpStatus === 429) return "Reggie has reached its Gemini usage limit for now. Your messages are saved, so you can try again later.";
  return "Reggie couldn't finish this reply. Your messages are saved, so you can try again.";
}

async function reply(scope: PlannerScope, turn: Turn, parts: MessagePart[], signal: AbortSignal, page?: PageContext) {
  const db = await getDb();
  const conversationId = turn.conversationId;
  const conversation = await conversations(db).findOne({ _id: conversationId });
  if (!conversation) throw new TurnEndedError();
  const [project, plan, files, history] = await Promise.all([
    conversation.projectId ? db.collection<Project>("projects").findOne({ id: conversation.projectId }) : null,
    latestPlan(db, conversationId),
    sources(db).find({ conversationId }).sort({ createdAt: 1 }).toArray(),
    messages(db).find({ conversationId, replaced: { $ne: true }, _id: { $ne: turn.messageId } }).sort({ seq: 1 }).toArray(),
  ]);
  const stage = conversation.kind === "PAGE" ? "page" : stageOf(project, plan);
  const usage: GeminiUsage = { inputTokens: 0, outputTokens: 0 };
  const track = (spent: GeminiUsage) => {
    usage.inputTokens += spent.inputTokens;
    usage.outputTokens += spent.outputTokens;
  };

  const older = messagesToSummarize(history, conversation.summary?.throughSeq ?? 0);
  if (older.length) {
    const result = await generateGeminiTurn({
      system: SUMMARY_PROMPT, tools: [], allowTools: false, signal,
      contents: [{ role: "user", parts: [{ text: JSON.stringify({ earlier_notes: conversation.summary?.text ?? null, conversation: transcript(older) }) }] }],
    });
    track(result.usage);
    if (result.text) {
      conversation.summary = { text: clip(result.text, BUDGET.summary), throughSeq: older[older.length - 1].seq };
      await conversations(db).updateOne({ _id: conversationId, "turn.id": turn.id }, { $set: { summary: conversation.summary } });
    }
  }

  let team: Promise<Team> | undefined;
  const context: ToolContext = {
    db, scope, conversation, project, plan, sources: files,
    team: () => team ??= loadTeam(db, scope, project?.id ?? null, conversation.window),
  };
  // A draft plan refers to people, so its readers need the same references.
  const knownTeam = plan ? (await context.team()).members : null;
  const contents: GeminiContent[] = buildContents({
    conversation, stage, page, project, plan, sources: files, history, team: knownTeam, window: conversation.window,
    today: now().slice(0, 10), userName: scope.user.name, workspaceName: scope.workspace.name,
  });

  // A step whose input the model may still correct. It stays "running" until then.
  const repairing = new Map<string, ActivityPart>();
  let cardShown = false;
  for (let step = 0; step < MAX_STEPS; step++) {
    const allowTools: boolean = !cardShown && step < MAX_STEPS - 1;
    let result: Awaited<ReturnType<typeof generateGeminiTurn>>;
    try {
      result = await generateGeminiTurn({ system: systemPrompt(stage), contents, tools: toolsFor(stage), allowTools, signal });
    } catch (error) {
      // The card is already saved and useful. Don't fail the reply over its closing sentence.
      if (!cardShown || signal.aborted || !(error instanceof GeminiRequestError)) throw error;
      console.warn("[Regista] Reggie's closing text was skipped", { conversationId, ...error.diagnostics });
      return { promptVersion: PROMPT_VERSION, usage };
    }
    track(result.usage);

    if (!result.calls.length || !allowTools) {
      if (repairing.size) throw new AgentError("tool_input");
      if (!result.text && !cardShown) throw new AgentError("empty_reply");
      if (result.text) parts.push({ type: "text", text: stage === "page" ? repairLinks(result.text, scope.workspace.key) : result.text });
      return { promptVersion: PROMPT_VERSION, model: result.model, usage };
    }

    contents.push(result.content);
    const responses: GeminiContent["parts"] = [];
    for (const call of result.calls) {
      const respond = (response: object) => responses.push({
        functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response },
      });
      const tool = Object.prototype.hasOwnProperty.call(TOOLS, call.name) ? TOOLS[call.name] : undefined;
      if (!tool?.stages.includes(stage)) {
        respond({ error: "That isn't available right now." });
        continue;
      }
      let activity = repairing.get(call.name);
      const retrying = Boolean(activity);
      if (!activity) {
        activity = { type: "activity", id: makeId("step"), title: tool.running(call.args, context), status: "RUNNING", startedAt: now(), endedAt: null };
        parts.push(activity);
        await saveProgress(turn, parts);
      }
      try {
        const output = await tool.run(call.args, context);
        repairing.delete(call.name);
        Object.assign(activity, { status: "DONE", title: output.title, endedAt: now() });
        const { card, commit } = output;
        if (card) {
          for (const part of parts) if (part.type === "card" && part.card.kind === card.kind) part.state = "SUPERSEDED";
          parts.push({ type: "card", id: makeId("card"), state: "ACTIVE", card } satisfies CardPart);
        }
        await saveProgress(turn, parts, card ? async (txDb, session) => {
          await settleCards(txDb, session, conversationId, card.kind, "SUPERSEDED");
          await commit?.(txDb, session);
        } : undefined);
        if (output.plan) context.plan = output.plan;
        if (card) cardShown = true;
        respond(output.response);
      } catch (error) {
        if (!isToolFailure(error)) {
          Object.assign(activity, { status: "FAILED", title: tool.failed(call.args, context), endedAt: now() });
          throw error;
        }
        if (retrying) {
          Object.assign(activity, { status: "FAILED", title: tool.failed(call.args, context), endedAt: now() });
          throw new AgentError("tool_input");
        }
        repairing.set(call.name, activity);
        respond({ error: `${(error as Error).message}. Correct this and call the tool again.` });
      }
    }
    contents.push({ role: "user", parts: responses });
  }
  throw new AgentError("step_limit");
}
