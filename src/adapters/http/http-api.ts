import { WorkspaceApiError } from "@shared/contracts";
import type {
  ActivityEvent,
  ApiErrorCode,
  CapacityWindow,
  Comment,
  ConversationApi,
  ConversationDetail,
  ConversationSummary,
  CreateIssueInput,
  CreateProjectInput,
  DocumentRevision,
  DraftPlanItem,
  Issue,
  IssueDetail,
  IssueFilterParams,
  MemberIssue,
  MemberPreview,
  MemberProfile,
  MoveIssueInput,
  MyWorkResponse,
  Notification,
  OverviewMetrics,
  OwnProfile,
  PaginatedIssues,
  PeopleDirectory,
  PeopleFilters,
  Photo,
  PlanAnswerInput,
  PlanPublication,
  PlanRevision,
  PlanRun,
  Project,
  ProjectMemberDetail,
  ProjectRole,
  PublishPlanInput,
  RequirementDocument,
  SaveDocumentInput,
  SearchResult,
  SessionContext,
  SignInInput,
  StartPlanInput,
  UpdateIssueInput,
  UpdateProfileInput,
  UpdateProjectInput,
  UpsertCapacityInput,
  Workspace,
  WorkspaceApi,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSettingsDetail,
} from "@shared/contracts";

export class HttpWorkspaceApi implements WorkspaceApi {
  private readonly baseUrl: string;
  private readonly cookieHeader: string | null;
  public lastSetCookieHeader: string | null = null;

  constructor(opts: { baseUrl: string; cookieHeader?: string | null }) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.cookieHeader = opts.cookieHeader ?? null;
  }

  private async request<T>(
    path: string,
    init?: RequestInit & { idempotencyKey?: string }
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(this.cookieHeader ? { Cookie: this.cookieHeader } : {}),
      ...(init?.idempotencyKey
        ? { "Idempotency-Key": init.idempotencyKey }
        : {}),
    };

    const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init?.headers as Record<string, string> | undefined),
      },
    });

    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      this.lastSetCookieHeader = setCookie;
    }

    if (res.status === 204) {
      return undefined as unknown as T;
    }

    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const errObj = payload?.error;
      throw new WorkspaceApiError({
        status: res.status,
        code: (errObj?.code as ApiErrorCode) || "INTERNAL_ERROR",
        message: errObj?.message || `API request failed with HTTP ${res.status}`,
        fieldErrors: errObj?.fieldErrors,
        details: errObj?.details,
        requestId: errObj?.requestId,
      });
    }

    return (
      payload && typeof payload === "object" && "data" in payload
        ? payload.data
        : payload
    ) as T;
  }

  async getSession(): Promise<SessionContext | null> {
    return this.request<SessionContext | null>("/me");
  }

  async signIn(input: SignInInput): Promise<SessionContext> {
    return this.request<SessionContext>("/auth/sign-in", {
      method: "POST",
      body: JSON.stringify({ email: input.email, password: input.password }),
    });
  }

  async signOut(): Promise<void> {
    await this.request("/auth/sign-out", { method: "POST" });
  }

  async getWorkspaceSettings(
    workspaceKey: string
  ): Promise<WorkspaceSettingsDetail> {
    return this.request<WorkspaceSettingsDetail>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/settings`
    );
  }

  async updateWorkspace(
    workspaceKey: string,
    patch: { name: string }
  ): Promise<Workspace> {
    return this.request<Workspace>(
      `/workspaces/${encodeURIComponent(workspaceKey)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    );
  }

  async inviteWorkspaceMember(
    workspaceKey: string,
    input: { email: string; role: WorkspaceRole }
  ): Promise<WorkspaceInvite> {
    return this.request<WorkspaceInvite>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/invites`,
      { method: "POST", body: JSON.stringify(input) }
    );
  }

  async updateWorkspaceMember(
    workspaceKey: string,
    userId: string,
    patch: { role?: WorkspaceRole; active?: boolean }
  ): Promise<WorkspaceMember> {
    return this.request<WorkspaceMember>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/members/${encodeURIComponent(userId)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    );
  }

  async listProjects(
    workspaceKey: string,
    opts?: { includeArchived?: boolean }
  ): Promise<Project[]> {
    const qs = opts?.includeArchived ? "?includeArchived=true" : "";
    return this.request<Project[]>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects${qs}`
    );
  }

  async getProject(workspaceKey: string, projectKey: string): Promise<Project> {
    return this.request<Project>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}`
    );
  }

  async createProject(
    workspaceKey: string,
    input: CreateProjectInput
  ): Promise<Project> {
    return this.request<Project>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects`,
      { method: "POST", body: JSON.stringify(input) }
    );
  }

  async updateProject(
    workspaceKey: string,
    projectKey: string,
    patch: UpdateProjectInput
  ): Promise<Project> {
    return this.request<Project>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    );
  }

  async deleteProject(workspaceKey: string, projectKey: string): Promise<void> {
    await this.request(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}`,
      { method: "DELETE" }
    );
  }

  async getMyWork(
    workspaceKey: string,
    filters?: IssueFilterParams
  ): Promise<MyWorkResponse> {
    const sp = new URLSearchParams();
    if (filters?.q) sp.set("q", filters.q);
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return this.request<MyWorkResponse>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/my-work${qs}`
    );
  }

  getMyRecentChanges(workspaceKey: string): Promise<ActivityEvent[]> {
    return this.request<ActivityEvent[]>(`/workspaces/${encodeURIComponent(workspaceKey)}/my-work/changes`);
  }

  async listPeople(workspaceKey: string, filters: PeopleFilters = {}): Promise<PeopleDirectory> {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(filters)) if (value) query.set(name, String(value));
    return this.request<PeopleDirectory>(`/workspaces/${encodeURIComponent(workspaceKey)}/people?${query}`);
  }

  private personPath = (workspaceKey: string, userId: string) =>
    `/workspaces/${encodeURIComponent(workspaceKey)}/people/${encodeURIComponent(userId)}`;

  async getPerson(workspaceKey: string, userId: string): Promise<MemberProfile> {
    return this.request<MemberProfile>(this.personPath(workspaceKey, userId));
  }

  async getPersonPreview(workspaceKey: string, userId: string): Promise<MemberPreview> {
    return this.request<MemberPreview>(`${this.personPath(workspaceKey, userId)}/preview`);
  }

  async listPersonWork(workspaceKey: string, userId: string): Promise<MemberIssue[]> {
    return this.request<MemberIssue[]>(`${this.personPath(workspaceKey, userId)}/work`);
  }

  async listPersonActivity(workspaceKey: string, userId: string): Promise<ActivityEvent[]> {
    return this.request<ActivityEvent[]>(`${this.personPath(workspaceKey, userId)}/activity`);
  }

  async getMyProfile(workspaceKey: string): Promise<OwnProfile> {
    return this.request<OwnProfile>(`/workspaces/${encodeURIComponent(workspaceKey)}/me/profile`);
  }

  async updateMyProfile(workspaceKey: string, input: UpdateProfileInput): Promise<OwnProfile> {
    return this.request<OwnProfile>(`/workspaces/${encodeURIComponent(workspaceKey)}/me/profile`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  async updateMyPhoto(workspaceKey: string, image: string | null): Promise<void> {
    await this.request(`/workspaces/${encodeURIComponent(workspaceKey)}/me/photo`, image === null
      ? { method: "DELETE" }
      : { method: "PUT", body: JSON.stringify({ image }) });
  }

  async getPhoto(photoId: string): Promise<Photo> {
    return this.request<Photo>(`/photos/${encodeURIComponent(photoId)}`);
  }

  async searchWorkspace(
    workspaceKey: string,
    q: string
  ): Promise<SearchResult> {
    return this.request<SearchResult>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/search?q=${encodeURIComponent(q)}`
    );
  }

  async listNotifications(workspaceKey: string): Promise<Notification[]> {
    return this.request<Notification[]>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/notifications`
    );
  }

  async markNotificationRead(
    workspaceKey: string,
    notificationId: string
  ): Promise<Notification> {
    return this.request<Notification>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/notifications/${encodeURIComponent(notificationId)}`,
      { method: "PATCH", body: JSON.stringify({}) }
    );
  }

  async listIssues(
    workspaceKey: string,
    projectKey: string,
    filters?: IssueFilterParams
  ): Promise<PaginatedIssues> {
    const sp = new URLSearchParams();
    if (filters?.q) sp.set("q", filters.q);
    for (const id of filters?.assigneeIds ?? []) sp.append("assigneeIds", id);
    for (const st of filters?.statuses ?? []) sp.append("statuses", st);
    for (const pr of filters?.priorities ?? []) sp.append("priorities", pr);
    for (const tp of filters?.types ?? []) sp.append("types", tp);
    if (filters?.parentId) sp.set("parentId", filters.parentId);
    if (filters?.blocked) sp.set("blocked", "true");
    if (filters?.overdue) sp.set("overdue", "true");
    if (filters?.planRunId) sp.set("planRunId", filters.planRunId);
    if (filters?.includeArchived) sp.set("includeArchived", "true");
    if (filters?.includeEpics === false) sp.set("includeEpics", "false");
    if (filters?.sort) sp.set("sort", filters.sort);
    if (filters?.sortDir) sp.set("sortDir", filters.sortDir);
    if (filters?.page) sp.set("page", String(filters.page));
    if (filters?.pageSize) sp.set("pageSize", String(filters.pageSize));
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return this.request<PaginatedIssues>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues${qs}`
    );
  }

  async getIssue(
    workspaceKey: string,
    projectKey: string,
    issueKey: string
  ): Promise<IssueDetail> {
    return this.request<IssueDetail>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueKey)}`
    );
  }

  async createIssue(
    workspaceKey: string,
    projectKey: string,
    input: CreateIssueInput,
    idempotencyKey?: string
  ): Promise<Issue> {
    return this.request<Issue>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues`,
      {
        method: "POST",
        body: JSON.stringify(input),
        idempotencyKey,
      }
    );
  }

  async updateIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    patch: UpdateIssueInput
  ): Promise<Issue> {
    return this.request<Issue>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    );
  }

  async moveIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    input: MoveIssueInput
  ): Promise<Issue> {
    return this.request<Issue>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/move`,
      { method: "POST", body: JSON.stringify(input) }
    );
  }

  async setDependencies(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    input: { dependsOn: string[]; expectedVersion: number }
  ): Promise<Issue> {
    return this.request<Issue>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/dependencies`,
      { method: "PUT", body: JSON.stringify(input) }
    );
  }

  async archiveIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    expectedVersion: number
  ): Promise<Issue> {
    return this.request<Issue>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/archive`,
      { method: "POST", body: JSON.stringify({ expectedVersion }) }
    );
  }

  async restoreIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    expectedVersion: number
  ): Promise<Issue> {
    return this.request<Issue>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/restore`,
      { method: "POST", body: JSON.stringify({ expectedVersion }) }
    );
  }

  async addComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    body: string
  ): Promise<Comment> {
    return this.request<Comment>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/comments`,
      { method: "POST", body: JSON.stringify({ body }) }
    );
  }

  async updateComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    commentId: string,
    body: string,
    expectedVersion: number
  ): Promise<Comment> {
    return this.request<Comment>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/comments/${encodeURIComponent(commentId)}`,
      { method: "PATCH", body: JSON.stringify({ body, expectedVersion }) }
    );
  }

  async deleteComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    commentId: string
  ): Promise<void> {
    await this.request(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/issues/${encodeURIComponent(issueId)}/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE" }
    );
  }

  async getOverview(
    workspaceKey: string,
    projectKey: string
  ): Promise<OverviewMetrics> {
    return this.request<OverviewMetrics>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/overview`
    );
  }

  async listMembers(
    workspaceKey: string,
    projectKey: string
  ): Promise<ProjectMemberDetail[]> {
    return this.request<ProjectMemberDetail[]>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/members`
    );
  }

  async updateProjectMember(
    workspaceKey: string,
    projectKey: string,
    userId: string,
    patch: {
      role?: ProjectRole;
      active?: boolean;
      skillTags?: string[];
      availabilityNotes?: string;
    }
  ): Promise<ProjectMemberDetail> {
    return this.request<ProjectMemberDetail>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/members/${encodeURIComponent(userId)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    );
  }

  async upsertCapacity(
    workspaceKey: string,
    userId: string,
    input: UpsertCapacityInput
  ): Promise<CapacityWindow> {
    return this.request<CapacityWindow>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/capacity/${encodeURIComponent(userId)}`,
      { method: "PUT", body: JSON.stringify(input) }
    );
  }

  async listDocuments(
    workspaceKey: string,
    projectKey: string
  ): Promise<RequirementDocument[]> {
    return this.request<RequirementDocument[]>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/documents`
    );
  }

  async saveDocumentRevision(
    workspaceKey: string,
    projectKey: string,
    input: SaveDocumentInput
  ): Promise<DocumentRevision> {
    return this.request<DocumentRevision>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/documents`,
      { method: "POST", body: JSON.stringify(input) }
    );
  }

  async listPlanRuns(
    workspaceKey: string,
    projectKey: string
  ): Promise<PlanRun[]> {
    return this.request<PlanRun[]>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/plan-runs`
    );
  }

  private conversationRequest<T = ConversationDetail>(workspaceKey: string, path = "", body?: unknown): Promise<T> {
    return this.request<T>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/conversations${path}`,
      body === undefined ? undefined : { method: "POST", body: JSON.stringify(body) }
    );
  }

  readonly conversations: ConversationApi = {
    list: (workspace, projectKey) => this.conversationRequest<ConversationSummary[]>(
      workspace, projectKey ? `?project=${encodeURIComponent(projectKey)}` : ""),
    get: (workspace, id) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}`),
    start: (workspace, input) => this.conversationRequest(workspace, "", input),
    send: (workspace, id, input) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}/messages`, input),
    stop: (workspace, id) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}/stop`, {}),
    retry: (workspace, id, page) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}/retry`, { page }),
    confirmProject: (workspace, id, input) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}/project`, input),
    savePlan: (workspace, id, input) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}/plan`, input),
    publishPlan: (workspace, id, input) => this.conversationRequest(workspace, `/${encodeURIComponent(id)}/publish`, input),
  };

  async startPlanRun(
    workspaceKey: string,
    projectKey: string,
    input: StartPlanInput
  ): Promise<PlanRun> {
    return this.request<PlanRun>(
      `/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(projectKey)}/plan-runs`,
      { method: "POST", body: JSON.stringify(input) }
    );
  }

  async getPlanRun(): Promise<PlanRun> {
    throw new WorkspaceApiError({
      status: 404,
      code: "NOT_FOUND",
      message: "Live AI Planner runs launch in Gate G3.",
    });
  }

  async submitPlanAnswers(
    _w: string,
    _p: string,
    _r: string,
    _a: PlanAnswerInput[]
  ): Promise<PlanRun> {
    throw new WorkspaceApiError({
      status: 422,
      code: "PLAN_INVALID",
      message: "Live AI Planner runs launch in Gate G3.",
    });
  }

  async savePlanRevision(
    _w: string,
    _p: string,
    _r: string,
    _i: DraftPlanItem[]
  ): Promise<PlanRevision> {
    throw new WorkspaceApiError({
      status: 422,
      code: "PLAN_INVALID",
      message: "Live AI Planner runs launch in Gate G3.",
    });
  }

  async validatePlanRun(): Promise<PlanRun> {
    throw new WorkspaceApiError({
      status: 422,
      code: "PLAN_INVALID",
      message: "Live AI Planner runs launch in Gate G3.",
    });
  }

  async publishPlanRun(
    _w: string,
    _p: string,
    _r: string,
    _i: PublishPlanInput,
    _k: string
  ): Promise<PlanPublication> {
    throw new WorkspaceApiError({
      status: 422,
      code: "PLAN_INVALID",
      message: "Live AI Planner runs launch in Gate G3.",
    });
  }

  async cancelPlanRun(): Promise<PlanRun> {
    throw new WorkspaceApiError({
      status: 422,
      code: "PLAN_INVALID",
      message: "Live AI Planner runs launch in Gate G3.",
    });
  }
}
