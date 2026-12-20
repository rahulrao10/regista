import type {
  ActivityEvent,
  CapacityWindow,
  Comment,
  CreateIssueInput,
  CreateProjectInput,
  DocumentRevision,
  DraftPlanItem,
  Issue,
  IssueDetail,
  IssueFilterParams,
  MoveIssueInput,
  MyWorkResponse,
  Notification,
  OverviewMetrics,
  PaginatedIssues,
  PlanPublication,
  PlanRevision,
  PlanRun,
  Project,
  ProjectMemberDetail,
  RequirementDocument,
  SaveDocumentInput,
  SearchResult,
  SessionContext,
  UpdateIssueInput,
  UpdateProjectInput,
  UpsertCapacityInput,
  User,
  Workspace,
  WorkspaceInvite,
  WorkspaceMember,
} from "./dto";
import type { ProjectRole, WorkspaceRole } from "./enums";
import type { ProjectDraftSummary, ProjectDraftVersion, ReviewProjectDraft, SaveProjectBrief, SavedProjectDraft } from "./project-draft";

export interface SignInInput {
  email?: string;
  password?: string;
  fixtureUserId?: string;
}

export interface PlanAnswerInput {
  findingId: string;
  action: "ANSWER" | "WAIVE";
  resolutionText: string;
}

export interface PublishPlanInput {
  revision: number;
  proposalHash: string;
  snapshotId: string;
  acknowledgedWarnings: string[];
}

export interface StartPlanInput {
  title: string;
  documentRevisionIds: string[];
  windowStart: string;
  windowEnd: string;
  scenario?: "STANDARD" | "NEEDS_INPUT" | "STALE_FAILURE";
}

export interface WorkspaceSettingsDetail {
  workspace: Workspace;
  members: Array<WorkspaceMember & { user: User }>;
  invites: WorkspaceInvite[];
  auditLog: ActivityEvent[];
}

export interface WorkspaceApi {
  // Auth & session
  getSession(): Promise<SessionContext | null>;
  listFixtureUsers?(): Promise<Array<User & { label: string }>>;
  signIn(input: SignInInput): Promise<SessionContext>;
  signOut(): Promise<void>;

  // Workspace & projects
  getWorkspaceSettings(workspaceKey: string): Promise<WorkspaceSettingsDetail>;
  updateWorkspace(workspaceKey: string, patch: { name: string }): Promise<Workspace>;
  inviteWorkspaceMember(
    workspaceKey: string,
    input: { email: string; role: WorkspaceRole }
  ): Promise<WorkspaceInvite>;
  updateWorkspaceMember(
    workspaceKey: string,
    userId: string,
    patch: { role?: WorkspaceRole; active?: boolean }
  ): Promise<WorkspaceMember>;
  listProjects(
    workspaceKey: string,
    opts?: { includeArchived?: boolean }
  ): Promise<Project[]>;
  getProject(workspaceKey: string, projectKey: string): Promise<Project>;
  createProject(workspaceKey: string, input: CreateProjectInput): Promise<Project>;
  updateProject(
    workspaceKey: string,
    projectKey: string,
    patch: UpdateProjectInput
  ): Promise<Project>;
  getMyWork(
    workspaceKey: string,
    filters?: IssueFilterParams
  ): Promise<MyWorkResponse>;
  searchWorkspace(workspaceKey: string, q: string): Promise<SearchResult>;

  // Notifications
  listNotifications(workspaceKey: string): Promise<Notification[]>;
  markNotificationRead(workspaceKey: string, notificationId: string): Promise<Notification>;

  // Issues & comments
  listIssues(
    workspaceKey: string,
    projectKey: string,
    filters?: IssueFilterParams
  ): Promise<PaginatedIssues>;
  getIssue(
    workspaceKey: string,
    projectKey: string,
    issueKey: string
  ): Promise<IssueDetail>;
  createIssue(
    workspaceKey: string,
    projectKey: string,
    input: CreateIssueInput,
    idempotencyKey?: string
  ): Promise<Issue>;
  updateIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    patch: UpdateIssueInput
  ): Promise<Issue>;
  moveIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    input: MoveIssueInput
  ): Promise<Issue>;
  setDependencies(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    input: { dependsOn: string[]; expectedVersion: number }
  ): Promise<Issue>;
  archiveIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    expectedVersion: number
  ): Promise<Issue>;
  restoreIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    expectedVersion: number
  ): Promise<Issue>;
  addComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    body: string
  ): Promise<Comment>;
  updateComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    commentId: string,
    body: string,
    expectedVersion: number
  ): Promise<Comment>;
  deleteComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    commentId: string
  ): Promise<void>;

  // Overview, People & Requirements
  getOverview(
    workspaceKey: string,
    projectKey: string,
    filters?: IssueFilterParams
  ): Promise<OverviewMetrics>;
  listMembers(
    workspaceKey: string,
    projectKey: string
  ): Promise<ProjectMemberDetail[]>;
  updateProjectMember(
    workspaceKey: string,
    projectKey: string,
    userId: string,
    patch: {
      role?: ProjectRole;
      active?: boolean;
      skillTags?: string[];
      availabilityNotes?: string;
    }
  ): Promise<ProjectMemberDetail>;
  upsertCapacity(
    workspaceKey: string,
    userId: string,
    input: UpsertCapacityInput
  ): Promise<CapacityWindow>;
  listDocuments(
    workspaceKey: string,
    projectKey: string
  ): Promise<RequirementDocument[]>;
  saveDocumentRevision(
    workspaceKey: string,
    projectKey: string,
    input: SaveDocumentInput
  ): Promise<DocumentRevision>;

  // Planner
  listProjectDrafts?(workspaceKey: string): Promise<ProjectDraftSummary[]>;
  getProjectDraft?(workspaceKey: string, id: string): Promise<SavedProjectDraft>;
  saveProjectBrief?(workspaceKey: string, input: SaveProjectBrief): Promise<SavedProjectDraft>;
  draftProjectPlan?(workspaceKey: string, input: ProjectDraftVersion): Promise<SavedProjectDraft>;
  reviewProjectDraft?(workspaceKey: string, input: ReviewProjectDraft): Promise<SavedProjectDraft>;
  listPlanRuns(workspaceKey: string, projectKey: string): Promise<PlanRun[]>;
  startPlanRun(
    workspaceKey: string,
    projectKey: string,
    input: StartPlanInput
  ): Promise<PlanRun>;
  getPlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string
  ): Promise<PlanRun>;
  submitPlanAnswers(
    workspaceKey: string,
    projectKey: string,
    runId: string,
    answers: PlanAnswerInput[]
  ): Promise<PlanRun>;
  savePlanRevision(
    workspaceKey: string,
    projectKey: string,
    runId: string,
    items: DraftPlanItem[]
  ): Promise<PlanRevision>;
  validatePlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string
  ): Promise<PlanRun>;
  publishPlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string,
    input: PublishPlanInput,
    idempotencyKey: string
  ): Promise<PlanPublication>;
  cancelPlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string
  ): Promise<PlanRun>;

  // Dev-only fixture helpers
  resetDemoData?(): Promise<void>;
}
