import { z } from "zod";
import {
  EffectiveRoleSchema,
  IssueGroupBySchema,
  IssuePrioritySchema,
  IssueProvenanceKindSchema,
  IssueResolutionSchema,
  IssueSortFieldSchema,
  IssueStatusSchema,
  IssueTypeSchema,
  PlanFindingSeveritySchema,
  PlanFindingStatusSchema,
  PlanRunStatusSchema,
  ProjectRoleSchema,
  STORY_POINT_SCALE,
  StoryPointsSchema,
  UnassignedReasonCodeSchema,
  WorkspaceRoleSchema,
} from "./enums";

export const DateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export const IsoTimestampSchema = z.string().min(10);

export const TagStringSchema = z
  .string()
  .trim()
  .min(1, "Tag cannot be empty")
  .max(50, "Tag must be at most 50 characters");

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().min(1),
  initials: z.string().min(1).max(3),
  avatarColor: z.string(),
  avatarUrl: z.string().optional(),
  active: z.boolean(),
});
export type User = z.infer<typeof UserSchema>;

export const WorkspaceMemberSchema = z.object({
  workspaceId: z.string(),
  userId: z.string(),
  role: WorkspaceRoleSchema,
  active: z.boolean(),
  joinedAt: IsoTimestampSchema,
});
export type WorkspaceMember = z.infer<typeof WorkspaceMemberSchema>;

export const WorkspaceInviteSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  email: z.string().email(),
  role: WorkspaceRoleSchema,
  invitedById: z.string(),
  status: z.enum(["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"]),
  expiresAt: IsoTimestampSchema,
  createdAt: IsoTimestampSchema,
});
export type WorkspaceInvite = z.infer<typeof WorkspaceInviteSchema>;

export const WorkspaceSchema = z.object({
  id: z.string(),
  key: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(80),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

export const ProjectSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  key: z
    .string()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, "Project key must be 2–10 uppercase alphanumeric characters"),
  name: z.string().min(1).max(100),
  objective: z.string().max(400),
  description: z.string().max(5000),
  timezone: z.string().min(1),
  targetDate: DateOnlySchema.nullable(),
  seq: z.number().int().nonnegative(),
  pointScale: z.array(z.number().int().positive()).default([...STORY_POINT_SCALE]),
  active: z.boolean(),
  archivedAt: IsoTimestampSchema.nullable(),
  contextVersion: z.number().int().positive(),
  memberCount: z.number().int().nonnegative().optional(),
  openIssueCount: z.number().int().nonnegative().optional(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type Project = z.infer<typeof ProjectSchema>;

export const ProjectMemberSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  userId: z.string(),
  role: ProjectRoleSchema,
  active: z.boolean(),
  skillTags: z.array(TagStringSchema).max(20),
  availabilityNotes: z.string().max(240).default(""),
  version: z.number().int().positive(),
});
export type ProjectMember = z.infer<typeof ProjectMemberSchema>;

export const CapacityWindowSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  userId: z.string(),
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  usablePoints: z.number().int().nonnegative().nullable(),
  availabilityPercent: z.number().int().min(0).max(100).default(100),
  timeOffSummary: z.string().max(200).default(""),
  version: z.number().int().positive(),
});
export type CapacityWindow = z.infer<typeof CapacityWindowSchema>;

export const ProjectMemberDetailSchema = ProjectMemberSchema.extend({
  user: UserSchema,
  capacityWindow: CapacityWindowSchema.nullable().optional(),
  committedPoints: z.number().int().nonnegative().optional(),
  unestimatedCount: z.number().int().nonnegative().optional(),
  remainingPoints: z.number().int().nullable().optional(),
});
export type ProjectMemberDetail = z.infer<typeof ProjectMemberDetailSchema>;

export const IssueProvenanceSchema = z.object({
  kind: IssueProvenanceKindSchema,
  runId: z.string().nullable().default(null),
  revisionId: z.string().nullable().default(null),
  draftItemId: z.string().nullable().default(null),
  requirementRefs: z.array(z.string()).default([]),
});
export type IssueProvenance = z.infer<typeof IssueProvenanceSchema>;

export const IssueSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  projectKey: z.string(),
  key: z.string(),
  number: z.number().int().positive(),
  title: z.string().trim().min(1).max(160),
  description: z.string().max(20000),
  type: IssueTypeSchema,
  status: IssueStatusSchema,
  priority: IssuePrioritySchema,
  storyPoints: StoryPointsSchema,
  assigneeId: z.string().nullable(),
  reporterId: z.string(),
  parentId: z.string().nullable(),
  dependsOn: z.array(z.string()),
  acceptanceCriteria: z.array(z.string().trim().min(1).max(500)),
  labels: z.array(TagStringSchema).max(20),
  requiredSkills: z.array(TagStringSchema).max(20),
  startDate: DateOnlySchema.nullable(),
  dueDate: DateOnlySchema.nullable(),
  resolution: IssueResolutionSchema.nullable(),
  rank: z.number(),
  version: z.number().int().positive(),
  provenance: IssueProvenanceSchema,
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
  completedAt: IsoTimestampSchema.nullable(),
  closedAt: IsoTimestampSchema.nullable(),
  archivedAt: IsoTimestampSchema.nullable(),
  // Derived read-model projections
  isBlocked: z.boolean().optional(),
  unresolvedBlockerKeys: z.array(z.string()).optional(),
});
export type Issue = z.infer<typeof IssueSchema>;

export const CommentSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  issueId: z.string(),
  authorId: z.string(),
  authorName: z.string().optional(),
  authorInitials: z.string().optional(),
  authorColor: z.string().optional(),
  body: z.string().trim().min(1).max(10000),
  version: z.number().int().positive(),
  editedAt: IsoTimestampSchema.nullable(),
  deletedAt: IsoTimestampSchema.nullable(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type Comment = z.infer<typeof CommentSchema>;

export const ActivityFieldDiffSchema = z.object({
  field: z.string(),
  before: z.string().nullable(),
  after: z.string().nullable(),
});
export type ActivityFieldDiff = z.infer<typeof ActivityFieldDiffSchema>;

export const ActivityEventSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  projectKey: z.string().optional(),
  issueId: z.string().nullable(),
  issueKey: z.string().nullable().optional(),
  issueTitle: z.string().nullable().optional(),
  action: z.string(),
  actorId: z.string(),
  actorName: z.string(),
  reason: z.string().nullable().optional(),
  diffs: z.array(ActivityFieldDiffSchema),
  createdAt: IsoTimestampSchema,
});
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;

/** Changes whenever a project's data does, so open pages know when to reload. */
export type ProjectVersion = { contextVersion: number; lastEventId: string | null };

/** Enough to pick a parent and check status rules. Full issues load where they are shown. */
export type IssueSummary = Pick<Issue, "id" | "key" | "title" | "type" | "status" | "resolution" | "parentId" | "archivedAt">;

export const IssueDetailSchema = z.object({
  issue: IssueSchema,
  parent: IssueSchema.nullable(),
  children: z.array(IssueSchema),
  blockers: z.array(IssueSchema),
  dependents: z.array(IssueSchema),
  comments: z.array(CommentSchema),
  activity: z.array(ActivityEventSchema),
  assignee: UserSchema.nullable(),
  reporter: UserSchema,
});
export type IssueDetail = z.infer<typeof IssueDetailSchema>;

export const RequirementRefSchema = z.object({
  id: z.string(),
  section: z.string(),
  summary: z.string(),
  category: z.enum([
    "FUNCTIONAL",
    "QUALITY",
    "CONSTRAINT",
    "EXCLUSION",
    "MILESTONE",
    "UNRESOLVED",
  ]),
});
export type RequirementRef = z.infer<typeof RequirementRefSchema>;

export const DocumentRevisionSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  revision: z.number().int().positive(),
  title: z.string().min(1).max(160),
  markdown: z.string().max(100000),
  changeSummary: z.string().max(300),
  goal: z.string().max(1000).default(""),
  scopeSummary: z.string().max(2000).default(""),
  exclusions: z.string().max(2000).default(""),
  constraints: z.string().max(2000).default(""),
  openQuestions: z.array(z.string()).default([]),
  targetDate: DateOnlySchema.nullable().default(null),
  requirementRefs: z.array(RequirementRefSchema).default([]),
  authorId: z.string(),
  authorName: z.string(),
  contentHash: z.string(),
  createdAt: IsoTimestampSchema,
});
export type DocumentRevision = z.infer<typeof DocumentRevisionSchema>;

export const RequirementDocumentSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  title: z.string().min(1).max(160),
  currentRevisionId: z.string(),
  currentRevision: DocumentRevisionSchema,
  revisions: z.array(DocumentRevisionSchema),
  linkedIssueCounts: z.record(z.number().int().nonnegative()).default({}),
  version: z.number().int().positive(),
  updatedAt: IsoTimestampSchema,
});
export type RequirementDocument = z.infer<typeof RequirementDocumentSchema>;

export const PlanFindingSchema = z.object({
  id: z.string(),
  requirementRefs: z.array(z.string()),
  severity: PlanFindingSeveritySchema,
  category: z.string(),
  evidence: z.string(),
  question: z.string(),
  suggestedAssumption: z.string().nullable(),
  waivable: z.boolean(),
  status: PlanFindingStatusSchema,
  resolutionText: z.string().nullable(),
  resolvedByName: z.string().nullable(),
  resolvedAt: IsoTimestampSchema.nullable(),
});
export type PlanFinding = z.infer<typeof PlanFindingSchema>;

export const DraftPlanItemSchema = z.object({
  tempId: z.string(),
  type: IssueTypeSchema,
  title: z.string().min(1).max(160),
  description: z.string().max(20000),
  parentTempId: z.string().nullable(),
  dependsOnTempIds: z.array(z.string()),
  requirementIds: z.array(z.string()),
  acceptanceCriteria: z.array(z.string()),
  requiredSkills: z.array(z.string()),
  priority: IssuePrioritySchema,
  priorityReason: z.string(),
  storyPoints: StoryPointsSchema,
  estimateReason: z.string(),
  assigneeId: z.string().nullable(),
  assignmentReason: z.string().nullable(),
  unassignedReason: UnassignedReasonCodeSchema.nullable(),
  alternativeAssigneeIds: z.array(z.string()).default([]),
  overrideReason: z.string().nullable().default(null),
});
export type DraftPlanItem = z.infer<typeof DraftPlanItemSchema>;

export const PlanAllocationMemberRowSchema = z.object({
  userId: z.string(),
  userName: z.string(),
  initials: z.string(),
  avatarColor: z.string(),
  avatarUrl: z.string().optional(),
  skills: z.array(z.string()),
  usableCapacity: z.number().int().nullable(),
  baselineCommittedPoints: z.number().int().nonnegative(),
  proposedPoints: z.number().int().nonnegative(),
  residualPoints: z.number().int().nullable(),
  unestimatedBaselineCount: z.number().int().nonnegative(),
  overloaded: z.boolean(),
});
export type PlanAllocationMemberRow = z.infer<typeof PlanAllocationMemberRowSchema>;

export const PlanRevisionSchema = z.object({
  id: z.string(),
  runId: z.string(),
  revision: z.number().int().positive(),
  proposalHash: z.string(),
  snapshotId: z.string(),
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  items: z.array(DraftPlanItemSchema),
  coverage: z.object({
    inScope: z.number().int().nonnegative(),
    mapped: z.number().int().nonnegative(),
    approvedExceptions: z.number().int().nonnegative(),
  }),
  validation: z.object({
    blockingErrors: z.array(z.string()),
    warnings: z.array(
      z.object({
        id: z.string(),
        message: z.string(),
        itemTempId: z.string().nullable().optional(),
      })
    ),
  }),
  allocationLedger: z.array(PlanAllocationMemberRowSchema),
  authorId: z.string(),
  authorName: z.string(),
  createdAt: IsoTimestampSchema,
});
export type PlanRevision = z.infer<typeof PlanRevisionSchema>;

export const PlanPublicationSchema = z.object({
  id: z.string(),
  runId: z.string(),
  revision: z.number().int().positive(),
  idempotencyKey: z.string(),
  approvedById: z.string(),
  approvedByName: z.string(),
  acknowledgedWarnings: z.array(z.string()),
  issueMapping: z.array(
    z.object({
      tempId: z.string(),
      issueId: z.string(),
      issueKey: z.string(),
    })
  ),
  publishedAt: IsoTimestampSchema,
});
export type PlanPublication = z.infer<typeof PlanPublicationSchema>;

export const PlanRunSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  title: z.string(),
  status: PlanRunStatusSchema,
  requestedById: z.string(),
  requestedByName: z.string(),
  sourceDocRevisionIds: z.array(z.string()),
  snapshotId: z.string(),
  snapshotStale: z.boolean().default(false),
  staleReasons: z.array(z.string()).default([]),
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  latestRevisionNumber: z.number().int().nonnegative(),
  errorMessage: z.string().nullable().default(null),
  findings: z.array(PlanFindingSchema),
  revisions: z.array(PlanRevisionSchema),
  publication: PlanPublicationSchema.nullable(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type PlanRun = z.infer<typeof PlanRunSchema>;

export const NotificationSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  recipientId: z.string(),
  eventId: z.string(),
  type: z.enum(["ASSIGNED", "PLAN_PUBLISHED", "COMMENT", "BLOCKED"]),
  title: z.string(),
  body: z.string(),
  targetUrl: z.string(),
  readAt: IsoTimestampSchema.nullable(),
  createdAt: IsoTimestampSchema,
});
export type Notification = z.infer<typeof NotificationSchema>;

export const WorkloadRowSchema = z.object({
  userId: z.string().nullable(),
  name: z.string(),
  initials: z.string(),
  avatarColor: z.string(),
  avatarUrl: z.string().optional(),
  openLeafCount: z.number().int().nonnegative(),
  estimatedPoints: z.number().int().nonnegative(),
  unestimatedCount: z.number().int().nonnegative(),
  usableCapacity: z.number().int().nullable().optional(),
  remainingCapacity: z.number().int().nullable().optional(),
  capacityStatus: z.enum(["OK", "OVERLOADED", "UNKNOWN"]).optional(),
});
export type WorkloadRow = z.infer<typeof WorkloadRowSchema>;

export const EpicProgressRowSchema = z.object({
  epicId: z.string(),
  epicKey: z.string(),
  epicTitle: z.string(),
  completedLeaves: z.number().int().nonnegative(),
  activeLeaves: z.number().int().nonnegative(),
  cancelledLeaves: z.number().int().nonnegative(),
  inProgressLeaves: z.number().int().nonnegative(),
  todoLeaves: z.number().int().nonnegative(),
  percentComplete: z.number().int().min(0).max(100),
});
export type EpicProgressRow = z.infer<typeof EpicProgressRowSchema>;

export const OverviewMetricsSchema = z.object({
  windowReferenceDate: DateOnlySchema,
  counters: z.object({
    completedLast7d: z.number().int().nonnegative(),
    updatedLast7d: z.number().int().nonnegative(),
    createdLast7d: z.number().int().nonnegative(),
    dueNext7d: z.number().int().nonnegative(),
    overdueCount: z.number().int().nonnegative(),
  }),
  totalInScope: z.number().int().nonnegative(),
  statusDistribution: z.array(
    z.object({
      status: IssueStatusSchema,
      count: z.number().int().nonnegative(),
      percent: z.number(),
    })
  ),
  priorityDistribution: z.array(
    z.object({
      priority: IssuePrioritySchema,
      count: z.number().int().nonnegative(),
      percent: z.number(),
    })
  ),
  typeDistribution: z.array(
    z.object({
      type: IssueTypeSchema,
      count: z.number().int().nonnegative(),
      percent: z.number(),
    })
  ),
  workload: z.array(WorkloadRowSchema),
  epicProgress: z.array(EpicProgressRowSchema),
  recentActivity: z.array(ActivityEventSchema),
  planningAttention: z.object({
    latestRunId: z.string().nullable(),
    latestRunStatus: PlanRunStatusSchema.nullable(),
    latestRunTitle: z.string().nullable(),
    pendingBlockersCount: z.number().int().nonnegative(),
    unassignedLeafCount: z.number().int().nonnegative(),
    blockedLeafCount: z.number().int().nonnegative(),
    unestimatedLeafCount: z.number().int().nonnegative(),
  }),
});
export type OverviewMetrics = z.infer<typeof OverviewMetricsSchema>;

export const SessionContextSchema = z.object({
  user: UserSchema,
  workspace: WorkspaceSchema,
  workspaceRole: WorkspaceRoleSchema,
  projectRoles: z.record(ProjectRoleSchema),
  effectiveRoleForProject: z.record(EffectiveRoleSchema),
  mode: z.enum(["fixture", "http"]),
});
export type SessionContext = z.infer<typeof SessionContextSchema>;

// Input Schemas
export const IssueFilterParamsSchema = z.object({
  q: z.string().optional(),
  assigneeIds: z.array(z.string()).optional(), // "__UNASSIGNED__" supported
  statuses: z.array(IssueStatusSchema).optional(),
  priorities: z.array(IssuePrioritySchema).optional(),
  types: z.array(IssueTypeSchema).optional(),
  parentId: z.string().optional(),
  blocked: z.boolean().optional(),
  overdue: z.boolean().optional(),
  planRunId: z.string().optional(),
  includeArchived: z.boolean().optional(),
  includeEpics: z.boolean().optional(),
  sort: IssueSortFieldSchema.optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  group: IssueGroupBySchema.optional(),
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().max(100).optional(),
});
export type IssueFilterParams = z.infer<typeof IssueFilterParamsSchema>;

export const CreateIssueInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  description: z.string().max(20000).default(""),
  type: IssueTypeSchema.default("TASK"),
  priority: IssuePrioritySchema.default("MEDIUM"),
  storyPoints: StoryPointsSchema.default(null),
  assigneeId: z.string().nullable().default(null),
  parentId: z.string().nullable().default(null),
  dependsOn: z.array(z.string()).default([]),
  acceptanceCriteria: z.array(z.string().trim().min(1)).default([]),
  labels: z.array(TagStringSchema).max(20).default([]),
  requiredSkills: z.array(TagStringSchema).max(20).default([]),
  startDate: DateOnlySchema.nullable().default(null),
  dueDate: DateOnlySchema.nullable().default(null),
});
export type CreateIssueInput = z.infer<typeof CreateIssueInputSchema>;

export const UpdateIssueInputSchema = z.object({
  expectedVersion: z.number().int().positive(),
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(20000).optional(),
  type: IssueTypeSchema.optional(),
  status: IssueStatusSchema.optional(),
  priority: IssuePrioritySchema.optional(),
  storyPoints: StoryPointsSchema.optional(),
  assigneeId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  acceptanceCriteria: z.array(z.string().trim().min(1)).optional(),
  labels: z.array(TagStringSchema).max(20).optional(),
  requiredSkills: z.array(TagStringSchema).max(20).optional(),
  startDate: DateOnlySchema.nullable().optional(),
  dueDate: DateOnlySchema.nullable().optional(),
  resolution: IssueResolutionSchema.nullable().optional(),
  reason: z.string().max(400).optional(),
});
export type UpdateIssueInput = z.infer<typeof UpdateIssueInputSchema>;

export const MoveIssueInputSchema = z.object({
  toStatus: IssueStatusSchema,
  beforeIssueId: z.string().nullable().optional(),
  afterIssueId: z.string().nullable().optional(),
  expectedVersion: z.number().int().positive(),
  reason: z.string().max(400).optional(),
  resolution: IssueResolutionSchema.optional(),
});
export type MoveIssueInput = z.infer<typeof MoveIssueInputSchema>;

export const CreateProjectInputSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(100),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, "Key must be 2–10 uppercase letters/numbers"),
  objective: z.string().max(400).default(""),
  description: z.string().max(5000).default(""),
  timezone: z.string().default("UTC"),
  targetDate: DateOnlySchema.nullable().default(null),
});
export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;

export const UpdateProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  objective: z.string().max(400).optional(),
  description: z.string().max(5000).optional(),
  timezone: z.string().optional(),
  targetDate: DateOnlySchema.nullable().optional(),
  archive: z.boolean().optional(),
});
export type UpdateProjectInput = z.infer<typeof UpdateProjectInputSchema>;

export const SaveDocumentInputSchema = z.object({
  documentId: z.string().optional(),
  expectedVersion: z.number().int().positive().optional(),
  title: z.string().trim().min(1, "Document title is required").max(160),
  markdown: z.string().max(100000),
  changeSummary: z.string().trim().min(1, "Change summary is required").max(300),
  goal: z.string().max(1000).default(""),
  scopeSummary: z.string().max(2000).default(""),
  exclusions: z.string().max(2000).default(""),
  constraints: z.string().max(2000).default(""),
  openQuestions: z.array(z.string()).default([]),
  targetDate: DateOnlySchema.nullable().default(null),
});
export type SaveDocumentInput = z.infer<typeof SaveDocumentInputSchema>;

export const UpsertCapacityInputSchema = z.object({
  windowStart: DateOnlySchema,
  windowEnd: DateOnlySchema,
  usablePoints: z.number().int().nonnegative().nullable(),
  availabilityPercent: z.number().int().min(0).max(100).default(100),
  timeOffSummary: z.string().max(200).default(""),
});
export type UpsertCapacityInput = z.infer<typeof UpsertCapacityInputSchema>;

export const PaginatedIssuesSchema = z.object({
  items: z.array(IssueSchema),
  ancestorItems: z.array(IssueSchema).default([]),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PaginatedIssues = z.infer<typeof PaginatedIssuesSchema>;

export const SearchResultSchema = z.object({
  projects: z.array(ProjectSchema),
  issues: z.array(IssueSchema),
});
export type SearchResult = z.infer<typeof SearchResultSchema>;

export const MY_WORK_GROUPS = ["active", "ready", "blocked"] as const;
export type MyWorkGroup = (typeof MY_WORK_GROUPS)[number];

/** One of my open issues and the open issues that directly depend on it. */
export const MyWorkWaitingSchema = z.object({
  blockerId: z.string(),
  blockerKey: z.string(),
  blockerTitle: z.string(),
  projectKey: z.string(),
  dependents: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      title: z.string(),
      status: IssueStatusSchema,
      assignee: UserSchema.pick({ id: true, name: true, initials: true, avatarColor: true, avatarUrl: true }).nullable(),
    })
  ),
});
export type MyWorkWaiting = z.infer<typeof MyWorkWaitingSchema>;

export const MyWorkResponseSchema = z.object({
  readyToStart: z.array(IssueSchema),
  inProgress: z.array(IssueSchema),
  blocked: z.array(IssueSchema),
  counts: z.object({
    totalOpen: z.number().int().nonnegative(),
    readyToStart: z.number().int().nonnegative(),
    inProgress: z.number().int().nonnegative(),
    blocked: z.number().int().nonnegative(),
    dueSoon: z.number().int().nonnegative(),
  }),
  /** Statuses this person can move each issue to, by issue ID. */
  nextStatuses: z.record(z.array(IssueStatusSchema)),
  /** Not affected by the search. */
  waiting: z.array(MyWorkWaitingSchema),
  /** The member's own timezone, if they chose one. */
  timezone: z.string().nullable(),
  asOf: IsoTimestampSchema,
});
export type MyWorkResponse = z.infer<typeof MyWorkResponseSchema>;
