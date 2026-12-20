import "dotenv/config";
import http from "http";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HttpWorkspaceApi } from "@adapters/http/http-api";
import type { CardPart, ConfirmProjectInput, ConversationDetail, ConversationMessage, ProjectSetupCard } from "@shared/contracts";
import { createApiApp } from "@server/app";
import { closeDb, getDb } from "@server/db/client";
import { DEV_SEED_PASSWORD, seedMongoDatabase } from "@server/db/seed";

type Part = { text?: string; functionCall?: { name: string; args: unknown }; thoughtSignature?: string };
type Step = Part[] | ((request: GeminiBody) => Part[] | Promise<Part[]>);
type GeminiBody = { contents: Array<{ role: string; parts: Array<{ text?: string; functionResponse?: { response: object } }> }>; systemInstruction: object };

const call = (name: string, args: unknown = {}): Part[] => [{ functionCall: { name, args }, thoughtSignature: "private-signature" }];
const say = (text: string): Part[] => [{ text }];
const setup = (patch: object = {}) => call("propose_project", { name: "Trail Explorer", key: "trail", objective: "Help visitors find trails.", team: [], ...patch });
const items = [
  { ref: "e1", type: "epic", title: "Discovery" },
  { ref: "s1", type: "story", parent: "e1", title: "Find trails", acceptance: ["Results match the filters."] },
  { ref: "t1", type: "task", parent: "s1", title: "Build search API", skill: "backend", points: 3 },
  { ref: "t2", type: "task", parent: "s1", title: "Build search page", skill: "frontend", points: 3, depends_on: ["t1"] },
  { ref: "t3", type: "task", parent: "s1", title: "Test search", skill: "qa", points: 2 },
];

describe.skipIf(!process.env.MONGODB_URI?.trim())("Reggie conversations", () => {
  let server: http.Server;
  let baseUrl: string;
  let steps: Step[] = [];
  let requests: GeminiBody[] = [];
  const original = { db: process.env.MONGODB_DB_NAME, key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL };
  const users: Record<string, { api: HttpWorkspaceApi; cookie: string }> = {};

  beforeAll(async () => {
    process.env.MONGODB_DB_NAME = "regista_conversation_test";
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_MODEL = "test-model";
    await seedMongoDatabase({ reset: true });
    server = createApiApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const db = await getDb();
    // Two more admins keep each test under the per-person message limit.
    await db.collection("workspaceMembers").updateMany({ userId: { $in: ["u_ana", "u_dev"] } }, { $set: { role: "ADMIN" } });
    for (const name of ["maya", "ana", "dev", "samira"]) {
      const client = new HttpWorkspaceApi({ baseUrl });
      await client.signIn({ email: `${name}@studio.example`, password: DEV_SEED_PASSWORD });
      const cookie = client.lastSetCookieHeader?.split(";")[0] ?? "";
      users[name] = { cookie, api: new HttpWorkspaceApi({ baseUrl, cookieHeader: cookie }) };
    }
    const nativeFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      if (!String(url).startsWith("https://generativelanguage.googleapis.com/")) return nativeFetch(url, options);
      const request = JSON.parse(String(options?.body)) as GeminiBody;
      requests.push(request);
      const step = steps.shift();
      if (!step) return new Response(JSON.stringify({ error: { status: "INVALID_ARGUMENT" } }), { status: 400 });
      const parts = typeof step === "function" ? await step(request) : step;
      return new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { role: "model", parts } }] }));
    });
  }, 30000);

  afterEach(() => { steps = []; requests = []; });

  afterAll(async () => {
    vi.restoreAllMocks();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await (await getDb()).dropDatabase();
    await closeDb();
    for (const [name, value] of [["MONGODB_DB_NAME", original.db], ["GEMINI_API_KEY", original.key], ["GEMINI_MODEL", original.model]] as const) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });

  const chat = (name: string) => users[name].api.conversations;
  const message = (text: string, id = randomUUID()) => ({ clientMessageId: id, text, attachments: [] });
  async function settled(name: string, id: string): Promise<ConversationDetail> {
    for (let attempt = 0; attempt < 200; attempt++) {
      const detail = await chat(name).get("studio", id);
      if (!detail.running) return detail;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error("The reply did not finish.");
  }
  const start = async (name: string, text: string, script: Step[]) => {
    steps = script;
    const { id } = await chat(name).start("studio", { projectKey: null, message: message(text) });
    return settled(name, id);
  };
  const last = ({ messages }: ConversationDetail) => messages[messages.length - 1];
  const cards = ({ messages }: ConversationDetail) => messages.flatMap(({ parts }) => parts.filter((part): part is CardPart => part.type === "card"));
  const titles = (entry: ConversationMessage) => entry.parts.flatMap((part) => part.type === "activity" ? [`${part.status} ${part.title}`] : []);
  const confirmation = (detail: ConversationDetail, patch: Partial<ConfirmProjectInput> = {}): ConfirmProjectInput => {
    const part = cards(detail).find(({ card, state }) => card.kind === "project_setup" && state === "ACTIVE");
    const card = part?.card as ProjectSetupCard;
    return {
      cardId: part?.id ?? "", name: card.name, key: card.key, objective: card.objective, targetDate: card.targetDate,
      windowStart: card.windowStart, windowEnd: card.windowEnd, timezone: "UTC",
      team: card.team.map(({ userId, role }) => ({ userId, role })), ...patch,
    };
  };
  async function planned(name: string, key: string): Promise<ConversationDetail> {
    const proposed = await start(name, `Plan ${key}`, [call("get_team"), setup({ key }), say("Here's a setup to check.")]);
    steps = [call("propose_plan", { items }), say("Here's a first plan.")];
    await chat(name).confirmProject("studio", proposed.id, confirmation(proposed));
    return settled(name, proposed.id);
  }

  it("goes from a first message to issues on the board, exactly once", async () => {
    const proposed = await start("maya", "Build a trail app", [call("get_team"), setup(), say("I kept this to **search**.")]);
    expect(last(proposed)).toMatchObject({ role: "assistant", status: "COMPLETE" });
    expect(titles(last(proposed))).toEqual([expect.stringMatching(/^DONE Checked capacity for \d people$/), "DONE Proposed project setup"]);
    expect(proposed).toMatchObject({ title: "Trail Explorer", project: null });
    // Nothing private reaches the browser, and no contact details reach the provider.
    expect(JSON.stringify(proposed)).not.toMatch(/signature|propose_project|get_team|You are Reggie|@studio/);
    expect(JSON.stringify(requests)).not.toContain("@studio.example");

    steps = [call("get_project_state"), call("propose_plan", { items }), say("Here's a first plan.")];
    const input = confirmation(proposed);
    await chat("maya").confirmProject("studio", proposed.id, input);
    const drafted = await settled("maya", proposed.id);
    expect(drafted.project).toEqual({ key: "TRAIL", name: "Trail Explorer" });
    expect(drafted.messages.map(({ role }) => role)).toEqual(["user", "assistant", "event", "assistant"]);
    const names = Object.fromEntries((drafted.plan?.items ?? []).map(({ tempId, assigneeId, unassignedReason }) => [tempId, assigneeId ?? unassignedReason]));
    expect(names).toMatchObject({ t1: "u_maya", t2: "u_ana", t3: "UNKNOWN_CAPACITY" });
    const members = await users.maya.api.listMembers("studio", "TRAIL");
    expect(members.find(({ userId }) => userId === "u_maya")?.role).toBe("LEAD");

    // Confirming again neither creates a second project nor starts another reply.
    await chat("maya").confirmProject("studio", proposed.id, input);
    expect((await settled("maya", proposed.id)).messages).toHaveLength(4);

    const plan = drafted.plan!;
    const edited = plan.items.map((entry) => entry.tempId === "t2" ? { ...entry, title: "Build the search page" } : entry);
    const edit = { revision: 1, windowStart: plan.windowStart, windowEnd: plan.windowEnd, items: edited };
    const saved = await chat("maya").savePlan("studio", proposed.id, edit);
    expect(saved.plan).toMatchObject({ revision: 2, author: "USER" });
    await expect(chat("maya").savePlan("studio", proposed.id, edit)).rejects.toMatchObject({ status: 409 });

    await expect(chat("maya").publishPlan("studio", proposed.id, { revision: 2, acknowledgedWarnings: [] })).rejects.toMatchObject({ code: "STALE_PLAN" });
    const approval = { revision: 2, acknowledgedWarnings: saved.plan!.warnings.map(({ id }) => id) };
    const [first, second] = await Promise.all([
      chat("maya").publishPlan("studio", proposed.id, approval), chat("maya").publishPlan("studio", proposed.id, approval),
    ]);
    expect(first.plan?.publication).toEqual(second.plan?.publication);
    const db = await getDb();
    const issues = await db.collection("issues").find({ projectKey: "TRAIL" }).sort({ number: 1 }).toArray();
    expect(issues.map(({ key, type }) => `${key} ${type}`)).toEqual(["TRAIL-1 EPIC", "TRAIL-2 STORY", "TRAIL-3 SUBTASK", "TRAIL-4 SUBTASK", "TRAIL-5 SUBTASK"]);
    expect(issues[3]).toMatchObject({ title: "Build the search page", parentId: issues[1].id, dependsOn: [issues[2].id], assigneeId: "u_ana" });
    // Maya published it, so only Ana needs to be told.
    expect(await db.collection("notifications").find({ targetUrl: { $regex: "/p/TRAIL/" } }).map(({ recipientId }) => recipientId).toArray()).toEqual(["u_ana"]);
    expect(first.messages.filter(({ role }) => role === "event")).toHaveLength(2);
    expect((await users.maya.api.createIssue("studio", "TRAIL", {
      title: "Later", description: "", type: "TASK", priority: "LOW", storyPoints: null, assigneeId: null, parentId: null, dependsOn: [],
      acceptanceCriteria: [], labels: [], requiredSkills: [], startDate: null, dueDate: null,
    })).key).toBe("TRAIL-6");
  }, 20000);

  it("keeps conversations private to their owner and closed to viewers", async () => {
    const detail = await start("maya", "Private idea", [say("Tell me more.")]);
    expect((await chat("maya").list("studio")).map(({ id }) => id)).toContain(detail.id);
    expect((await chat("ana").list("studio")).map(({ id }) => id)).not.toContain(detail.id);
    await expect(chat("ana").get("studio", detail.id)).rejects.toMatchObject({ status: 404 });
    await expect(chat("ana").send("studio", detail.id, message("Hi"))).rejects.toMatchObject({ status: 404 });
    await expect(chat("samira").list("studio")).rejects.toMatchObject({ status: 403 });
    const events = await fetch(`${baseUrl}/api/v1/workspaces/studio/conversations/${detail.id}/events`, { headers: { Cookie: users.ana.cookie } });
    expect(events.status).toBe(404);
    expect(requests).toHaveLength(1);
  });

  it("accepts each message once, runs one reply at a time, and discards a stopped reply", async () => {
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    steps = [async () => { await gate; return setup(); }];
    const first = message("Plan something");
    const { id } = await chat("ana").start("studio", { projectKey: null, message: first });
    expect((await chat("ana").start("studio", { projectKey: null, message: first })).id).toBe(id);
    await chat("ana").send("studio", id, first);
    await expect(chat("ana").send("studio", id, message("And another"))).rejects.toMatchObject({ status: 409 });

    const stopped = await chat("ana").stop("studio", id);
    expect(last(stopped).status).toBe("STOPPED");
    release();
    steps = [say("Picking this back up.")];
    await chat("ana").retry("studio", id);
    const retried = await settled("ana", id);
    expect(retried.messages.map(({ role, status }) => `${role} ${status}`)).toEqual(["user COMPLETE", "assistant COMPLETE"]);
    expect(cards(retried)).toEqual([]);
    await expect(chat("ana").retry("studio", id)).rejects.toMatchObject({ status: 409 });
  });

  it("recovers a reply whose server went away", async () => {
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    steps = [async () => { await gate; return say("Too late"); }];
    const { id } = await chat("ana").start("studio", { projectKey: null, message: message("Hello") });
    await (await getDb()).collection<{ _id: string }>("conversations").updateOne({ _id: id }, { $set: { "turn.leaseExpiresAt": "2000-01-01T00:00:00.000Z" } });
    const interrupted = await chat("ana").get("studio", id);
    expect(last(interrupted)).toMatchObject({ status: "FAILED", error: expect.stringContaining("interrupted") });
    steps = [say("Back again.")];
    await chat("ana").retry("studio", id);
    const recovered = await settled("ana", id);
    release();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((await chat("ana").get("studio", id)).messages).toEqual(recovered.messages);
  });

  it("lets the model correct a step once, then fails plainly", async () => {
    const corrected = await start("ana", "Plan a site", [setup({ team: ["m99"] }), setup(), say("Ready.")]);
    expect(titles(last(corrected))).toEqual(["DONE Proposed project setup"]);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failed = await start("ana", "Plan a site", [setup({ team: ["m99"] }), setup({ team: ["m99"] })]);
    expect(last(failed)).toMatchObject({ status: "FAILED", error: expect.stringContaining("try again") });
    expect(titles(last(failed))).toEqual(["FAILED Couldn't set up the project proposal"]);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Plan a site|Trail Explorer/);
    log.mockRestore();
  });

  it("never loses a card, whether its closing text fails or the reply is stopped", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const unfinished = await start("dev", "Plan a site", [setup()]);
    expect(last(unfinished).status).toBe("COMPLETE");
    expect(cards(unfinished)).toHaveLength(1);
    log.mockRestore();

    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    steps = [setup(), async () => { await gate; return say("Too late"); }];
    const { id } = await chat("dev").start("studio", { projectKey: null, message: message("Plan another site") });
    for (let attempt = 0; attempt < 200 && !cards(await chat("dev").get("studio", id)).length; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await chat("dev").stop("studio", id);
    steps = [say("Here's that setup.")];
    await chat("dev").retry("studio", id);
    release();
    const retried = await settled("dev", id);
    expect(cards(retried).map(({ state }) => state)).toEqual(["ACTIVE"]);
    expect(retried.messages.map(({ status }) => status)).toEqual(["COMPLETE", "STOPPED", "COMPLETE"]);
  });

  it("creates nothing when the project can't be created", async () => {
    const detail = await start("dev", "Build a trail app", [setup({ key: "ROLL" }), say("Ready.")]);
    const db = await getDb();
    const count = () => Promise.all(["projects", "projectMembers", "capacityWindows"].map((name) => db.collection(name).countDocuments()));
    const before = await count();
    const team = confirmation(detail).team.map((entry) => ({ ...entry, capacityPoints: 7 }));
    await expect(chat("dev").confirmProject("studio", detail.id, confirmation(detail, { key: "REG", team }))).rejects.toMatchObject({ code: "DUPLICATE_KEY" });
    await expect(chat("dev").confirmProject("studio", detail.id, confirmation(detail, { team: [{ userId: "stranger", role: "MEMBER" }] }))).rejects.toMatchObject({ status: 409 });
    expect(await count()).toEqual(before);
    expect((await chat("dev").get("studio", detail.id)).project).toBeNull();
  });

  it("sends steps live, in order, matching what is saved", async () => {
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    steps = [async () => { await gate; return call("get_team"); }, setup(), say("Ready.")];
    const { id } = await chat("dev").start("studio", { projectKey: null, message: message("Build a trail app") });
    const response = await fetch(`${baseUrl}/api/v1/workspaces/studio/conversations/${id}/events`, { headers: { Cookie: users.dev.cookie } });
    const reader = response.body!.getReader();
    let received = "";
    release();
    while (!received.includes("event: refresh")) {
      const { value, done } = await reader.read();
      if (done) break;
      received += new TextDecoder().decode(value);
    }
    await reader.cancel();
    const updates = received.split("\n").filter((line) => line.startsWith("data: {\"id\"")).map((line) => JSON.parse(line.slice(6)) as ConversationMessage);
    expect(updates.map((update) => titles(update).pop())).toEqual([
      "RUNNING Checking team capacity", expect.stringContaining("DONE Checked capacity"),
      "RUNNING Setting up the project proposal", "DONE Proposed project setup",
    ]);
    expect(titles(last(await settled("dev", id)))).toEqual(titles(updates[updates.length - 1]));
  });

  it("rechecks a plan when the team's workload changed after review", async () => {
    const detail = await planned("dev", "STALE");
    const plan = detail.plan!;
    const db = await getDb();
    await db.collection("capacityWindows").updateOne({ userId: "u_ana", windowStart: plan.windowStart }, { $set: { usablePoints: 0 } });
    const acknowledgedWarnings = plan.warnings.map(({ id }) => id);
    await expect(chat("dev").publishPlan("studio", detail.id, { revision: 1, acknowledgedWarnings })).rejects.toMatchObject({ code: "STALE_PLAN" });
    expect(await db.collection("issues").countDocuments({ projectKey: "STALE" })).toBe(0);
    const { windowStart, windowEnd, items: current } = plan;
    const rechecked = await chat("dev").savePlan("studio", detail.id, { revision: 1, windowStart, windowEnd, items: current });
    expect(rechecked.plan?.items.find(({ tempId }) => tempId === "t2")).toMatchObject({ assigneeId: null, unassignedReason: "INSUFFICIENT_CAPACITY" });

    steps = [
      // Removing t1 would leave t2 without its prerequisite, so this is sent back.
      call("revise_plan", { remove: ["t1"] }),
      call("revise_plan", { update: [{ ref: "t2", assignee: "none" }], remove: ["t3"] }), say("Done."),
    ];
    await chat("dev").send("studio", detail.id, message("Drop testing, and leave the page unassigned"));
    const revised = await settled("dev", detail.id);
    expect(revised.plan).toMatchObject({ revision: 3, author: "REGGIE" });
    expect(revised.plan?.items.map(({ tempId }) => tempId)).toEqual(["e1", "s1", "t1", "t2"]);

    // Work goes to exactly the person named, and an unknown name is never guessed.
    steps = [call("revise_plan", { update: [{ ref: "t2", assignee: "Anna" }] }), call("revise_plan", { update: [{ ref: "t2", assignee: "ana" }] }), say("Done.")];
    await chat("dev").send("studio", detail.id, message("Give the page to Ana after all"));
    const named = await settled("dev", detail.id);
    expect(named.plan?.items.find(({ tempId }) => tempId === "t2")).toMatchObject({ assigneeId: "u_ana", overrideReason: "Chosen by you in chat" });
    expect(cards(revised).filter(({ card, state }) => card.kind === "plan" && state === "ACTIVE")).toHaveLength(1);
  }, 20000);

  it("deletes a project with its issues and conversations", async () => {
    const db = await getDb();
    const { id } = (await db.collection("projects").findOne({ key: "REG" }))!;
    await db.collection<{ _id: string }>("conversations").insertOne({ _id: "conv_delete", projectId: id } as never);
    await db.collection("conversationMessages").insertOne({ conversationId: "conv_delete", seq: 1 });
    await expect(users.samira.api.deleteProject("studio", "REG")).rejects.toMatchObject({ status: 403 });
    await users.maya.api.deleteProject("studio", "REG");
    for (const name of ["projectMembers", "issues", "comments", "documents", "activityEvents", "conversations"]) {
      expect(await db.collection(name).countDocuments({ projectId: id }), name).toBe(0);
    }
    expect(await db.collection("conversationMessages").countDocuments({ conversationId: "conv_delete" })).toBe(0);
    expect(await db.collection("projects").countDocuments({ key: "DEM" })).toBe(1);
  });
});
