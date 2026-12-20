import { z } from "zod";
import { DateOnlySchema, DraftPlanItemSchema, IsoTimestampSchema, PlanAllocationMemberRowSchema } from "./dto";

export const CONVERSATION_LIMITS = {
  message: 10000, attachment: 35000, attachments: 10, sourceTotal: 100000, planItems: 120,
} as const;

/** What the user is looking at. Loaded per message with their own permissions, and never stored. */
export const PageContextSchema = z.object({
  label: z.string().min(1).max(160),
  path: z.string().max(1000),
  /** JSON of what the page shows. */
  data: z.string().max(60000),
});
export type PageContext = z.infer<typeof PageContextSchema>;

const idSchema = z.string().min(1).max(80);

/** A person who can be picked for a project. Never includes an email address. */
export const TeamCandidateSchema = z.object({
  userId: z.string(),
  name: z.string(),
  initials: z.string(),
  avatarColor: z.string(),
  avatarUrl: z.string().optional(),
  skills: z.array(z.string()),
  usablePoints: z.number().int().nullable(),
  committedPoints: z.number().int().nonnegative(),
  unestimatedCount: z.number().int().nonnegative(),
  remainingPoints: z.number().int().nullable(),
});
export type TeamCandidate = z.infer<typeof TeamCandidateSchema>;

const questionSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
});

export const ConversationCardSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("questions"), questions: z.array(questionSchema) }),
  z.object({
    kind: z.literal("project_setup"),
    name: z.string(),
    key: z.string(),
    objective: z.string(),
    targetDate: DateOnlySchema.nullable(),
    windowStart: DateOnlySchema,
    windowEnd: DateOnlySchema,
    team: z.array(TeamCandidateSchema.extend({ included: z.boolean(), role: z.enum(["LEAD", "MEMBER"]) })),
    createdKey: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("plan"),
    revision: z.number().int().positive(),
    epics: z.number().int(),
    tasks: z.number().int(),
    points: z.number().int(),
    unassigned: z.number().int(),
  }),
]);
export type ConversationCard = z.infer<typeof ConversationCardSchema>;
export type QuestionsCard = Extract<ConversationCard, { kind: "questions" }>;
export type ProjectSetupCard = Extract<ConversationCard, { kind: "project_setup" }>;
export type PlanCard = Extract<ConversationCard, { kind: "plan" }>;

export const ActivityPartSchema = z.object({
  type: z.literal("activity"),
  id: z.string(),
  title: z.string(),
  status: z.enum(["RUNNING", "DONE", "FAILED", "STOPPED"]),
  startedAt: IsoTimestampSchema,
  endedAt: IsoTimestampSchema.nullable(),
});
export type ActivityPart = z.infer<typeof ActivityPartSchema>;

export const CardPartSchema = z.object({
  type: z.literal("card"),
  id: z.string(),
  state: z.enum(["ACTIVE", "RESOLVED", "SUPERSEDED"]),
  card: ConversationCardSchema,
});
export type CardPart = z.infer<typeof CardPartSchema>;

export const MessagePartSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("attachment"), sourceId: z.string(), name: z.string(), size: z.number().int() }),
  z.object({
    type: z.literal("event"),
    text: z.string(),
    links: z.array(z.object({ label: z.string(), href: z.string() })),
  }),
  ActivityPartSchema,
  CardPartSchema,
]);
export type MessagePart = z.infer<typeof MessagePartSchema>;

export const ConversationMessageSchema = z.object({
  id: z.string(),
  seq: z.number().int().positive(),
  role: z.enum(["user", "assistant", "event"]),
  status: z.enum(["COMPLETE", "RUNNING", "FAILED", "STOPPED"]),
  parts: z.array(MessagePartSchema),
  error: z.string().nullable(),
  /** The page a side panel message was sent from. */
  page: z.string().optional(),
  createdAt: IsoTimestampSchema,
  endedAt: IsoTimestampSchema.nullable(),
});
export type ConversationMessage = z.infer<typeof ConversationMessageSchema>;

export const ConversationPlanSchema = z.object({
  id: z.string(),
  revision: z.number().int().positive(),
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  items: z.array(DraftPlanItemSchema),
  ledger: z.array(PlanAllocationMemberRowSchema),
  warnings: z.array(z.object({ id: z.string(), message: z.string() })),
  blockingErrors: z.array(z.string()),
  author: z.enum(["REGGIE", "USER"]),
  createdAt: IsoTimestampSchema,
  publication: z.object({
    publishedAt: IsoTimestampSchema,
    issues: z.array(z.object({ tempId: z.string(), issueId: z.string(), issueKey: z.string() })),
  }).nullable(),
});
export type ConversationPlan = z.infer<typeof ConversationPlanSchema>;

export type ConversationSummary = {
  id: string;
  title: string;
  project: { key: string; name: string } | null;
  running: boolean;
  updatedAt: string;
};
export type ConversationDetail = ConversationSummary & {
  messages: ConversationMessage[];
  plan: ConversationPlan | null;
  pollForUpdates?: boolean;
};

export const SendMessageInputSchema = z.object({
  clientMessageId: z.string().uuid(),
  text: z.string().trim().max(CONVERSATION_LIMITS.message, "Keep each message under 10,000 characters."),
  attachments: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    text: z.string().trim().min(1).max(CONVERSATION_LIMITS.attachment),
  })).max(CONVERSATION_LIMITS.attachments).default([]),
  page: PageContextSchema.optional(),
}).refine(({ text, attachments }) => Boolean(text || attachments.length), { message: "Write a message or attach a file." });
export type SendMessageInput = z.infer<typeof SendMessageInputSchema>;

export const StartConversationInputSchema = z.object({
  projectKey: z.string().max(10).nullable().default(null),
  /** PLAN creates projects and plans. PAGE answers questions from the side panel. */
  kind: z.enum(["PLAN", "PAGE"]).optional(),
  message: SendMessageInputSchema,
});
export type StartConversationInput = z.infer<typeof StartConversationInputSchema>;

export const ConfirmProjectInputSchema = z.object({
  cardId: idSchema,
  name: z.string().trim().min(1, "Give the project a name.").max(100),
  key: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,9}$/, "Use 2–10 letters or numbers, starting with a letter."),
  objective: z.string().trim().max(400),
  targetDate: DateOnlySchema.nullable(),
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  timezone: z.string().min(1).max(80).default("UTC"),
  team: z.array(z.object({
    userId: idSchema,
    role: z.enum(["LEAD", "MEMBER"]),
    /** Set only when the lead enters capacity on the card. */
    capacityPoints: z.number().int().min(0).max(999).optional(),
  })).max(50),
}).refine(({ windowStart, windowEnd }) => windowStart <= windowEnd, {
  message: "The planning window must end on or after its start date.", path: ["windowEnd"],
});
export type ConfirmProjectInput = z.infer<typeof ConfirmProjectInputSchema>;

export const SavePlanInputSchema = z.object({
  revision: z.number().int().positive(),
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  items: z.array(DraftPlanItemSchema).min(1, "Keep at least one task in the plan.").max(CONVERSATION_LIMITS.planItems),
}).refine(({ windowStart, windowEnd }) => windowStart <= windowEnd, {
  message: "The planning window must end on or after its start date.", path: ["windowEnd"],
});
export type SavePlanInput = z.infer<typeof SavePlanInputSchema>;

export const PublishConversationPlanInputSchema = z.object({
  revision: z.number().int().positive(),
  acknowledgedWarnings: z.array(z.string()).max(200),
});
export type PublishConversationPlanInput = z.infer<typeof PublishConversationPlanInputSchema>;

const pagePath = z.string().max(1000).optional();

/** Browser → Remix action. `page` is only a path: the route loads its data. The route forwards each operation through WorkspaceApi. */
export const ConversationActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("start"), page: pagePath, input: StartConversationInputSchema }),
  z.object({ op: z.literal("send"), id: idSchema, page: pagePath, input: SendMessageInputSchema }),
  z.object({ op: z.literal("stop"), id: idSchema }),
  z.object({ op: z.literal("retry"), id: idSchema, page: pagePath }),
  z.object({ op: z.literal("confirm-project"), id: idSchema, input: ConfirmProjectInputSchema }),
  z.object({ op: z.literal("save-plan"), id: idSchema, input: SavePlanInputSchema }),
  z.object({ op: z.literal("publish"), id: idSchema, input: PublishConversationPlanInputSchema }),
]);
export type ConversationAction = z.input<typeof ConversationActionSchema>;
