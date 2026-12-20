import type { EffectiveRole, ProjectRole, WorkspaceRole } from "../contracts/enums";

export type WorkspaceAction =
  | "WORKSPACE_ADMIN"
  | "PROJECT_CREATE"
  | "PROJECT_ARCHIVE"
  | "PROJECT_DELETE"
  | "PROJECT_MANAGE_MEMBERS"
  | "PROJECT_READ"
  | "ISSUE_CREATE"
  | "ISSUE_EDIT_CONTENT"
  | "ISSUE_EDIT_STATUS"
  | "ISSUE_EDIT_PLANNING_FIELDS" // assign, priority, points, dependencies, archive/restore
  | "ISSUE_CLOSE_OR_REOPEN_CLOSED"
  | "COMMENT_WRITE"
  | "COMMENT_MODERATE"
  | "DOCS_EDIT"
  | "PLANNER_RUN_AND_PUBLISH"
  | "PLANNER_READ_UNAPPROVED"
  | "CAPACITY_VIEW_DETAILED"
  | "CAPACITY_EDIT";

export function resolveEffectiveRole(
  workspaceRole: WorkspaceRole | null,
  projectRole: ProjectRole | null
): EffectiveRole | null {
  if (workspaceRole === "ADMIN") return "ADMIN";
  return projectRole;
}

export function canPerform(
  role: EffectiveRole | null,
  action: WorkspaceAction
): boolean {
  if (!role) return false;
  switch (action) {
    case "WORKSPACE_ADMIN":
      return role === "ADMIN";
    case "PROJECT_CREATE":
    case "PROJECT_ARCHIVE":
    case "PROJECT_DELETE":
    case "PROJECT_MANAGE_MEMBERS":
    case "ISSUE_EDIT_PLANNING_FIELDS":
    case "ISSUE_CLOSE_OR_REOPEN_CLOSED":
    case "COMMENT_MODERATE":
    case "DOCS_EDIT":
    case "PLANNER_RUN_AND_PUBLISH":
    case "PLANNER_READ_UNAPPROVED":
    case "CAPACITY_VIEW_DETAILED":
    case "CAPACITY_EDIT":
      return role === "ADMIN" || role === "LEAD";
    case "PROJECT_READ":
      return true;
    case "ISSUE_CREATE":
    case "ISSUE_EDIT_CONTENT":
    case "ISSUE_EDIT_STATUS":
    case "COMMENT_WRITE":
      return role === "ADMIN" || role === "LEAD" || role === "MEMBER";
  }
}
