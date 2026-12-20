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
import type {
  ConfirmProjectInput,
  ConversationDetail,
  ConversationSummary,
  PublishConversationPlanInput,
  SavePlanInput,
  PageContext,
  SendMessageInput,
  StartConversationInput,
} from "./conversation";

import type {
  MemberIssue,
  MemberPreview,
  MemberProfile,
  OwnProfile,
  PeopleDirectory,
  PeopleFilters,
  Photo,
  UpdateProfileInput,
} from "./people";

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

export interface ConversationApi {
  list(workspaceKey: string, projectKey?: string): Promise<ConversationSummary[]>;
  get(workspaceKey: string, id: string): Promise<ConversationDetail>;
  start(workspaceKey: string, input: StartConversationInput): Promise<ConversationDetail>;
  send(workspaceKey: string, id: string, input: SendMessageInput): Promise<ConversationDetail>;
  stop(workspaceKey: string, id: string): Promise<ConversationDetail>;
  retry(workspaceKey: string, id: string, page?: PageContext): Promise<ConversationDetail>;
  confirmProject(workspaceKey: string, id: string, input: ConfirmProjectInput): Promise<ConversationDetail>;
  savePlan(workspaceKey: string, id: string, input: SavePlanInput): Promise<ConversationDetail>;
  publishPlan(workspaceKey: string, id: string, input: PublishConversationPlanInput): Promise<ConversationDetail>;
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
  /** Permanently removes the project and everything in it. */
  deleteProject(workspaceKey: string, projectKey: string): Promise<void>;
  getMyWork(
    workspaceKey: string,
    filters?: IssueFilterParams
  ): Promise<MyWorkResponse>;
  /** Latest committed changes to issues assigned to the signed-in person. */
  getMyRecentChanges(workspaceKey: string): Promise<ActivityEvent[]>;
  // People. Everything returned is limited to what the signed-in person may see.
  listPeople(workspaceKey: string, filters?: PeopleFilters): Promise<PeopleDirectory>;
  getPerson(workspaceKey: string, userId: string): Promise<MemberProfile>;
  getPersonPreview(workspaceKey: string, userId: string): Promise<MemberPreview>;
  listPersonWork(workspaceKey: string, userId: string): Promise<MemberIssue[]>;
  listPersonActivity(workspaceKey: string, userId: string): Promise<ActivityEvent[]>;
  getMyProfile(workspaceKey: string): Promise<OwnProfile>;
  updateMyProfile(workspaceKey: string, input: UpdateProfileInput): Promise<OwnProfile>;
  /** Replaces the signed-in person's photo with a base64 JPEG, or removes it. */
  updateMyPhoto(workspaceKey: string, image: string | null): Promise<void>;
  /** Only for people who share a workspace with its owner. */
  getPhoto(photoId: string): Promise<Photo>;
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
  // Conversations need a live model, so only the HTTP adapter implements them (ADR-0008).
  conversations?: ConversationApi;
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
