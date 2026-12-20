import { z } from "zod";

const draftSource = z.object({
  source: z.string().trim().min(1).max(240),
  text: z.string().trim().min(1).max(35000),
});
export const ProjectDraftRequestSchema = z.object({
  title: z.string().trim().min(1).max(100),
  sources: z.array(draftSource).min(1).max(16).refine((sources) => sources.reduce((sum, source) => sum + source.text.length, 0) <= 100000, {
    message: "Use at most 100,000 characters of requirements per draft.",
  }),
});
export type ProjectDraftRequest = z.infer<typeof ProjectDraftRequestSchema>;

const projectBriefFields = z.object({
  title: ProjectDraftRequestSchema.shape.title,
  brief: z.string().trim().min(1, "Add a project brief before accepting it.").max(400),
  description: z.string().trim().max(5000),
  attachments: z.array(draftSource).max(15),
  conversation: z.string().trim().max(35000),
});
export const AcceptedProjectBriefSchema = projectBriefFields.refine((input) => ProjectDraftRequestSchema.safeParse(projectDraftPrompt(input)).success, {
  message: "Use at most 16 sources and 100,000 characters of requirements per draft.",
});
export type AcceptedProjectBrief = z.infer<typeof projectBriefFields>;

export function projectDraftPrompt(input: AcceptedProjectBrief): ProjectDraftRequest {
  return {
    title: input.title,
    sources: [
      { source: "Project brief", text: [input.brief, input.description].filter(Boolean).join("\n") },
      ...input.attachments,
      ...(input.conversation ? [{ source: "Reggie conversation", text: input.conversation }] : []),
    ],
  };
}

export const ProjectDraftVersionSchema = z.object({
  id: z.string().uuid(),
  revision: z.number().int().nonnegative(),
});
export type ProjectDraftVersion = z.infer<typeof ProjectDraftVersionSchema>;
export const SaveProjectBriefSchema = ProjectDraftVersionSchema.extend({ brief: AcceptedProjectBriefSchema });
export type SaveProjectBrief = z.infer<typeof SaveProjectBriefSchema>;

export const ReviewProjectDraftSchema = ProjectDraftVersionSchema.extend({
  titles: z.record(z.string().regex(/^(?:epic-\d+|story-\d+-\d+|task-\d+-\d+-\d+)$/), z.string().trim().min(1).max(160))
    .refine((titles) => Object.keys(titles).length <= 148),
});
export type ReviewProjectDraft = z.infer<typeof ReviewProjectDraftSchema>;

export const ProjectDraftActionSchema = z.discriminatedUnion("action", [
  SaveProjectBriefSchema.extend({ action: z.literal("accept") }),
  ProjectDraftVersionSchema.extend({ action: z.literal("plan") }),
  ReviewProjectDraftSchema.extend({ action: z.literal("review") }),
]);
export type ProjectDraftAction = z.infer<typeof ProjectDraftActionSchema>;

export type PreviewPerson = {
  id: string;
  name: string;
  skills: string[];
  remaining: number | null;
};
export type PreviewTask = {
  id: string;
  type: "SUBTASK";
  title: string;
  skill: string;
  points: number | null;
  assigneeId: string | null;
};
export type PreviewStory = {
  id: string;
  type: "STORY";
  title: string;
  source: string;
  tasks: PreviewTask[];
};
export type PreviewEpic = { id: string; type: "EPIC"; title: string; stories: PreviewStory[] };

export type ProjectDraftResult = {
  plan: PreviewEpic[];
  team: PreviewPerson[];
  questions: string[];
  window?: { start: string; end: string };
};

export type ProjectDraftSummary = ProjectDraftVersion & { title: string; updatedAt: string };
export type SavedProjectDraft = ProjectDraftVersion & {
  brief: AcceptedProjectBrief;
  result: ProjectDraftResult | null;
  reviewed: boolean;
};
