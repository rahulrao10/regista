import { z } from "zod";
import { IssueSchema, UserSchema } from "./dto";
import { ProjectRoleSchema, WorkspaceRoleSchema } from "./enums";

/** Personal details people write about themselves. Kept out of User so they don't travel with every name. */
export type ProfileFields = {
  jobTitle: string | null;
  bio: string | null;
  workingWithMe: string | null;
  timezone: string | null;
  /** Goes up with every save, to catch edits made in two places. */
  profileVersion: number;
};

export const PROFILE_LIMITS = { name: 80, jobTitle: 80, bio: 400, workingWithMe: 1000 } as const;
export const PEOPLE_PAGE_SIZE = 24;

export const PersonSummarySchema = UserSchema.pick({ id: true, name: true, initials: true, avatarColor: true, avatarUrl: true }).extend({
  jobTitle: z.string().nullable(),
});
export type PersonSummary = z.infer<typeof PersonSummarySchema>;

const projectRef = z.object({ key: z.string(), name: z.string() });

export const DirectoryPersonSchema = PersonSummarySchema.extend({
  skills: z.array(z.string()),
  projects: z.array(projectRef),
});
export type DirectoryPerson = z.infer<typeof DirectoryPersonSchema>;

export const PeopleDirectorySchema = z.object({
  people: z.array(DirectoryPersonSchema),
  /** People matching the filters. */
  total: z.number().int().nonnegative(),
  /** People this viewer can find with no filters. */
  visibleTotal: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageCount: z.number().int().positive(),
  /** Filter options, built only from what the viewer can see. */
  projects: z.array(projectRef),
  skills: z.array(z.string()),
});
export type PeopleDirectory = z.infer<typeof PeopleDirectorySchema>;

export type PeopleFilters = { q?: string; project?: string; skill?: string; page?: number };

export const MemberPreviewSchema = PersonSummarySchema.extend({
  workspaceRole: WorkspaceRoleSchema,
  timezone: z.string().nullable(),
  skills: z.array(z.string()).max(3),
});
export type MemberPreview = z.infer<typeof MemberPreviewSchema>;

export const MemberIssueSchema = IssueSchema.pick({
  id: true, key: true, projectKey: true, type: true, title: true, status: true, priority: true, dueDate: true, updatedAt: true,
});
export type MemberIssue = z.infer<typeof MemberIssueSchema>;

export const MemberProfileSchema = PersonSummarySchema.extend({
  isSelf: z.boolean(),
  email: z.string(),
  workspaceRole: WorkspaceRoleSchema,
  bio: z.string().nullable(),
  workingWithMe: z.string().nullable(),
  timezone: z.string().nullable(),
  skills: z.array(z.string()),
  projects: z.array(projectRef.extend({ role: ProjectRoleSchema })),
  recentWork: z.array(MemberIssueSchema),
});
export type MemberProfile = z.infer<typeof MemberProfileSchema>;

export const OwnProfileSchema = z.object({
  name: z.string(),
  email: z.string(),
  jobTitle: z.string().nullable(),
  bio: z.string().nullable(),
  workingWithMe: z.string().nullable(),
  timezone: z.string().nullable(),
  version: z.number().int().nonnegative(),
});
export type OwnProfile = z.infer<typeof OwnProfileSchema>;

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const optionalText = (max: number) =>
  z.string().trim().max(max, `Use ${max} characters or fewer.`).nullable().transform((value) => value || null);

/** Anything else in the request, such as a role or another person's ID, is rejected. */
export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(PROFILE_LIMITS.name, `Use ${PROFILE_LIMITS.name} characters or fewer.`),
  jobTitle: optionalText(PROFILE_LIMITS.jobTitle),
  bio: optionalText(PROFILE_LIMITS.bio),
  workingWithMe: optionalText(PROFILE_LIMITS.workingWithMe),
  timezone: z.string().nullable().transform((value) => value || null)
    .refine((value) => value === null || isTimeZone(value), "Choose a timezone from the list."),
  expectedVersion: z.number().int().nonnegative(),
}).strict();
export type UpdateProfileInput = z.input<typeof UpdateProfileSchema>;

/** A base64 JPEG, about 200 KB at most. The app sends far smaller ones. */
export const PhotoSchema = z.string()
  .max(270_000, "This picture is too large.")
  .regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/, "Only JPEG pictures can be saved.");
export type Photo = { image: string };
export const photoPath = (photoId: string) => `/photos/${photoId}`;

export const MEMBER_ACTIVITY_LIMIT = 20;
