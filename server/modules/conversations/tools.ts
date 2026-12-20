import type { ClientSession, Db } from "mongodb";
import { z } from "zod";
import {
  CONVERSATION_LIMITS, ISSUE_PRIORITIES, STORY_POINT_SCALE, WorkspaceApiError,
  type ConversationCard, type DocumentRevision, type DraftPlanItem, type Issue, type Project, type StoryPointValue, type TeamCandidate,
} from "@shared/contracts";
import { evaluatePlan, planLeaves, removePlanItems, summarizePlan, type EvaluatedPlan } from "@shared/domain";
import type { GeminiTool } from "../../lib/gemini";
import { makeId } from "../../lib/crypto";
import type { PlannerScope } from "./access";
import { clip, memberRefs } from "./context";
import type { Stage } from "./prompts/planner";
import { conversations, plans, type ConversationDoc, type PlanDoc, type SourceDoc } from "./store";
import type { Team } from "./team";

/** The model can correct this, so the message is written for the model. */
export class ToolInputError extends Error {}

export type ToolContext = {
  db: Db;
  scope: PlannerScope;
  conversation: ConversationDoc;
  project: Project | null;
  plan: PlanDoc | null;
  sources: SourceDoc[];
  team: () => Promise<Team>;
};
type ToolResult = {
  response: object;
  title: string;
  card?: ConversationCard;
  /** Saved in the same transaction as the card. */
  commit?: (db: Db, session: ClientSession) => Promise<void>;
  plan?: PlanDoc;
};
type Tool = {
  declaration: GeminiTool;
  stages: Stage[];
  /** What the user sees while it runs, and if it fails. */
  running: (args: unknown, context: ToolContext) => string;
  failed: (args: unknown, context: ToolContext) => string;
  run: (args: unknown, context: ToolContext) => Promise<ToolResult>;
};

const ALL: Stage[] = ["discovery", "planning", "review", "published"];
const plural = (count: number, noun: string) => `${count} ${count === 1 ? noun : noun === "person" ? "people" : `${noun}s`}`;

function tool<T extends z.ZodTypeAny>(definition: Omit<Tool, "run"> & {
  schema: T; run: (args: z.output<T>, context: ToolContext) => Promise<ToolResult>;
}): Tool {
  const { schema, run, ...rest } = definition;
  return {
    ...rest,
    run: async (args, context) => {
      const parsed = schema.safeParse(args ?? {});
      if (!parsed.success) {
        throw new ToolInputError(parsed.error.issues.slice(0, 6).map(({ path, message }) => `${path.join(".") || "input"}: ${message}`).join("; "));
      }
      return run(parsed.data, context);
    },
  };
}

const text = (description: string) => ({ type: "string", description });
const list = (items: object, description: string) => ({ type: "array", items, description });
const object = (properties: Record<string, object>, required: string[] = []) => ({ type: "object", properties, required });

const refSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{1,24}$/, "use a short ref such as t1");
const pointsSchema = z.number().int().refine((value) => value === 0 || (STORY_POINT_SCALE as readonly number[]).includes(value), {
  message: "use 0, 1, 2, 3, 5, 8, 13 or 21",
}).transform((value) => (value || null) as StoryPointValue | null);
const prioritySchema = z.preprocess((value) => typeof value === "string" ? value.toUpperCase() : value, z.enum(ISSUE_PRIORITIES));
const itemFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000),
  acceptance: z.array(z.string().trim().min(1).max(500)).max(8),
  skill: z.string().trim().max(50),
  points: pointsSchema,
  priority: prioritySchema,
  depends_on: z.array(refSchema).max(20),
};
const newItemSchema = z.object({
  ref: refSchema,
  type: z.preprocess((value) => typeof value === "string" ? value.toLowerCase() : value, z.enum(["epic", "story", "task"])),
  parent: refSchema.nullish(),
  title: itemFields.title,
  description: itemFields.description.default(""),
  acceptance: itemFields.acceptance.default([]),
  skill: itemFields.skill.default(""),
  points: itemFields.points.default(0),
  priority: itemFields.priority.default("MEDIUM"),
  depends_on: itemFields.depends_on.default([]),
});
const itemProperties = {
  title: text("Short and specific, starting with a verb for tasks."),
  description: text("One to three sentences on what to do and why."),
  acceptance: list({ type: "string" }, "Observable checks. For stories and tasks."),
  skill: text("The one skill a task needs most. Empty for epics and stories."),
  points: { type: "integer", description: "Tasks only: 1, 2, 3, 5, 8, 13 or 21. Use 0 if unknown, and for epics and stories." },
  priority: { type: "string", enum: [...ISSUE_PRIORITIES] },
  depends_on: list({ type: "string" }, "Refs of tasks that must finish first."),
};
const itemDeclaration = object({
  ref: text("Unique short reference, such as e1, s1 or t1."),
  type: { type: "string", enum: ["epic", "story", "task"] },
  parent: text("Ref of the epic for a story, or of the story for a task. Leave out for epics."),
  ...itemProperties,
}, ["ref", "type", "title"]);

function toDraftItems(input: Array<z.output<typeof newItemSchema>>, existing: DraftPlanItem[] = []): DraftPlanItem[] {
  const types = new Map<string, string>(existing.map(({ tempId, type }) => [tempId, type === "EPIC" ? "epic" : type === "STORY" ? "story" : "task"]));
  for (const { ref, type } of input) {
    if (types.has(ref)) throw new ToolInputError(`ref ${ref} is used twice; every ref must be unique`);
    types.set(ref, type);
  }
  return input.map((item) => {
    const parent = item.parent ? types.get(item.parent) : undefined;
    if (item.parent && !parent) throw new ToolInputError(`${item.ref}: parent ${item.parent} doesn't exist`);
    if (item.type === "epic" && parent) throw new ToolInputError(`${item.ref}: an epic can't have a parent`);
    if (item.type === "story" && parent && parent !== "epic") throw new ToolInputError(`${item.ref}: a story's parent must be an epic`);
    if (item.type === "task" && parent === "task") throw new ToolInputError(`${item.ref}: a task's parent must be a story or an epic`);
    return {
      tempId: item.ref,
      type: item.type === "epic" ? "EPIC" : item.type === "story" ? "STORY" : parent === "story" ? "SUBTASK" : "TASK",
      title: item.title, description: item.description, parentTempId: item.parent ?? null,
      dependsOnTempIds: [...new Set(item.depends_on)], requirementIds: [], acceptanceCriteria: item.acceptance,
      requiredSkills: item.skill ? [item.skill.toLowerCase()] : [],
      priority: item.priority, priorityReason: "", storyPoints: item.points, estimateReason: "",
      assigneeId: null, assignmentReason: null, unassignedReason: null, alternativeAssigneeIds: [], overrideReason: null,
    };
  });
}

export function newPlanRevision(input: {
  conversation: Pick<ConversationDoc, "_id">; projectId: string; previous: PlanDoc | null; window: Team["window"];
  evaluated: EvaluatedPlan; author: PlanDoc["author"]; authorId: string;
}): PlanDoc {
  const { evaluated, window } = input;
  return {
    _id: makeId("plan"), conversationId: input.conversation._id, projectId: input.projectId,
    revision: (input.previous?.revision ?? 0) + 1, windowStart: window.start, windowEnd: window.end,
    ...evaluated, author: input.author, authorId: input.authorId, createdAt: new Date().toISOString(), publication: null,
  };
}

async function planResult(items: DraftPlanItem[], context: ToolContext, title: (tasks: number) => string): Promise<ToolResult> {
  const { project, conversation, scope } = context;
  if (!project) throw new ToolInputError("the user must confirm the project setup first");
  if (items.length > CONVERSATION_LIMITS.planItems) throw new ToolInputError(`use at most ${CONVERSATION_LIMITS.planItems} items`);
  const parents = new Set(items.map(({ parentTempId }) => parentTempId));
  const empty = items.filter(({ type, tempId, storyPoints }) => type === "STORY" && !parents.has(tempId) && !storyPoints);
  if (empty.length) {
    throw new ToolInputError(`these stories have no tasks: ${empty.map(({ tempId }) => tempId).join(", ")}. Set each task's parent to the story it belongs to, or leave the story out`);
  }
  const { members, window } = await context.team();
  const evaluated = evaluatePlan(items, members);
  if (evaluated.blockingErrors.length) throw new ToolInputError(evaluated.blockingErrors.join(" "));
  const plan = newPlanRevision({ conversation, projectId: project.id, previous: context.plan, window, evaluated, author: "REGGIE", authorId: scope.user.id });
  const summary = summarizePlan(plan.items, plan.revision);
  const names = new Map(members.map(({ userId, name }) => [userId, name]));
  return {
    title: title(summary.tasks),
    card: summary,
    plan,
    commit: async (db, session) => {
      await plans(db).insertOne(plan, { session });
      await conversations(db).updateOne({ _id: conversation._id }, { $set: { window } }, { session });
    },
    response: {
      shown_to_user: true, tasks: summary.tasks, points: summary.points, unassigned: summary.unassigned, warnings: plan.warnings.map(({ message }) => message),
      assignments: planLeaves(plan.items).map(({ tempId, assigneeId }) => ({ ref: tempId, assignee: assigneeId ? names.get(assigneeId) : null })),
    },
  };
}

/** A wrong guess would give work to the wrong person, so a name must match exactly one teammate. */
function findPerson(team: TeamCandidate[], requested: string): TeamCandidate {
  const wanted = requested.trim().toLowerCase();
  const exact = team.filter(({ name }) => name.toLowerCase() === wanted);
  const matches = exact.length ? exact : team.filter(({ name }) => name.toLowerCase().split(/\s+/)[0] === wanted);
  if (matches.length !== 1) {
    throw new ToolInputError(`${matches.length ? "more than one person is" : "nobody on the team is"} called "${requested}"; use a full name from: ${team.map(({ name }) => name).join(", ")}`);
  }
  return matches[0];
}

/** Find the file by ID or name, for both the title and the read. */
function findSource(args: unknown, { sources }: ToolContext): SourceDoc | undefined {
  const file = args && typeof args === "object" && "file" in args ? String(args.file) : "";
  return sources.find(({ _id, name }) => _id === file || name === file);
}

const SOURCE_PAGE = 16_000;

async function uniqueKey(db: Db, workspaceId: string, requested: string, name: string): Promise<string> {
  const letters = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^[0-9]+/, "");
  const base = [letters(requested), letters(name), "PROJECT"].find((value) => value.length >= 2)?.slice(0, 10) ?? "PROJECT";
  const taken = new Set((await db.collection<Project>("projects").find({ workspaceId }).project<Pick<Project, "key">>({ key: 1 }).toArray()).map(({ key }) => key));
  for (let suffix = 1; ; suffix++) {
    const key = suffix === 1 ? base : `${base.slice(0, 10 - String(suffix).length)}${suffix}`;
    if (!taken.has(key)) return key;
  }
}

export const TOOLS: Record<string, Tool> = {
  get_team: tool({
    stages: ALL,
    declaration: {
      name: "get_team",
      description: "Look up who can work on this, with their skills and the points they have free in the planning window. Use it before proposing a project or plan.",
      parametersJsonSchema: object({}),
    },
    schema: z.object({}),
    running: () => "Checking team capacity",
    failed: () => "Couldn't check team capacity",
    run: async (_args, context) => {
      const { members, window } = await context.team();
      const refs = memberRefs(members);
      return {
        title: `Checked capacity for ${plural(members.length, "person")}`,
        response: {
          planning_window: window,
          people: members.map((person) => ({
            ref: refs.get(person.userId), name: person.name, skills: person.skills,
            free_points: person.remainingPoints ?? "unknown", already_assigned_points: person.committedPoints,
          })),
        },
      };
    },
  }),

  read_source: tool({
    stages: ALL,
    declaration: {
      name: "read_source",
      description: "Read more of a file the user attached. Only needed when the file is marked as not complete in the app data.",
      parametersJsonSchema: object({ file: text("The file id."), offset: { type: "integer", description: "Character to start from." } }, ["file"]),
    },
    schema: z.object({ file: z.string().min(1), offset: z.number().int().nonnegative().default(0) }),
    running: (args, context) => `Reading ${findSource(args, context)?.name ?? "your file"}`,
    failed: (args, context) => `Couldn't read ${findSource(args, context)?.name ?? "your file"}`,
    run: async (args, context) => {
      const source = findSource(args, context);
      if (!source) throw new ToolInputError("that file isn't attached to this conversation");
      const end = args.offset + SOURCE_PAGE;
      return {
        title: `Read ${source.name}`,
        response: { file: source.name, text: source.text.slice(args.offset, end), next_offset: end < source.text.length ? end : null },
      };
    },
  }),

  get_project_state: tool({
    stages: ["planning", "review", "published"],
    declaration: {
      name: "get_project_state",
      description: "Look up the project's existing issues and requirement documents. Use it before drafting a plan, so you don't repeat work.",
      parametersJsonSchema: object({}),
    },
    schema: z.object({}),
    running: () => "Reviewing project details",
    failed: () => "Couldn't review project details",
    run: async (_args, { db, project }) => {
      if (!project) throw new ToolInputError("there is no project yet");
      const [issues, documents] = await Promise.all([
        db.collection<Issue>("issues").find({ projectId: project.id, archivedAt: null }).sort({ number: -1 }).limit(150).toArray(),
        db.collection<{ title: string; currentRevisionId: string }>("documents").find({ projectId: project.id }).limit(8).toArray(),
      ]);
      const revisions = await db.collection<DocumentRevision>("docRevisions")
        .find({ id: { $in: documents.map(({ currentRevisionId }) => currentRevisionId) } }).toArray();
      return {
        title: "Reviewed project details",
        response: {
          issues: issues.map(({ key, title, type, status, storyPoints }) => ({ key, title, type, status, points: storyPoints })),
          requirement_documents: documents.map(({ title, currentRevisionId }) => ({
            title, text: clip(revisions.find(({ id }) => id === currentRevisionId)?.markdown ?? "", 8000),
          })),
        },
      };
    },
  }),

  ask_questions: tool({
    stages: ALL,
    declaration: {
      name: "ask_questions",
      description: "Show the user a card with up to 3 questions whose answers would change the project or plan. They can pick an option or type their own answer.",
      parametersJsonSchema: object({
        questions: list(object({
          question: text("One clear question."),
          options: list({ type: "string" }, "2 to 4 short, likely answers."),
        }, ["question", "options"]), "The questions, most important first."),
      }, ["questions"]),
    },
    schema: z.object({
      questions: z.array(z.object({
        question: z.string().trim().min(1).max(300),
        options: z.array(z.string().trim().min(1).max(120)).max(5).default([]),
      })).min(1).max(3),
    }),
    running: () => "Preparing questions",
    failed: () => "Couldn't prepare questions",
    run: async ({ questions }) => ({
      title: `Prepared ${plural(questions.length, "question")}`,
      card: { kind: "questions", questions: questions.map((question, index) => ({ id: `q${index + 1}`, ...question, options: [...new Set(question.options)] })) },
      response: { shown_to_user: true },
    }),
  }),

  propose_project: tool({
    stages: ["discovery"],
    declaration: {
      name: "propose_project",
      description: "Show the user an editable project setup card with a suggested team. Call get_team first. They confirm it to create the project.",
      parametersJsonSchema: object({
        name: text("A short, specific project name."),
        key: text("2 to 6 capital letters, used in issue numbers."),
        objective: text("One or two sentences: what is being delivered, and for whom."),
        target_date: text("YYYY-MM-DD. Leave out unless the user stated a deadline. Never use the planning window's dates."),
        team: list({ type: "string" }, "Refs from get_team of people whose skills this project needs."),
      }, ["name", "key", "objective", "team"]),
    },
    schema: z.object({
      name: z.string().trim().min(1).max(100),
      key: z.string().trim().max(20),
      objective: z.string().trim().min(1).max(400),
      target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").or(z.literal("")).nullish(),
      team: z.array(z.string()).max(50).default([]),
    }),
    running: () => "Setting up the project proposal",
    failed: () => "Couldn't set up the project proposal",
    run: async (args, context) => {
      const { db, scope, conversation } = context;
      const { members, window } = await context.team();
      const refs = memberRefs(members);
      const unknown = args.team.filter((ref) => ![...refs.values()].includes(ref));
      if (unknown.length) throw new ToolInputError(`unknown team refs: ${unknown.join(", ")}; use refs from get_team`);
      const card: ConversationCard = {
        kind: "project_setup", name: args.name, key: await uniqueKey(db, scope.workspace.id, args.key, args.name),
        objective: args.objective, targetDate: args.target_date || null, windowStart: window.start, windowEnd: window.end, createdKey: null,
        team: members.map((person) => ({
          ...person,
          included: person.userId === scope.user.id || args.team.includes(refs.get(person.userId) ?? ""),
          role: person.userId === scope.user.id ? "LEAD" as const : "MEMBER" as const,
        })),
      };
      return {
        title: "Proposed project setup",
        card,
        commit: async (database, session) => {
          await conversations(database).updateOne({ _id: conversation._id }, { $set: { title: args.name } }, { session });
        },
        response: { shown_to_user: true, key: card.key, suggested_team: card.team.filter(({ included }) => included).map(({ name }) => name) },
      };
    },
  }),

  propose_plan: tool({
    stages: ["planning", "review", "published"],
    declaration: {
      name: "propose_plan",
      description: "Show the user a complete draft plan of epics, stories and tasks. Regista assigns people by skill and capacity. Call get_team and get_project_state first.",
      parametersJsonSchema: object({ items: list(itemDeclaration, "Every epic, story and task, parents before children.") }, ["items"]),
    },
    schema: z.object({ items: z.array(newItemSchema).min(1).max(CONVERSATION_LIMITS.planItems) }),
    running: () => "Drafting the work plan",
    failed: () => "Couldn't draft the work plan",
    run: async ({ items }, context) => planResult(toDraftItems(items), context, (tasks) => `Drafted ${plural(tasks, "task")}`),
  }),

  revise_plan: tool({
    stages: ["review"],
    declaration: {
      name: "revise_plan",
      description: "Change the current draft plan. Send only what changes; everything else stays as it is. To split a task, keep its ref, make it smaller and add new ones.",
      parametersJsonSchema: object({
        update: list(object({
          ref: text("Ref of the item to change."), ...itemProperties,
          assignee: text("Only when the user names a person: their full name from the team list, \"none\" to leave it unassigned, or \"auto\" to let Regista choose."),
        }, ["ref"]), "Items to change, with only the changed fields."),
        add: list(itemDeclaration, "New items. Parents can be existing refs."),
        remove: list({ type: "string" }, "Refs to remove. Removing a parent removes everything in it."),
      }),
    },
    schema: z.object({
      update: z.array(z.object({ ref: refSchema, assignee: z.string().trim().min(1) }).merge(z.object(itemFields)).partial().required({ ref: true })).default([]),
      add: z.array(newItemSchema).default([]),
      remove: z.array(refSchema).default([]),
    }).refine(({ update, add, remove }) => update.length + add.length + remove.length > 0, { message: "include at least one change" }),
    running: () => "Updating the plan",
    failed: () => "Couldn't update the plan",
    run: async ({ update, add, remove }, context) => {
      const { plan } = context;
      if (!plan || plan.publication) throw new ToolInputError("there is no draft plan to change");
      const existing = new Set(plan.items.map(({ tempId }) => tempId));
      const unknown = [...update.map(({ ref }) => ref), ...remove].filter((ref) => !existing.has(ref));
      if (unknown.length) throw new ToolInputError(`unknown refs: ${unknown.join(", ")}`);
      const { members } = await context.team();
      const changes = new Map(update.map((change) => [change.ref, change]));
      const edited = plan.items.map((item): DraftPlanItem => {
        const change = changes.get(item.tempId);
        if (!change) return item;
        const next: DraftPlanItem = {
          ...item,
          title: change.title ?? item.title,
          description: change.description ?? item.description,
          acceptanceCriteria: change.acceptance ?? item.acceptanceCriteria,
          requiredSkills: change.skill === undefined ? item.requiredSkills : change.skill ? [change.skill.toLowerCase()] : [],
          storyPoints: change.points === undefined ? item.storyPoints : change.points,
          priority: change.priority ?? item.priority,
          dependsOnTempIds: change.depends_on ?? item.dependsOnTempIds,
        };
        if (change.assignee === undefined) return next;
        if (change.assignee === "auto") return { ...next, assigneeId: null, overrideReason: null };
        if (change.assignee === "none") return { ...next, assigneeId: null, overrideReason: "Left unassigned at your request" };
        return { ...next, assigneeId: findPerson(members, change.assignee).userId, overrideReason: "Chosen by you in chat" };
      });
      const kept = removePlanItems(edited, remove);
      // Splitting a task must not quietly drop the order of the work that waited for it.
      const keptIds = new Set(kept.map(({ tempId }) => tempId));
      const unlinked = edited.filter(({ tempId, dependsOnTempIds }) => keptIds.has(tempId) && !changes.get(tempId)?.depends_on
        && dependsOnTempIds.some((id) => !keptIds.has(id))).map(({ tempId }) => tempId);
      if (unlinked.length) {
        throw new ToolInputError(`${unlinked.join(", ")} depended on an item you are removing. Keep your other changes, and add each of these to update with a new depends_on list: the replacement refs, or an empty list if nothing replaces it`);
      }
      return planResult([...kept, ...toDraftItems(add, kept)], context, () => `Updated ${plural(update.length + add.length + remove.length, "item")}`);
    },
  }),
};

export const toolsFor = (stage: Stage): GeminiTool[] =>
  Object.values(TOOLS).filter(({ stages }) => stages.includes(stage)).map(({ declaration }) => declaration);

export const isToolFailure = (error: unknown) => error instanceof ToolInputError || error instanceof WorkspaceApiError;
