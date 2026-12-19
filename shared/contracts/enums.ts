import { z } from "zod";

export const WORKSPACE_ROLES = ["ADMIN", "MEMBER"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
export const WorkspaceRoleSchema = z.enum(WORKSPACE_ROLES);

export const PROJECT_ROLES = ["LEAD", "MEMBER", "VIEWER"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];
export const ProjectRoleSchema = z.enum(PROJECT_ROLES);

export const EFFECTIVE_ROLES = ["ADMIN", "LEAD", "MEMBER", "VIEWER"] as const;
export type EffectiveRole = (typeof EFFECTIVE_ROLES)[number];
export const EffectiveRoleSchema = z.enum(EFFECTIVE_ROLES);

export const ISSUE_TYPES = [
  "EPIC",
  "STORY",
  "TASK",
  "BUG",
  "FEATURE",
  "SUBTASK",
] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];
export const IssueTypeSchema = z.enum(ISSUE_TYPES);

export const ISSUE_TYPE_LABELS: Record<IssueType, string> = {
  EPIC: "Epic",
  STORY: "Story",
  TASK: "Task",
  BUG: "Bug",
  FEATURE: "Feature",
  SUBTASK: "Subtask",
};

export const ISSUE_STATUSES = [
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
  "CLOSED",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const IssueStatusSchema = z.enum(ISSUE_STATUSES);

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  DONE: "Done",
  CLOSED: "Closed",
};

export const ISSUE_PRIORITIES = [
  "HIGHEST",
  "HIGH",
  "MEDIUM",
  "LOW",
  "LOWEST",
] as const;
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];
export const IssuePrioritySchema = z.enum(ISSUE_PRIORITIES);

export const ISSUE_PRIORITY_LABELS: Record<IssuePriority, string> = {
  HIGHEST: "Highest",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
  LOWEST: "Lowest",
};

export const ISSUE_PRIORITY_RANK: Record<IssuePriority, number> = {
  HIGHEST: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  LOWEST: 1,
};

export const ISSUE_RESOLUTIONS = [
  "COMPLETED",
  "CANCELLED",
  "DUPLICATE",
] as const;
export type IssueResolution = (typeof ISSUE_RESOLUTIONS)[number];
export const IssueResolutionSchema = z.enum(ISSUE_RESOLUTIONS);

export const STORY_POINT_SCALE = [1, 2, 3, 5, 8, 13, 21] as const;
export type StoryPointValue = (typeof STORY_POINT_SCALE)[number];

export const StoryPointsSchema = z
  .number()
  .int()
  .refine(
    (v): v is StoryPointValue =>
      (STORY_POINT_SCALE as readonly number[]).includes(v),
    {
      message: `Story points must be one of ${STORY_POINT_SCALE.join(", ")}`,
    }
  )
  .nullable();

export const ISSUE_PROVENANCE_KINDS = ["MANUAL", "ORCHESTRATOR"] as const;
export type IssueProvenanceKind = (typeof ISSUE_PROVENANCE_KINDS)[number];
export const IssueProvenanceKindSchema = z.enum(ISSUE_PROVENANCE_KINDS);

export const PLAN_RUN_STATUSES = [
  "QUEUED",
  "CHECKING",
  "NEEDS_INPUT",
  "PLANNING",
  "VALIDATING",
  "REVIEW",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
  "CANCELED",
] as const;
export type PlanRunStatus = (typeof PLAN_RUN_STATUSES)[number];
export const PlanRunStatusSchema = z.enum(PLAN_RUN_STATUSES);

export const PLAN_FINDING_SEVERITIES = ["BLOCKER", "WARNING", "INFO"] as const;
export type PlanFindingSeverity = (typeof PLAN_FINDING_SEVERITIES)[number];
export const PlanFindingSeveritySchema = z.enum(PLAN_FINDING_SEVERITIES);

export const PLAN_FINDING_STATUSES = ["OPEN", "ANSWERED", "WAIVED"] as const;
export type PlanFindingStatus = (typeof PLAN_FINDING_STATUSES)[number];
export const PlanFindingStatusSchema = z.enum(PLAN_FINDING_STATUSES);

export const UNASSIGNED_REASON_CODES = [
  "NO_ELIGIBLE_MEMBER",
  "MISSING_SKILL",
  "UNKNOWN_CAPACITY",
  "INSUFFICIENT_CAPACITY",
  "UNKNOWN_ESTIMATE",
  "SCHEDULE_CONFLICT",
] as const;
export type UnassignedReasonCode = (typeof UNASSIGNED_REASON_CODES)[number];
export const UnassignedReasonCodeSchema = z.enum(UNASSIGNED_REASON_CODES);

export const UNASSIGNED_REASON_LABELS: Record<UnassignedReasonCode, string> = {
  NO_ELIGIBLE_MEMBER: "No eligible active member",
  MISSING_SKILL: "Missing required skill tag",
  UNKNOWN_CAPACITY: "Member capacity unknown",
  INSUFFICIENT_CAPACITY: "Insufficient remaining capacity",
  UNKNOWN_ESTIMATE: "Story points unestimated",
  SCHEDULE_CONFLICT: "Unavailable in planning window",
};

export const ISSUE_SORT_FIELDS = [
  "rank",
  "priority",
  "dueDate",
  "updatedAt",
  "createdAt",
  "key",
  "storyPoints",
] as const;
export type IssueSortField = (typeof ISSUE_SORT_FIELDS)[number];
export const IssueSortFieldSchema = z.enum(ISSUE_SORT_FIELDS);

export const ISSUE_GROUP_BY = [
  "none",
  "status",
  "assignee",
  "priority",
  "type",
] as const;
export type IssueGroupBy = (typeof ISSUE_GROUP_BY)[number];
export const IssueGroupBySchema = z.enum(ISSUE_GROUP_BY);
