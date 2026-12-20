import {
  CreateIssueInputSchema,
  CreateProjectInputSchema,
  ISSUE_PRIORITY_RANK,
  MoveIssueInputSchema,
  SaveDocumentInputSchema,
  UpdateIssueInputSchema,
  UpdateProjectInputSchema,
  MEMBER_ACTIVITY_LIMIT,
  photoPath,
  UpsertCapacityInputSchema,
  WorkspaceApiError,
} from "@shared/contracts";
import type {
  MemberIssue,
  MemberPreview,
  MemberProfile,
  OwnProfile,
  PeopleDirectory,
  PeopleFilters,
  Photo,
  UpdateProfileInput,
  ActivityEvent,
  CapacityWindow,
  Comment,
  CreateIssueInput,
  CreateProjectInput,
  DocumentRevision,
  DraftPlanItem,
  EffectiveRole,
  Issue,
  IssueDetail,
  IssueFilterParams,
  MoveIssueInput,
  MyWorkResponse,
  Notification,
  OverviewMetrics,
  PaginatedIssues,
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
  UpdateProjectInput,
  UpsertCapacityInput,
  User,
  Workspace,
  WorkspaceApi,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSettingsDetail,
} from "@shared/contracts";
import {
  buildDirectory,
  buildMyWork,
  buildPreview,
  buildProfile,
  currentAssignments,
  findPerson,
  initialsOf,
  ownProfile,
  parsePhoto,
  parseProfileUpdate,
  photoMissing,
  profileConflict,
  visiblePeople,
  type PeopleScope,
  canPerform,
  computeOverviewMetrics,
  computeWorkloadRows,
  getExecutableLeaves,
  getUnresolvedBlockers,
  isOpenStatus,
  recentChanges,
  resolveEffectiveRole,
  validateDependencies,
  validateDraftDag,
  validateParentAssignment,
  validateStatusTransition,
} from "@shared/domain";
import {
  createSeedFixtureDatabase,
  FIXTURE_NOW_ISO,
  FIXTURE_WINDOW,
  type FixtureDatabase,
} from "./seed";

declare global {
  // eslint-disable-next-line no-var
  var __registaFixtureDb: FixtureDatabase | undefined;
}

export function getGlobalFixtureDb(): FixtureDatabase {
  if (!globalThis.__registaFixtureDb) {
    globalThis.__registaFixtureDb = createSeedFixtureDatabase();
  }
  return globalThis.__registaFixtureDb;
}

export function resetGlobalFixtureDb(): FixtureDatabase {
  globalThis.__registaFixtureDb = createSeedFixtureDatabase();
  return globalThis.__registaFixtureDb;
}

function nextId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function clone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function sanitizeText(text: string): string {
  return text.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "[removed]");
}

function hashProposal(items: DraftPlanItem[]): string {
  const str = JSON.stringify(items);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return `sha256_${Math.abs(hash).toString(16)}`;
}

export class FixtureWorkspaceApi implements WorkspaceApi {
  private readonly db: FixtureDatabase;
  private currentUserId: string | null;
  private nowIso: string;

  constructor(opts?: {
    db?: FixtureDatabase;
    currentUserId?: string | null;
    nowIso?: string;
  }) {
    this.db = opts?.db ?? getGlobalFixtureDb();
    this.currentUserId = opts?.currentUserId ?? null;
    this.nowIso = opts?.nowIso ?? FIXTURE_NOW_ISO;
  }

  private tickNow(): string {
    return this.nowIso;
  }

  private requireUser(): User {
    if (!this.currentUserId) {
      throw new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Sign-in is required.",
      });
    }
    const user = this.db.users.find((u) => u.id === this.currentUserId && u.active);
    if (!user) {
      throw new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Session expired or user revoked.",
      });
    }
    const wsMember = this.db.workspaceMembers.find(
      (m) => m.workspaceId === this.db.workspace.id && m.userId === user.id && m.active
    );
    if (!wsMember) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Your workspace membership has been revoked.",
      });
    }
    return user;
  }

  private requireWorkspace(workspaceKey: string): {
    user: User;
    workspace: Workspace;
    workspaceRole: WorkspaceRole;
  } {
    const user = this.requireUser();
    if (this.db.workspace.key !== workspaceKey) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: `Workspace '${workspaceKey}' not found.`,
      });
    }
    const member = this.db.workspaceMembers.find(
      (m) => m.workspaceId === this.db.workspace.id && m.userId === user.id && m.active
    );
    if (!member) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "You do not have access to this workspace.",
      });
    }
    return { user, workspace: this.db.workspace, workspaceRole: member.role };
  }

  private requireProjectAccess(
    workspaceKey: string,
    projectKey: string
  ): {
    user: User;
    workspace: Workspace;
    workspaceRole: WorkspaceRole;
    project: Project;
    role: EffectiveRole;
  } {
    const { user, workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    const project = this.db.projects.find(
      (p) => p.workspaceId === workspace.id && p.key.toUpperCase() === projectKey.toUpperCase()
    );
    if (!project) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: `Project '${projectKey}' not found.`,
      });
    }
    const pm = this.db.projectMembers.find(
      (m) => m.projectId === project.id && m.userId === user.id && m.active
    );
    const role = resolveEffectiveRole(workspaceRole, pm?.role ?? null);
    if (!role) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "You do not have access to this project.",
      });
    }
    return { user, workspace, workspaceRole, project, role };
  }

  private ensureProjectMutable(project: Project): void {
    if (!project.active || project.archivedAt) {
      throw new WorkspaceApiError({
        status: 422,
        code: "ARCHIVED_READONLY",
        message: "Archived projects are read-only.",
      });
    }
  }

  private decorateIssue(issue: Issue, projectIssues: Issue[]): Issue {
    const blockers = getUnresolvedBlockers(issue, projectIssues);
    return {
      ...clone(issue),
      isBlocked: blockers.length > 0,
      unresolvedBlockerKeys: blockers.map((b) => b.key),
    };
  }

  private recordActivity(event: Omit<ActivityEvent, "id" | "eventId" | "createdAt">): void {
    const id = nextId("act");
    this.db.activity.push({
      ...event,
      id,
      eventId: `evt_${String(this.db.activity.length + 1).padStart(4, "0")}`,
      createdAt: this.tickNow(),
    });
  }

  private notifyAssignee(params: {
    workspaceKey: string;
    projectKey: string;
    issue: Issue;
    actorId: string;
  }): void {
    const { workspaceKey, projectKey, issue, actorId } = params;
    if (!issue.assigneeId || issue.assigneeId === actorId) return;
    const eventId = `assign_${issue.id}_v${issue.version}`;
    const exists = this.db.notifications.some(
      (n) => n.recipientId === issue.assigneeId && n.eventId === eventId
    );
    if (exists) return;
    this.db.notifications.unshift({
      id: nextId("ntf"),
      workspaceId: this.db.workspace.id,
      recipientId: issue.assigneeId,
      eventId,
      type: "ASSIGNED",
      title: `Assigned ${issue.key}: ${issue.title}`,
      body: `Priority ${issue.priority}${issue.storyPoints !== null ? ` · ${issue.storyPoints} pts` : ""}`,
      targetUrl: `/w/${workspaceKey}/p/${projectKey}/issues/${issue.key}`,
      readAt: null,
      createdAt: this.tickNow(),
    });
  }

  async listFixtureUsers(): Promise<Array<User & { label: string }>> {
    const labels: Record<string, string> = {
      u_maya: "Workspace Admin & Project Lead",
      u_ana: "Member (Frontend · 16 pts cap)",
      u_dev: "Member (Backend · 13 pts cap)",
      u_noor: "Member (QA · Unknown capacity)",
      u_samira: "Viewer (Read-only Stakeholder)",
    };
    return this.db.users
      .filter((u) => u.active)
      .map((u) => ({ ...clone(u), label: labels[u.id] ?? "Workspace Member" }));
  }

  async getSession(): Promise<SessionContext | null> {
    if (!this.currentUserId) return null;
    const user = this.db.users.find((u) => u.id === this.currentUserId && u.active);
    if (!user) return null;
    const wsMember = this.db.workspaceMembers.find(
      (m) => m.workspaceId === this.db.workspace.id && m.userId === user.id && m.active
    );
    if (!wsMember) return null;

    const projectRoles: Record<string, ProjectRole> = {};
    const effectiveRoleForProject: Record<string, EffectiveRole> = {};
    for (const proj of this.db.projects) {
      const pm = this.db.projectMembers.find(
        (m) => m.projectId === proj.id && m.userId === user.id && m.active
      );
      if (pm) projectRoles[proj.key] = pm.role;
      const eff = resolveEffectiveRole(wsMember.role, pm?.role ?? null);
      if (eff) effectiveRoleForProject[proj.key] = eff;
    }

    return {
      user: clone(user),
      workspace: clone(this.db.workspace),
      workspaceRole: wsMember.role,
      projectRoles,
      effectiveRoleForProject,
      mode: "fixture",
    };
  }

  async signIn(input: SignInInput): Promise<SessionContext> {
    let user: User | undefined;
    if (input.fixtureUserId) {
      user = this.db.users.find((u) => u.id === input.fixtureUserId && u.active);
    } else if (input.email) {
      const normalized = input.email.trim().toLowerCase();
      user = this.db.users.find(
        (u) => u.email.toLowerCase() === normalized && u.active
      );
    }
    if (!user) {
      throw new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Invalid credentials or account not found.",
      });
    }
    this.currentUserId = user.id;
    const session = await this.getSession();
    if (!session) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "User is not an active member of this workspace.",
      });
    }
    return session;
  }

  async signOut(): Promise<void> {
    this.currentUserId = null;
  }

  async getWorkspaceSettings(workspaceKey: string): Promise<WorkspaceSettingsDetail> {
    const { workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    if (workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can view workspace membership settings.",
      });
    }
    const members = this.db.workspaceMembers
      .filter((m) => m.workspaceId === workspace.id)
      .map((m) => {
        const user = this.db.users.find((u) => u.id === m.userId)!;
        return { ...clone(m), user: clone(user) };
      });
    return {
      workspace: clone(workspace),
      members,
      invites: clone(this.db.invites.filter((i) => i.workspaceId === workspace.id)),
      auditLog: clone(this.db.activity).slice(-25).reverse(),
    };
  }

  async updateWorkspace(
    workspaceKey: string,
    patch: { name: string }
  ): Promise<Workspace> {
    const { workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    if (workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can rename the workspace.",
      });
    }
    const trimmed = patch.name.trim();
    if (!trimmed) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Workspace name is required.",
        fieldErrors: { name: "Workspace name cannot be empty." },
      });
    }
    workspace.name = trimmed;
    workspace.updatedAt = this.tickNow();
    return clone(workspace);
  }

  async inviteWorkspaceMember(
    workspaceKey: string,
    input: { email: string; role: WorkspaceRole }
  ): Promise<WorkspaceInvite> {
    const { user, workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    if (workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can send invites.",
      });
    }
    const email = input.email.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Valid email address is required.",
        fieldErrors: { email: "Enter a valid email address." },
      });
    }
    const existingInvite = this.db.invites.find(
      (i) => i.workspaceId === workspace.id && i.email === email && i.status === "PENDING"
    );
    if (existingInvite) {
      return clone(existingInvite);
    }
    const invite: WorkspaceInvite = {
      id: nextId("inv"),
      workspaceId: workspace.id,
      email,
      role: input.role,
      invitedById: user.id,
      status: "PENDING",
      expiresAt: "2027-01-19T10:00:00.000Z",
      createdAt: this.tickNow(),
    };
    this.db.invites.unshift(invite);
    return clone(invite);
  }

  async updateWorkspaceMember(
    workspaceKey: string,
    userId: string,
    patch: { role?: WorkspaceRole; active?: boolean }
  ): Promise<WorkspaceMember> {
    const { workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    if (workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can manage workspace members.",
      });
    }
    const member = this.db.workspaceMembers.find(
      (m) => m.workspaceId === workspace.id && m.userId === userId
    );
    if (!member) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Member not found.",
      });
    }
    if (
      member.role === "ADMIN" &&
      (patch.role === "MEMBER" || patch.active === false)
    ) {
      const activeAdmins = this.db.workspaceMembers.filter(
        (m) => m.workspaceId === workspace.id && m.role === "ADMIN" && m.active
      );
      if (activeAdmins.length <= 1) {
        throw new WorkspaceApiError({
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Cannot remove or demote the last active Workspace Admin.",
        });
      }
    }
    if (patch.role !== undefined) member.role = patch.role;
    if (patch.active !== undefined) member.active = patch.active;
    return clone(member);
  }

  async listProjects(
    workspaceKey: string,
    opts?: { includeArchived?: boolean }
  ): Promise<Project[]> {
    const { user, workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    return this.db.projects
      .filter((p) => {
        if (p.workspaceId !== workspace.id) return false;
        if (!opts?.includeArchived && (!p.active || p.archivedAt)) return false;
        if (workspaceRole === "ADMIN") return true;
        return this.db.projectMembers.some(
          (m) => m.projectId === p.id && m.userId === user.id && m.active
        );
      })
      .map((p) => {
        const memberCount = this.db.projectMembers.filter(
          (m) => m.projectId === p.id && m.active
        ).length;
        const openIssueCount = this.db.issues.filter(
          (i) => i.projectId === p.id && !i.archivedAt && i.type !== "EPIC" && isOpenStatus(i.status)
        ).length;
        return { ...clone(p), memberCount, openIssueCount };
      });
  }

  async getProject(workspaceKey: string, projectKey: string): Promise<Project> {
    const { project } = this.requireProjectAccess(workspaceKey, projectKey);
    const memberCount = this.db.projectMembers.filter(
      (m) => m.projectId === project.id && m.active
    ).length;
    const openIssueCount = this.db.issues.filter(
      (i) => i.projectId === project.id && !i.archivedAt && i.type !== "EPIC" && isOpenStatus(i.status)
    ).length;
    return { ...clone(project), memberCount, openIssueCount };
  }

  async createProject(
    workspaceKey: string,
    input: CreateProjectInput
  ): Promise<Project> {
    const { user, workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    const isAnyLead =
      workspaceRole === "ADMIN" ||
      this.db.projectMembers.some(
        (m) => m.userId === user.id && m.role === "LEAD" && m.active
      );
    if (!isAnyLead) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins or Project Leads can create projects.",
      });
    }
    const parsed = CreateProjectInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        fieldErrors[issue.path.join(".")] = issue.message;
      }
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Invalid project input.",
        fieldErrors,
      });
    }
    const dup = this.db.projects.find(
      (p) => p.workspaceId === workspace.id && p.key === parsed.data.key
    );
    if (dup) {
      throw new WorkspaceApiError({
        status: 409,
        code: "DUPLICATE_KEY",
        message: `Project key '${parsed.data.key}' is already in use.`,
        fieldErrors: { key: `Project key '${parsed.data.key}' already exists.` },
      });
    }
    const now = this.tickNow();
    const project: Project = {
      id: nextId("proj"),
      workspaceId: workspace.id,
      key: parsed.data.key,
      name: parsed.data.name,
      objective: parsed.data.objective,
      description: parsed.data.description,
      timezone: parsed.data.timezone,
      targetDate: parsed.data.targetDate,
      seq: 0,
      pointScale: [1, 2, 3, 5, 8, 13, 21],
      active: true,
      archivedAt: null,
      contextVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.db.projects.push(project);
    this.db.projectMembers.push({
      id: nextId("pm"),
      workspaceId: workspace.id,
      projectId: project.id,
      userId: user.id,
      role: "LEAD",
      active: true,
      skillTags: [],
      availabilityNotes: "",
      version: 1,
    });
    return { ...clone(project), memberCount: 1, openIssueCount: 0 };
  }

  async updateProject(
    workspaceKey: string,
    projectKey: string,
    patch: UpdateProjectInput
  ): Promise<Project> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    if (!canPerform(role, "PROJECT_MANAGE_MEMBERS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can update project settings.",
      });
    }
    const parsed = UpdateProjectInputSchema.safeParse(patch);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Invalid project settings update.",
      });
    }
    if (parsed.data.archive === true) {
      project.active = false;
      project.archivedAt = this.tickNow();
    } else if (parsed.data.archive === false) {
      project.active = true;
      project.archivedAt = null;
    } else {
      this.ensureProjectMutable(project);
      if (parsed.data.name !== undefined) project.name = parsed.data.name;
      if (parsed.data.objective !== undefined) project.objective = parsed.data.objective;
      if (parsed.data.description !== undefined) project.description = parsed.data.description;
      if (parsed.data.timezone !== undefined) project.timezone = parsed.data.timezone;
      if (parsed.data.targetDate !== undefined) project.targetDate = parsed.data.targetDate;
    }
    project.contextVersion += 1;
    project.updatedAt = this.tickNow();
    return clone(project);
  }

  async deleteProject(workspaceKey: string, projectKey: string): Promise<void> {
    const { workspace, project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    if (!canPerform(role, "PROJECT_DELETE")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can delete a project.",
      });
    }
    const { db } = this;
    const keep = (item: { projectId: string }) => item.projectId !== project.id;
    db.projects = db.projects.filter(({ id }) => id !== project.id);
    db.projectMembers = db.projectMembers.filter(keep);
    db.issues = db.issues.filter(keep);
    db.comments = db.comments.filter(keep);
    db.activity = db.activity.filter(keep);
    db.documents = db.documents.filter(keep);
    db.planRuns = db.planRuns.filter(keep);
    const path = `/w/${workspace.key}/p/${project.key}/`;
    db.notifications = db.notifications.filter(({ targetUrl }) => !targetUrl.startsWith(path));
  }

  async getMyWork(
    workspaceKey: string,
    filters?: IssueFilterParams
  ): Promise<MyWorkResponse> {
    const { user } = this.requireWorkspace(workspaceKey);
    const { issues, roles } = await this.openIssues(workspaceKey);
    return clone(buildMyWork({
      userId: user.id,
      issues,
      roleFor: (projectKey) => roles[projectKey] ?? null,
      people: new Map(this.db.users.map((person) => [person.id, person])),
      q: filters?.q,
      nowIso: this.nowIso,
      timezone: this.db.profiles[user.id]?.timezone ?? null,
    }));
  }

  async getMyRecentChanges(workspaceKey: string): Promise<ActivityEvent[]> {
    const { user } = this.requireWorkspace(workspaceKey);
    const { issues } = await this.openIssues(workspaceKey);
    const mine = new Set(issues.filter(({ assigneeId }) => assigneeId === user.id).map(({ id }) => id));
    return clone(recentChanges(this.db.activity.filter(({ issueId }) => issueId !== null && mine.has(issueId))));
  }

  /** Unarchived issues in the active projects this person can open. */
  private async openIssues(workspaceKey: string) {
    const [session, projects] = await Promise.all([this.getSession(), this.listProjects(workspaceKey, { includeArchived: false })]);
    const ids = new Set(projects.map(({ id }) => id));
    return {
      roles: session?.effectiveRoleForProject ?? {},
      issues: this.db.issues.filter(({ projectId, archivedAt }) => ids.has(projectId) && !archivedAt),
    };
  }

  async listPeople(workspaceKey: string, filters: PeopleFilters = {}): Promise<PeopleDirectory> {
    const { scope, people } = await this.loadPeople(workspaceKey);
    return clone(buildDirectory(scope, people, filters));
  }

  async getPerson(workspaceKey: string, userId: string): Promise<MemberProfile> {
    const { scope, person, issues } = await this.assignedIssues(workspaceKey, userId);
    return clone(buildProfile(person, issues, scope.viewer.id));
  }

  async getPersonPreview(workspaceKey: string, userId: string): Promise<MemberPreview> {
    return clone(buildPreview(findPerson((await this.loadPeople(workspaceKey)).people, userId)));
  }

  async listPersonWork(workspaceKey: string, userId: string): Promise<MemberIssue[]> {
    return clone(currentAssignments((await this.assignedIssues(workspaceKey, userId)).issues));
  }

  async listPersonActivity(workspaceKey: string, userId: string): Promise<ActivityEvent[]> {
    const { scope, people } = await this.loadPeople(workspaceKey);
    const person = findPerson(people, userId);
    const open = new Set(scope.projects.map(({ id }) => id));
    return clone(this.db.activity
      .filter(({ actorId, projectId, issueId }) => actorId === person.user.id && open.has(projectId) && issueId !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, MEMBER_ACTIVITY_LIMIT));
  }

  async getMyProfile(workspaceKey: string): Promise<OwnProfile> {
    const { user } = this.requireWorkspace(workspaceKey);
    return clone(ownProfile({ ...user, ...this.db.profiles[user.id] }));
  }

  async updateMyProfile(workspaceKey: string, input: UpdateProfileInput): Promise<OwnProfile> {
    const { user } = this.requireWorkspace(workspaceKey);
    const { expectedVersion, name, ...fields } = parseProfileUpdate(input);
    if ((this.db.profiles[user.id]?.profileVersion ?? 0) !== expectedVersion) throw profileConflict();
    if (name !== user.name) Object.assign(user, { name, initials: initialsOf(name) });
    this.db.profiles[user.id] = { ...fields, profileVersion: expectedVersion + 1 };
    return this.getMyProfile(workspaceKey);
  }

  async updateMyPhoto(workspaceKey: string, image: string | null): Promise<void> {
    const { user } = this.requireWorkspace(workspaceKey);
    const photo = image === null ? null : parsePhoto(image);
    for (const [id, { userId }] of Object.entries(this.db.photos)) if (userId === user.id) delete this.db.photos[id];
    delete user.avatarUrl;
    if (!photo) return;
    const id = `${user.id}_${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    this.db.photos[id] = { userId: user.id, image: photo };
    user.avatarUrl = photoPath(id);
  }

  async getPhoto(photoId: string): Promise<Photo> {
    const session = await this.getSession();
    const photo = this.db.photos[photoId];
    const active = (userId: string) => this.db.workspaceMembers.some((member) => member.userId === userId && member.active);
    if (!session || !photo || !active(session.user.id) || !active(photo.userId)) throw photoMissing();
    return { image: photo.image };
  }

  private async loadPeople(workspaceKey: string) {
    const { user, workspaceRole } = this.requireWorkspace(workspaceKey);
    const scope: PeopleScope = {
      viewer: { id: user.id, role: workspaceRole },
      projects: await this.listProjects(workspaceKey, { includeArchived: false }),
      memberships: this.db.projectMembers,
      members: this.db.workspaceMembers,
    };
    return { scope, people: visiblePeople(scope, this.db.users.map((item) => ({ ...item, ...this.db.profiles[item.id] }))) };
  }

  private async assignedIssues(workspaceKey: string, userId: string) {
    const { scope, people } = await this.loadPeople(workspaceKey);
    const person = findPerson(people, userId);
    const open = new Set(scope.projects.map(({ id }) => id));
    return { scope, person, issues: this.db.issues.filter((item) => item.assigneeId === userId && open.has(item.projectId) && !item.archivedAt) };
  }

  async searchWorkspace(workspaceKey: string, q: string): Promise<SearchResult> {
    const query = q.trim().toLowerCase();
    const accessibleProjects = await this.listProjects(workspaceKey, {
      includeArchived: true,
    });
    const projectIds = new Set(accessibleProjects.map((p) => p.id));

    const projects = accessibleProjects.filter(
      (p) =>
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.key.toLowerCase().includes(query)
    );

    const issues = this.db.issues
      .filter((i) => {
        if (!projectIds.has(i.projectId) || i.archivedAt) return false;
        if (!query) return true;
        return (
          i.key.toLowerCase().includes(query) ||
          i.title.toLowerCase().includes(query)
        );
      })
      .slice(0, 20)
      .map((i) => {
        const projIssues = this.db.issues.filter((x) => x.projectId === i.projectId);
        return this.decorateIssue(i, projIssues);
      });

    return { projects, issues };
  }

  async listNotifications(workspaceKey: string): Promise<Notification[]> {
    const { user, workspace } = this.requireWorkspace(workspaceKey);
    return clone(
      this.db.notifications
        .filter((n) => n.workspaceId === workspace.id && n.recipientId === user.id)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    );
  }

  async markNotificationRead(
    workspaceKey: string,
    notificationId: string
  ): Promise<Notification> {
    const { user } = this.requireWorkspace(workspaceKey);
    const ntf = this.db.notifications.find(
      (n) => n.id === notificationId && n.recipientId === user.id
    );
    if (!ntf) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Notification not found.",
      });
    }
    ntf.readAt = this.tickNow();
    return clone(ntf);
  }

  async listIssues(
    workspaceKey: string,
    projectKey: string,
    filters?: IssueFilterParams
  ): Promise<PaginatedIssues> {
    const { project } = this.requireProjectAccess(workspaceKey, projectKey);
    const allProjectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const decoratedAll = allProjectIssues.map((i) =>
      this.decorateIssue(i, allProjectIssues)
    );
    const byId = new Map(decoratedAll.map((i) => [i.id, i]));

    const today = this.nowIso.slice(0, 10);
    const q = filters?.q?.trim().toLowerCase() ?? "";

    let matched = decoratedAll.filter((issue) => {
      if (!filters?.includeArchived && issue.archivedAt) return false;
      if (filters?.includeEpics === false && issue.type === "EPIC") return false;
      if (q) {
        const hit =
          issue.key.toLowerCase().includes(q) ||
          issue.title.toLowerCase().includes(q) ||
          issue.description.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (filters?.assigneeIds?.length) {
        const wantsUnassigned = filters.assigneeIds.includes("__UNASSIGNED__");
        const hit =
          (wantsUnassigned && issue.assigneeId === null) ||
          (issue.assigneeId !== null && filters.assigneeIds.includes(issue.assigneeId));
        if (!hit) return false;
      }
      if (filters?.statuses?.length && !filters.statuses.includes(issue.status)) {
        return false;
      }
      if (filters?.priorities?.length && !filters.priorities.includes(issue.priority)) {
        return false;
      }
      if (filters?.types?.length && !filters.types.includes(issue.type)) {
        return false;
      }
      if (filters?.parentId && issue.parentId !== filters.parentId) {
        return false;
      }
      if (filters?.blocked === true && !issue.isBlocked) return false;
      if (
        filters?.overdue === true &&
        !(isOpenStatus(issue.status) && issue.dueDate && issue.dueDate < today)
      ) {
        return false;
      }
      if (filters?.planRunId && issue.provenance.runId !== filters.planRunId) {
        return false;
      }
      return true;
    });

    const sortField = filters?.sort ?? "rank";
    const dir = filters?.sortDir === "desc" ? -1 : 1;
    matched = [...matched].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "priority":
          cmp = ISSUE_PRIORITY_RANK[a.priority] - ISSUE_PRIORITY_RANK[b.priority];
          break;
        case "dueDate":
          cmp = (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99");
          break;
        case "updatedAt":
          cmp = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
          break;
        case "createdAt":
          cmp = Date.parse(a.createdAt) - Date.parse(b.createdAt);
          break;
        case "key":
          cmp = a.number - b.number;
          break;
        case "storyPoints":
          cmp = (a.storyPoints ?? -1) - (b.storyPoints ?? -1);
          break;
        case "rank":
        default:
          cmp = a.rank - b.rank;
          break;
      }
      if (cmp !== 0) return cmp * dir;
      return a.id.localeCompare(b.id);
    });

    const page = filters?.page ?? 1;
    const pageSize = filters?.pageSize ?? 50;
    const total = matched.length;
    const start = (page - 1) * pageSize;
    const pageItems = matched.slice(start, start + pageSize);

    // Collect contextual ancestors for filtered tree views (FR-013)
    const matchedIds = new Set(pageItems.map((i) => i.id));
    const ancestorMap = new Map<string, Issue>();
    for (const item of pageItems) {
      let parentId = item.parentId;
      while (parentId) {
        if (matchedIds.has(parentId) || ancestorMap.has(parentId)) break;
        const anc = byId.get(parentId);
        if (!anc) break;
        ancestorMap.set(anc.id, anc);
        parentId = anc.parentId;
      }
    }

    return {
      items: pageItems,
      ancestorItems: Array.from(ancestorMap.values()),
      total,
      page,
      pageSize,
    };
  }

  async getIssue(
    workspaceKey: string,
    projectKey: string,
    issueKey: string
  ): Promise<IssueDetail> {
    const { project } = this.requireProjectAccess(workspaceKey, projectKey);
    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const found = projectIssues.find(
      (i) => i.key.toUpperCase() === issueKey.toUpperCase() || i.id === issueKey
    );
    if (!found) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: `Issue '${issueKey}' not found in project ${project.key}.`,
      });
    }
    const issue = this.decorateIssue(found, projectIssues);
    const parent = found.parentId
      ? projectIssues.find((i) => i.id === found.parentId) ?? null
      : null;
    const children = projectIssues
      .filter((i) => i.parentId === found.id && !i.archivedAt)
      .map((c) => this.decorateIssue(c, projectIssues));
    const blockers = found.dependsOn
      .map((depId) => projectIssues.find((i) => i.id === depId))
      .filter((x): x is Issue => Boolean(x))
      .map((b) => this.decorateIssue(b, projectIssues));
    const dependents = projectIssues
      .filter((i) => i.dependsOn.includes(found.id) && !i.archivedAt)
      .map((d) => this.decorateIssue(d, projectIssues));
    const comments = this.db.comments
      .filter((c) => c.issueId === found.id && !c.deletedAt)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const activity = this.db.activity
      .filter((a) => a.issueId === found.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const assignee = found.assigneeId
      ? this.db.users.find((u) => u.id === found.assigneeId) ?? null
      : null;
    const reporter =
      this.db.users.find((u) => u.id === found.reporterId) ?? this.db.users[0];

    return {
      issue,
      parent: parent ? this.decorateIssue(parent, projectIssues) : null,
      children,
      blockers,
      dependents,
      comments: clone(comments),
      activity: clone(activity),
      assignee: assignee ? clone(assignee) : null,
      reporter: clone(reporter),
    };
  }

  async createIssue(
    workspaceKey: string,
    projectKey: string,
    input: CreateIssueInput,
    idempotencyKey?: string
  ): Promise<Issue> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "ISSUE_CREATE")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Viewers cannot create issues.",
      });
    }
    if (idempotencyKey && this.db.idempotencyKeys[idempotencyKey]) {
      return clone(this.db.idempotencyKeys[idempotencyKey] as Issue);
    }

    const parsed = CreateIssueInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const err of parsed.error.issues) {
        fieldErrors[err.path.join(".")] = err.message;
      }
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid issue fields.",
        fieldErrors,
      });
    }
    const data = parsed.data;
    if (data.startDate && data.dueDate && data.dueDate < data.startDate) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Due date must be on or after start date.",
        fieldErrors: { dueDate: "Due date cannot be earlier than start date." },
      });
    }
    if (data.assigneeId) {
      const eligible = this.db.projectMembers.some(
        (m) =>
          m.projectId === project.id &&
          m.userId === data.assigneeId &&
          m.active &&
          m.role !== "VIEWER"
      );
      if (!eligible) {
        throw new WorkspaceApiError({
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Assignee must be an active non-Viewer member of this project.",
          fieldErrors: { assigneeId: "Selected user is not an eligible project member." },
        });
      }
    }

    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const tempId = nextId("iss");
    const parentCheck = validateParentAssignment(
      tempId,
      data.type,
      data.parentId,
      project.id,
      projectIssues
    );
    if (!parentCheck.valid) {
      throw new WorkspaceApiError({
        status: 422,
        code: parentCheck.code ?? "INVALID_HIERARCHY",
        message: parentCheck.message ?? "Invalid parent selection.",
      });
    }
    const depCheck = validateDependencies(
      tempId,
      data.dependsOn,
      project.id,
      projectIssues
    );
    if (!depCheck.valid) {
      throw new WorkspaceApiError({
        status: 422,
        code: depCheck.code ?? "CYCLE_DETECTED",
        message: depCheck.message ?? "Invalid dependencies.",
      });
    }

    project.seq += 1;
    project.contextVersion += 1;
    const maxRank = projectIssues
      .filter((i) => i.status === "TODO")
      .reduce((m, i) => Math.max(m, i.rank), 0);
    const now = this.tickNow();

    const created: Issue = {
      id: tempId,
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      key: `${project.key}-${project.seq}`,
      number: project.seq,
      title: data.title,
      description: sanitizeText(data.description),
      type: data.type,
      status: "TODO",
      priority: data.priority,
      storyPoints: data.storyPoints,
      assigneeId: data.assigneeId,
      reporterId: user.id,
      parentId: data.parentId,
      dependsOn: Array.from(new Set(data.dependsOn)),
      acceptanceCriteria: data.acceptanceCriteria,
      labels: data.labels,
      requiredSkills: data.requiredSkills,
      startDate: data.startDate,
      dueDate: data.dueDate,
      resolution: null,
      rank: maxRank + 100,
      version: 1,
      provenance: {
        kind: "MANUAL",
        runId: null,
        revisionId: null,
        draftItemId: null,
        requirementRefs: [],
      },
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      closedAt: null,
      archivedAt: null,
    };

    this.db.issues.push(created);
    this.recordActivity({
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      issueId: created.id,
      issueKey: created.key,
      issueTitle: created.title,
      action: "ISSUE_CREATED",
      actorId: user.id,
      actorName: user.name,
      diffs: [
        { field: "title", before: null, after: created.title },
        { field: "priority", before: null, after: created.priority },
      ],
    });
    this.notifyAssignee({
      workspaceKey,
      projectKey: project.key,
      issue: created,
      actorId: user.id,
    });
    if (idempotencyKey) {
      this.db.idempotencyKeys[idempotencyKey] = clone(created);
    }
    return this.decorateIssue(created, [...projectIssues, created]);
  }

  async updateIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    patch: UpdateIssueInput
  ): Promise<Issue> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    const parsed = UpdateIssueInputSchema.safeParse(patch);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const err of parsed.error.issues) {
        fieldErrors[err.path.join(".")] = err.message;
      }
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid issue update.",
        fieldErrors,
      });
    }
    const data = parsed.data;
    const issue = this.db.issues.find(
      (i) => i.projectId === project.id && (i.id === issueId || i.key === issueId)
    );
    if (!issue) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Issue not found.",
      });
    }
    if (issue.archivedAt) {
      throw new WorkspaceApiError({
        status: 422,
        code: "ARCHIVED_READONLY",
        message: "Restore this archived issue before editing it.",
      });
    }
    if (issue.version !== data.expectedVersion) {
      throw new WorkspaceApiError({
        status: 409,
        code: "VERSION_CONFLICT",
        message:
          "This issue was updated elsewhere. Reload the latest version to preserve and reapply your edits.",
        details: { currentVersion: issue.version, expectedVersion: data.expectedVersion },
      });
    }

    const planningFieldsTouched =
      data.priority !== undefined ||
      data.storyPoints !== undefined ||
      data.assigneeId !== undefined ||
      data.parentId !== undefined ||
      data.type !== undefined;

    if (planningFieldsTouched && !canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message:
          "Only a Project Lead or Admin can change priority, story points, assignee, or hierarchy.",
      });
    }
    if (!canPerform(role, "ISSUE_EDIT_CONTENT")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Your role does not permit editing issues.",
      });
    }

    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);

    const nextStart = data.startDate !== undefined ? data.startDate : issue.startDate;
    const nextDue = data.dueDate !== undefined ? data.dueDate : issue.dueDate;
    if (nextStart && nextDue && nextDue < nextStart) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Due date must be on or after start date.",
        fieldErrors: { dueDate: "Due date cannot be earlier than start date." },
      });
    }

    if (data.assigneeId !== undefined && data.assigneeId !== null) {
      const eligible = this.db.projectMembers.some(
        (m) =>
          m.projectId === project.id &&
          m.userId === data.assigneeId &&
          m.active &&
          m.role !== "VIEWER"
      );
      if (!eligible) {
        throw new WorkspaceApiError({
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Assignee must be an active eligible project member.",
        });
      }
    }

    const nextType = data.type ?? issue.type;
    const nextParent = data.parentId !== undefined ? data.parentId : issue.parentId;
    if (data.type !== undefined || data.parentId !== undefined) {
      const parentCheck = validateParentAssignment(
        issue.id,
        nextType,
        nextParent,
        project.id,
        projectIssues
      );
      if (!parentCheck.valid) {
        throw new WorkspaceApiError({
          status: 422,
          code: parentCheck.code ?? "INVALID_HIERARCHY",
          message: parentCheck.message ?? "Invalid hierarchy.",
        });
      }
    }

    let nextResolution = issue.resolution;
    if (data.status !== undefined && data.status !== issue.status) {
      const check = validateStatusTransition({
        issue,
        toStatus: data.status,
        role,
        allProjectIssues: projectIssues,
        resolution: data.resolution,
        reason: data.reason,
      });
      if (!check.allowed) {
        throw new WorkspaceApiError({
          status: check.code === "FORBIDDEN" ? 403 : 422,
          code: check.code ?? "INVALID_TRANSITION",
          message: check.message ?? "Transition not allowed.",
        });
      }
      nextResolution = check.nextResolution;
    }

    const diffs: ActivityEvent["diffs"] = [];
    const record = (field: string, before: unknown, after: unknown) => {
      const b = before === null || before === undefined ? null : String(before);
      const a = after === null || after === undefined ? null : String(after);
      if (b !== a) diffs.push({ field, before: b, after: a });
    };

    const prevAssignee = issue.assigneeId;

    if (data.title !== undefined) {
      record("title", issue.title, data.title);
      issue.title = data.title;
    }
    if (data.description !== undefined) {
      const clean = sanitizeText(data.description);
      record("description", issue.description.length > 0 ? "updated" : null, "updated");
      issue.description = clean;
    }
    if (data.type !== undefined) {
      record("type", issue.type, data.type);
      issue.type = data.type;
    }
    if (data.priority !== undefined) {
      record("priority", issue.priority, data.priority);
      issue.priority = data.priority;
    }
    if (data.storyPoints !== undefined) {
      record("storyPoints", issue.storyPoints, data.storyPoints);
      issue.storyPoints = data.storyPoints;
    }
    if (data.assigneeId !== undefined) {
      record("assigneeId", issue.assigneeId, data.assigneeId);
      issue.assigneeId = data.assigneeId;
    }
    if (data.parentId !== undefined) {
      record("parentId", issue.parentId, data.parentId);
      issue.parentId = data.parentId;
    }
    if (data.acceptanceCriteria !== undefined) {
      issue.acceptanceCriteria = data.acceptanceCriteria;
    }
    if (data.labels !== undefined) issue.labels = data.labels;
    if (data.requiredSkills !== undefined) issue.requiredSkills = data.requiredSkills;
    if (data.startDate !== undefined) {
      record("startDate", issue.startDate, data.startDate);
      issue.startDate = data.startDate;
    }
    if (data.dueDate !== undefined) {
      record("dueDate", issue.dueDate, data.dueDate);
      issue.dueDate = data.dueDate;
    }
    if (data.status !== undefined && data.status !== issue.status) {
      record("status", issue.status, data.status);
      issue.status = data.status;
      issue.resolution = nextResolution;
      const now = this.tickNow();
      if (data.status === "DONE") {
        issue.completedAt = now;
        issue.closedAt = null;
      } else if (data.status === "CLOSED") {
        issue.closedAt = now;
      } else {
        issue.completedAt = null;
        issue.closedAt = null;
      }
    }

    issue.version += 1;
    issue.updatedAt = this.tickNow();
    project.contextVersion += 1;

    if (diffs.length > 0) {
      this.recordActivity({
        workspaceId: workspace.id,
        projectId: project.id,
        projectKey: project.key,
        issueId: issue.id,
        issueKey: issue.key,
        issueTitle: issue.title,
        action: "ISSUE_UPDATED",
        actorId: user.id,
        actorName: user.name,
        reason: data.reason ?? null,
        diffs,
      });
    }

    if (issue.assigneeId && issue.assigneeId !== prevAssignee) {
      this.notifyAssignee({
        workspaceKey,
        projectKey: project.key,
        issue,
        actorId: user.id,
      });
    }

    return this.decorateIssue(issue, projectIssues);
  }

  async moveIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    input: MoveIssueInput
  ): Promise<Issue> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    const parsed = MoveIssueInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Invalid move payload.",
      });
    }
    const data = parsed.data;
    const issue = this.db.issues.find(
      (i) => i.projectId === project.id && (i.id === issueId || i.key === issueId)
    );
    if (!issue) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Issue not found.",
      });
    }
    if (issue.version !== data.expectedVersion) {
      throw new WorkspaceApiError({
        status: 409,
        code: "VERSION_CONFLICT",
        message: "Issue changed in another session. Refresh and retry.",
      });
    }

    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const check = validateStatusTransition({
      issue,
      toStatus: data.toStatus,
      role,
      allProjectIssues: projectIssues,
      resolution: data.resolution,
      reason: data.reason,
    });
    if (!check.allowed) {
      throw new WorkspaceApiError({
        status: check.code === "FORBIDDEN" ? 403 : 422,
        code: check.code ?? "INVALID_TRANSITION",
        message: check.message ?? "Cannot move issue to target column.",
      });
    }

    const prevStatus = issue.status;
    issue.status = data.toStatus;
    issue.resolution = check.nextResolution;

    // Recompute rank between neighbors if provided
    const targetLane = projectIssues
      .filter((i) => i.status === data.toStatus && i.id !== issue.id && !i.archivedAt)
      .sort((a, b) => a.rank - b.rank);
    const before = data.beforeIssueId
      ? targetLane.find((i) => i.id === data.beforeIssueId)
      : undefined;
    const after = data.afterIssueId
      ? targetLane.find((i) => i.id === data.afterIssueId)
      : undefined;

    if (before && after) {
      issue.rank = (before.rank + after.rank) / 2;
    } else if (before) {
      issue.rank = before.rank + 50;
    } else if (after) {
      issue.rank = after.rank - 50;
    } else {
      const maxRank = targetLane.reduce((m, i) => Math.max(m, i.rank), 0);
      issue.rank = maxRank + 100;
    }

    const now = this.tickNow();
    if (data.toStatus === "DONE") {
      issue.completedAt = now;
      issue.closedAt = null;
    } else if (data.toStatus === "CLOSED") {
      issue.closedAt = now;
    } else if (prevStatus !== data.toStatus) {
      issue.completedAt = null;
      issue.closedAt = null;
    }

    issue.version += 1;
    issue.updatedAt = now;
    project.contextVersion += 1;

    if (prevStatus !== data.toStatus) {
      this.recordActivity({
        workspaceId: workspace.id,
        projectId: project.id,
        projectKey: project.key,
        issueId: issue.id,
        issueKey: issue.key,
        issueTitle: issue.title,
        action: "ISSUE_MOVED",
        actorId: user.id,
        actorName: user.name,
        reason: data.reason ?? null,
        diffs: [{ field: "status", before: prevStatus, after: data.toStatus }],
      });
    }

    return this.decorateIssue(issue, projectIssues);
  }

  async setDependencies(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    input: { dependsOn: string[]; expectedVersion: number }
  ): Promise<Issue> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can modify issue dependencies.",
      });
    }
    const issue = this.db.issues.find(
      (i) => i.projectId === project.id && (i.id === issueId || i.key === issueId)
    );
    if (!issue) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Issue not found.",
      });
    }
    if (issue.version !== input.expectedVersion) {
      throw new WorkspaceApiError({
        status: 409,
        code: "VERSION_CONFLICT",
        message: "Issue version conflict while updating dependencies.",
      });
    }

    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const check = validateDependencies(
      issue.id,
      input.dependsOn,
      project.id,
      projectIssues
    );
    if (!check.valid) {
      throw new WorkspaceApiError({
        status: 422,
        code: check.code ?? "CYCLE_DETECTED",
        message: check.message ?? "Invalid dependency link.",
      });
    }

    const prev = issue.dependsOn.join(", ");
    issue.dependsOn = Array.from(new Set(input.dependsOn));
    issue.version += 1;
    issue.updatedAt = this.tickNow();
    project.contextVersion += 1;

    this.recordActivity({
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      issueId: issue.id,
      issueKey: issue.key,
      issueTitle: issue.title,
      action: "DEPENDENCIES_UPDATED",
      actorId: user.id,
      actorName: user.name,
      diffs: [{ field: "dependsOn", before: prev || null, after: issue.dependsOn.join(", ") || null }],
    });

    return this.decorateIssue(issue, projectIssues);
  }

  async archiveIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    expectedVersion: number
  ): Promise<Issue> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can archive issues.",
      });
    }
    const issue = this.db.issues.find(
      (i) => i.projectId === project.id && (i.id === issueId || i.key === issueId)
    );
    if (!issue) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
    }
    if (issue.version !== expectedVersion) {
      throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Stale issue version." });
    }

    const activeChildren = this.db.issues.filter(
      (i) => i.projectId === project.id && i.parentId === issue.id && !i.archivedAt
    );
    if (activeChildren.length > 0) {
      throw new WorkspaceApiError({
        status: 422,
        code: "INVALID_HIERARCHY",
        message: `Cannot archive while ${activeChildren.length} active child item(s) exist. Reparent or archive them first.`,
      });
    }
    const activeDependents = this.db.issues.filter(
      (i) => i.projectId === project.id && i.dependsOn.includes(issue.id) && !i.archivedAt
    );
    if (activeDependents.length > 0) {
      throw new WorkspaceApiError({
        status: 422,
        code: "INVALID_HIERARCHY",
        message: `Cannot archive while ${activeDependents.map((d) => d.key).join(", ")} depend on this issue.`,
      });
    }

    issue.archivedAt = this.tickNow();
    issue.version += 1;
    issue.updatedAt = this.tickNow();
    project.contextVersion += 1;

    this.recordActivity({
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      issueId: issue.id,
      issueKey: issue.key,
      issueTitle: issue.title,
      action: "ISSUE_ARCHIVED",
      actorId: user.id,
      actorName: user.name,
      diffs: [{ field: "archivedAt", before: null, after: issue.archivedAt }],
    });
    return clone(issue);
  }

  async restoreIssue(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    expectedVersion: number
  ): Promise<Issue> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can restore archived issues.",
      });
    }
    const issue = this.db.issues.find(
      (i) => i.projectId === project.id && (i.id === issueId || i.key === issueId)
    );
    if (!issue) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
    }
    if (issue.version !== expectedVersion) {
      throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Stale issue version." });
    }

    issue.archivedAt = null;
    issue.version += 1;
    issue.updatedAt = this.tickNow();
    project.contextVersion += 1;

    this.recordActivity({
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      issueId: issue.id,
      issueKey: issue.key,
      issueTitle: issue.title,
      action: "ISSUE_RESTORED",
      actorId: user.id,
      actorName: user.name,
      diffs: [{ field: "archivedAt", before: "archived", after: null }],
    });
    return clone(issue);
  }

  async addComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    body: string
  ): Promise<Comment> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "COMMENT_WRITE")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Viewers cannot post comments.",
      });
    }
    const trimmed = sanitizeText(body.trim());
    if (!trimmed) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Comment cannot be empty.",
        fieldErrors: { body: "Enter a comment before posting." },
      });
    }
    const issue = this.db.issues.find(
      (i) => i.projectId === project.id && (i.id === issueId || i.key === issueId)
    );
    if (!issue) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Issue not found." });
    }

    const now = this.tickNow();
    const comment: Comment = {
      id: nextId("cmt"),
      workspaceId: workspace.id,
      projectId: project.id,
      issueId: issue.id,
      authorId: user.id,
      authorName: user.name,
      authorInitials: user.initials,
      authorColor: user.avatarColor,
      body: trimmed,
      version: 1,
      editedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.comments.push(comment);
    this.recordActivity({
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      issueId: issue.id,
      issueKey: issue.key,
      issueTitle: issue.title,
      action: "COMMENT_ADDED",
      actorId: user.id,
      actorName: user.name,
      diffs: [{ field: "comment", before: null, after: trimmed.slice(0, 80) }],
    });
    return clone(comment);
  }

  async updateComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    commentId: string,
    body: string,
    expectedVersion: number
  ): Promise<Comment> {
    const { user, project } = this.requireProjectAccess(workspaceKey, projectKey);
    this.ensureProjectMutable(project);
    const comment = this.db.comments.find(
      (c) => c.id === commentId && c.projectId === project.id && !c.deletedAt
    );
    if (!comment) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Comment not found." });
    }
    if (comment.authorId !== user.id) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only the comment author can edit this comment.",
      });
    }
    if (comment.version !== expectedVersion) {
      throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "Comment version conflict." });
    }
    const trimmed = sanitizeText(body.trim());
    if (!trimmed) {
      throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Comment cannot be empty." });
    }
    comment.body = trimmed;
    comment.version += 1;
    comment.editedAt = this.tickNow();
    comment.updatedAt = this.tickNow();
    return clone(comment);
  }

  async deleteComment(
    workspaceKey: string,
    projectKey: string,
    issueId: string,
    commentId: string
  ): Promise<void> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    const comment = this.db.comments.find(
      (c) => c.id === commentId && c.projectId === project.id && !c.deletedAt
    );
    if (!comment) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Comment not found." });
    }
    const isAuthor = comment.authorId === user.id;
    const canModerate = canPerform(role, "COMMENT_MODERATE");
    if (!isAuthor && !canModerate) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "You cannot delete another member's comment.",
      });
    }
    comment.deletedAt = this.tickNow();
    const issue = this.db.issues.find((i) => i.id === comment.issueId);
    this.recordActivity({
      workspaceId: workspace.id,
      projectId: project.id,
      projectKey: project.key,
      issueId: comment.issueId,
      issueKey: issue?.key ?? null,
      issueTitle: issue?.title ?? null,
      action: isAuthor ? "COMMENT_DELETED" : "COMMENT_MODERATED",
      actorId: user.id,
      actorName: user.name,
      diffs: [{ field: "comment", before: comment.body.slice(0, 60), after: null }],
    });
  }

  async getOverview(
    workspaceKey: string,
    projectKey: string
  ): Promise<OverviewMetrics> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const projectActivity = this.db.activity.filter((a) => a.projectId === project.id);
    const members = this.db.projectMembers
      .filter((m) => m.projectId === project.id && m.active && m.role !== "VIEWER")
      .map((m) => ({
        user: this.db.users.find((u) => u.id === m.userId)!,
        capacityWindow:
          this.db.capacityWindows.find((c) => c.userId === m.userId) ?? null,
      }));
    const runs = this.db.planRuns.filter((r) => r.projectId === project.id);

    return computeOverviewMetrics({
      projectIssues,
      activity: projectActivity,
      members,
      planRuns: runs,
      nowIso: this.nowIso,
      includeCapacityDetails: canPerform(role, "CAPACITY_VIEW_DETAILED"),
    });
  }

  async listMembers(
    workspaceKey: string,
    projectKey: string
  ): Promise<ProjectMemberDetail[]> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    const includeCapacity = canPerform(role, "CAPACITY_VIEW_DETAILED");
    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const openLeaves = getExecutableLeaves(projectIssues).filter((i) =>
      isOpenStatus(i.status)
    );

    return this.db.projectMembers
      .filter((m) => m.projectId === project.id)
      .map((m) => {
        const user = this.db.users.find((u) => u.id === m.userId)!;
        const cap =
          this.db.capacityWindows.find((c) => c.userId === m.userId) ?? null;
        const userLeaves = openLeaves.filter((i) => i.assigneeId === m.userId);
        const committedPoints = userLeaves.reduce(
          (sum, i) => sum + (i.storyPoints ?? 0),
          0
        );
        const unestimatedCount = userLeaves.filter(
          (i) => i.storyPoints === null
        ).length;
        const usable = cap?.usablePoints ?? null;
        const remainingPoints =
          usable === null || unestimatedCount > 0
            ? null
            : usable - committedPoints;

        return {
          ...clone(m),
          user: clone(user),
          ...(includeCapacity
            ? {
                capacityWindow: cap ? clone(cap) : null,
                committedPoints,
                unestimatedCount,
                remainingPoints,
              }
            : {}),
        };
      });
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
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    this.ensureProjectMutable(project);
    if (!canPerform(role, "PROJECT_MANAGE_MEMBERS")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can update project roster details.",
      });
    }
    const pm = this.db.projectMembers.find(
      (m) => m.projectId === project.id && m.userId === userId
    );
    if (!pm) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Project member not found." });
    }
    if (
      pm.role === "LEAD" &&
      ((patch.role && patch.role !== "LEAD") || patch.active === false)
    ) {
      const leads = this.db.projectMembers.filter(
        (m) => m.projectId === project.id && m.role === "LEAD" && m.active
      );
      if (leads.length <= 1) {
        throw new WorkspaceApiError({
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Cannot revoke or demote the last active Project Lead.",
        });
      }
    }
    if (patch.role !== undefined) pm.role = patch.role;
    if (patch.active !== undefined) pm.active = patch.active;
    if (patch.skillTags !== undefined) {
      pm.skillTags = Array.from(
        new Set(patch.skillTags.map((s) => s.trim().toLowerCase()).filter(Boolean))
      );
    }
    if (patch.availabilityNotes !== undefined) {
      pm.availabilityNotes = patch.availabilityNotes;
    }
    pm.version += 1;
    project.contextVersion += 1;

    const all = await this.listMembers(workspaceKey, projectKey);
    return all.find((m) => m.userId === userId)!;
  }

  async upsertCapacity(
    workspaceKey: string,
    userId: string,
    input: UpsertCapacityInput
  ): Promise<CapacityWindow> {
    const { user, workspace, workspaceRole } = this.requireWorkspace(workspaceKey);
    const isLeadAnywhere =
      workspaceRole === "ADMIN" ||
      this.db.projectMembers.some(
        (m) => m.userId === user.id && m.role === "LEAD" && m.active
      );
    if (!isLeadAnywhere) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can edit planning-window capacity.",
      });
    }
    const parsed = UpsertCapacityInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid capacity window values.",
      });
    }
    if (parsed.data.windowEnd < parsed.data.windowStart) {
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Window end date must be on or after start date.",
      });
    }

    let existing = this.db.capacityWindows.find(
      (c) => c.workspaceId === workspace.id && c.userId === userId
    );
    if (existing) {
      existing.windowStart = parsed.data.windowStart;
      existing.windowEnd = parsed.data.windowEnd;
      existing.usablePoints = parsed.data.usablePoints;
      existing.availabilityPercent = parsed.data.availabilityPercent;
      existing.timeOffSummary = parsed.data.timeOffSummary;
      existing.version += 1;
    } else {
      existing = {
        id: nextId("cap"),
        workspaceId: workspace.id,
        userId,
        windowStart: parsed.data.windowStart,
        windowEnd: parsed.data.windowEnd,
        usablePoints: parsed.data.usablePoints,
        availabilityPercent: parsed.data.availabilityPercent,
        timeOffSummary: parsed.data.timeOffSummary,
        version: 1,
      };
      this.db.capacityWindows.push(existing);
    }
    return clone(existing);
  }

  async listDocuments(
    workspaceKey: string,
    projectKey: string
  ): Promise<RequirementDocument[]> {
    const { project } = this.requireProjectAccess(workspaceKey, projectKey);
    const projectIssues = this.db.issues.filter(
      (i) => i.projectId === project.id && !i.archivedAt
    );

    return this.db.documents
      .filter((d) => d.projectId === project.id)
      .map((doc) => {
        const counts: Record<string, number> = {};
        for (const ref of doc.currentRevision.requirementRefs) {
          counts[ref.id] = projectIssues.filter((i) =>
            i.provenance.requirementRefs.includes(ref.id)
          ).length;
        }
        return { ...clone(doc), linkedIssueCounts: counts };
      });
  }

  async saveDocumentRevision(
    workspaceKey: string,
    projectKey: string,
    input: SaveDocumentInput
  ): Promise<DocumentRevision> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "DOCS_EDIT")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can edit requirement documents.",
      });
    }
    const parsed = SaveDocumentInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const err of parsed.error.issues) {
        fieldErrors[err.path.join(".")] = err.message;
      }
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid requirement document fields.",
        fieldErrors,
      });
    }
    const data = parsed.data;
    const now = this.tickNow();

    // Extract REQ-N references mentioned in markdown
    const reqMatches = Array.from(
      new Set(data.markdown.match(/REQ-\d+/g) ?? [])
    );
    const extractedRefs = reqMatches.map((id, idx) => ({
      id,
      section: `${idx + 1}.1`,
      summary: `Requirement reference ${id}`,
      category: "FUNCTIONAL" as const,
    }));

    if (data.documentId) {
      const doc = this.db.documents.find(
        (d) => d.id === data.documentId && d.projectId === project.id
      );
      if (!doc) {
        throw new WorkspaceApiError({
          status: 404,
          code: "NOT_FOUND",
          message: "Requirement document not found.",
        });
      }
      if (data.expectedVersion && doc.version !== data.expectedVersion) {
        throw new WorkspaceApiError({
          status: 409,
          code: "VERSION_CONFLICT",
          message: "Document was updated in another session. Your draft has been preserved.",
        });
      }
      const nextRevNum = doc.currentRevision.revision + 1;
      const rev: DocumentRevision = {
        id: nextId("docv"),
        documentId: doc.id,
        workspaceId: workspace.id,
        projectId: project.id,
        revision: nextRevNum,
        title: data.title,
        markdown: sanitizeText(data.markdown),
        changeSummary: data.changeSummary,
        goal: data.goal,
        scopeSummary: data.scopeSummary,
        exclusions: data.exclusions,
        constraints: data.constraints,
        openQuestions: data.openQuestions.filter((q) => q.trim().length > 0),
        targetDate: data.targetDate,
        requirementRefs:
          extractedRefs.length > 0
            ? extractedRefs
            : doc.currentRevision.requirementRefs,
        authorId: user.id,
        authorName: user.name,
        contentHash: `hash_${nextId("h")}`,
        createdAt: now,
      };
      doc.title = data.title;
      doc.currentRevisionId = rev.id;
      doc.currentRevision = rev;
      doc.revisions.unshift(rev);
      doc.version += 1;
      doc.updatedAt = now;
      project.contextVersion += 1;

      // Mark open plan runs pointing to older doc revision as stale!
      for (const run of this.db.planRuns) {
        if (
          run.projectId === project.id &&
          run.status === "REVIEW" &&
          !run.sourceDocRevisionIds.includes(rev.id)
        ) {
          run.snapshotStale = true;
          run.staleReasons.push(
            `Document '${doc.title}' advanced to revision ${rev.revision}.`
          );
        }
      }
      return clone(rev);
    }

    const docId = nextId("doc");
    const rev: DocumentRevision = {
      id: nextId("docv"),
      documentId: docId,
      workspaceId: workspace.id,
      projectId: project.id,
      revision: 1,
      title: data.title,
      markdown: sanitizeText(data.markdown),
      changeSummary: data.changeSummary,
      goal: data.goal,
      scopeSummary: data.scopeSummary,
      exclusions: data.exclusions,
      constraints: data.constraints,
      openQuestions: data.openQuestions.filter((q) => q.trim().length > 0),
      targetDate: data.targetDate,
      requirementRefs:
        extractedRefs.length > 0
          ? extractedRefs
          : [{ id: "REQ-1", section: "1.1", summary: data.title, category: "FUNCTIONAL" }],
      authorId: user.id,
      authorName: user.name,
      contentHash: `hash_${nextId("h")}`,
      createdAt: now,
    };
    this.db.documents.unshift({
      id: docId,
      workspaceId: workspace.id,
      projectId: project.id,
      title: data.title,
      currentRevisionId: rev.id,
      currentRevision: rev,
      revisions: [rev],
      linkedIssueCounts: {},
      version: 1,
      updatedAt: now,
    });
    project.contextVersion += 1;
    return clone(rev);
  }

  private recomputePlanRevisionValidation(
    project: Project,
    run: PlanRun,
    items: DraftPlanItem[]
  ): PlanRevision {
    const projectIssues = this.db.issues.filter((i) => i.projectId === project.id);
    const members = this.db.projectMembers
      .filter((m) => m.projectId === project.id && m.active && m.role !== "VIEWER")
      .map((m) => ({
        pm: m,
        user: this.db.users.find((u) => u.id === m.userId)!,
        cap: this.db.capacityWindows.find((c) => c.userId === m.userId) ?? null,
      }));
    const workload = computeWorkloadRows({
      projectIssues,
      members: members.map((m) => ({ user: m.user, capacityWindow: m.cap })),
      includeCapacityDetails: true,
    });

    const dagErrors = validateDraftDag(items);
    const blockingErrors: string[] = [...dagErrors];
    const warnings: PlanRevision["validation"]["warnings"] = [];

    if (run.snapshotStale) {
      blockingErrors.push(
        "Snapshot is stale: recheck against current requirements and roster before publishing."
      );
    }

    const openBlockers = run.findings.filter(
      (f) => f.severity === "BLOCKER" && f.status === "OPEN"
    );
    if (openBlockers.length > 0) {
      blockingErrors.push(
        `${openBlockers.length} blocking requirement clarification(s) remain unresolved.`
      );
    }

    const proposedByUser = new Map<string, number>();
    const parentIds = new Set(
      items.map((i) => i.parentTempId).filter((x): x is string => Boolean(x))
    );

    for (const item of items) {
      if (item.type === "EPIC") continue;
      const isLeaf = !parentIds.has(item.tempId);
      if (item.assigneeId) {
        const mem = members.find((m) => m.user.id === item.assigneeId);
        if (!mem) {
          blockingErrors.push(
            `${item.tempId} (${item.title}): assigned user is not an active eligible project member.`
          );
        } else if (isLeaf && item.storyPoints !== null) {
          proposedByUser.set(
            item.assigneeId,
            (proposedByUser.get(item.assigneeId) ?? 0) + item.storyPoints
          );
        }
      } else {
        warnings.push({
          id: `warn_unassigned_${item.tempId}`,
          message: `${item.title} is unassigned (${item.unassignedReason ?? "UNASSIGNED"}).`,
          itemTempId: item.tempId,
        });
      }
    }

    const allocationLedger = members.map((m) => {
      const base = workload.find((w) => w.userId === m.user.id);
      const baselinePts = base?.estimatedPoints ?? 0;
      const unest = base?.unestimatedCount ?? 0;
      const proposed = proposedByUser.get(m.user.id) ?? 0;
      const usable = m.cap?.usablePoints ?? null;
      const residual =
        usable === null || unest > 0 ? null : usable - baselinePts - proposed;
      const overloaded = residual !== null && residual < 0;
      if (overloaded) {
        warnings.push({
          id: `warn_overload_${m.user.id}`,
          message: `${m.user.name} exceeds declared capacity (${baselinePts + proposed} / ${usable} pts).`,
          itemTempId: null,
        });
      }
      return {
        userId: m.user.id,
        userName: m.user.name,
        initials: m.user.initials,
        avatarColor: m.user.avatarColor,
        ...(m.user.avatarUrl ? { avatarUrl: m.user.avatarUrl } : {}),
        skills: m.pm.skillTags,
        usableCapacity: usable,
        baselineCommittedPoints: baselinePts,
        proposedPoints: proposed,
        residualPoints: residual,
        unestimatedBaselineCount: unest,
        overloaded,
      };
    });

    const mappedReqIds = new Set(items.flatMap((i) => i.requirementIds));
    const nextRevNumber = run.latestRevisionNumber + 1;
    return {
      id: nextId("prev"),
      runId: run.id,
      revision: nextRevNumber,
      proposalHash: hashProposal(items),
      snapshotId: run.snapshotId,
      windowStart: run.windowStart,
      windowEnd: run.windowEnd,
      items: clone(items),
      coverage: {
        inScope: Math.max(mappedReqIds.size, 1),
        mapped: mappedReqIds.size,
        approvedExceptions: 0,
      },
      validation: { blockingErrors, warnings },
      allocationLedger,
      authorId: this.currentUserId ?? "u_maya",
      authorName:
        this.db.users.find((u) => u.id === this.currentUserId)?.name ?? "Lead",
      createdAt: this.tickNow(),
    };
  }

  async listPlanRuns(workspaceKey: string, projectKey: string): Promise<PlanRun[]> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    const canSeeUnapproved = canPerform(role, "PLANNER_READ_UNAPPROVED");
    return clone(
      this.db.planRuns
        .filter(
          (r) =>
            r.projectId === project.id &&
            (canSeeUnapproved || r.status === "PUBLISHED")
        )
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    );
  }

  async getPlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string
  ): Promise<PlanRun> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    const run = this.db.planRuns.find(
      (r) => r.projectId === project.id && r.id === runId
    );
    if (!run) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Planner run not found." });
    }
    if (run.status !== "PUBLISHED" && !canPerform(role, "PLANNER_READ_UNAPPROVED")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can inspect unapproved plan proposals.",
      });
    }
    return clone(run);
  }

  async startPlanRun(
    workspaceKey: string,
    projectKey: string,
    input: StartPlanInput
  ): Promise<PlanRun> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "PLANNER_RUN_AND_PUBLISH")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can run the Planner.",
      });
    }

    const runId = nextId("run");
    const now = this.tickNow();
    const scenario = input.scenario ?? "STANDARD";
    const run: PlanRun = {
      id: runId,
      workspaceId: workspace.id,
      projectId: project.id,
      title: input.title.trim() || `Simulated Plan (${project.key})`,
      status: scenario === "NEEDS_INPUT" ? "NEEDS_INPUT" : "REVIEW",
      requestedById: user.id,
      requestedByName: user.name,
      sourceDocRevisionIds: input.documentRevisionIds,
      snapshotId: nextId("snap"),
      snapshotStale: scenario === "STALE_FAILURE",
      staleReasons:
        scenario === "STALE_FAILURE"
          ? ["Simulated stale context: source document changed during check."]
          : [],
      windowStart: input.windowStart || FIXTURE_WINDOW.start,
      windowEnd: input.windowEnd || FIXTURE_WINDOW.end,
      latestRevisionNumber: 0,
      errorMessage: null,
      findings:
        scenario === "NEEDS_INPUT"
          ? [
              {
                id: nextId("fnd"),
                requirementRefs: ["REQ-5"],
                severity: "BLOCKER",
                category: "MISSING_ACCEPTANCE_CRITERIA",
                evidence: "New plan brief omits rollback expectations for partial failures.",
                question: "Confirm whether failed publication should preserve the draft in REVIEW.",
                suggestedAssumption: "Keep draft intact in REVIEW with zero partial issues.",
                waivable: false,
                status: "OPEN",
                resolutionText: null,
                resolvedByName: null,
                resolvedAt: null,
              },
            ]
          : [],
      revisions: [],
      publication: null,
      createdAt: now,
      updatedAt: now,
    };

    if (scenario !== "NEEDS_INPUT") {
      const sampleItems: DraftPlanItem[] = [
        {
          tempId: "e_sim_1",
          type: "EPIC",
          title: `${run.title} Deliverable`,
          description: "Simulated epic derived from selected requirement revision.",
          parentTempId: null,
          dependsOnTempIds: [],
          requirementIds: ["REQ-5"],
          acceptanceCriteria: ["All leaf deliverables pass acceptance validation."],
          requiredSkills: [],
          priority: "HIGH",
          priorityReason: "Core release objective",
          storyPoints: null,
          estimateReason: "Container epic",
          assigneeId: null,
          assignmentReason: null,
          unassignedReason: null,
          alternativeAssigneeIds: [],
          overrideReason: null,
        },
        {
          tempId: "t_sim_1",
          type: "TASK",
          title: "Implement validated API contract & error envelope",
          description: "Add typed Zod validation and deterministic 409/422 error responses.",
          parentTempId: "e_sim_1",
          dependsOnTempIds: [],
          requirementIds: ["REQ-5"],
          acceptanceCriteria: ["Invalid input returns 422 with fieldErrors."],
          requiredSkills: ["backend"],
          priority: "HIGH",
          priorityReason: "Blocks UI integration",
          storyPoints: 2,
          estimateReason: "Small bounded contract task",
          assigneeId: "u_dev",
          assignmentReason: "Matches backend skill with available capacity",
          unassignedReason: null,
          alternativeAssigneeIds: ["u_maya"],
          overrideReason: null,
        },
        {
          tempId: "t_sim_2",
          type: "STORY",
          title: "Add end-to-end verification for approval-first workflow",
          description: "Cover clarify -> review -> approve -> publish flow.",
          parentTempId: "e_sim_1",
          dependsOnTempIds: ["t_sim_1"],
          requirementIds: ["REQ-5"],
          acceptanceCriteria: ["Published issues appear in Board and List with provenance."],
          requiredSkills: ["qa"],
          priority: "MEDIUM",
          priorityReason: "Required before release gate",
          storyPoints: 2,
          estimateReason: "Standard Playwright journey",
          assigneeId: null,
          assignmentReason: null,
          unassignedReason: "UNKNOWN_CAPACITY",
          alternativeAssigneeIds: ["u_noor"],
          overrideReason: null,
        },
      ];
      const rev = this.recomputePlanRevisionValidation(project, run, sampleItems);
      run.revisions.push(rev);
      run.latestRevisionNumber = rev.revision;
    }

    this.db.planRuns.unshift(run);
    return clone(run);
  }

  async submitPlanAnswers(
    workspaceKey: string,
    projectKey: string,
    runId: string,
    answers: PlanAnswerInput[]
  ): Promise<PlanRun> {
    const { user, project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    this.ensureProjectMutable(project);
    if (!canPerform(role, "PLANNER_RUN_AND_PUBLISH")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can resolve planner clarifications.",
      });
    }
    const run = this.db.planRuns.find(
      (r) => r.projectId === project.id && r.id === runId
    );
    if (!run) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Planner run not found." });
    }

    for (const ans of answers) {
      const finding = run.findings.find((f) => f.id === ans.findingId);
      if (!finding) continue;
      if (ans.action === "WAIVE" && !finding.waivable) {
        throw new WorkspaceApiError({
          status: 422,
          code: "PLAN_INVALID",
          message: `Finding '${finding.category}' is a non-waivable security/structural blocker and must be answered.`,
        });
      }
      if (!ans.resolutionText.trim()) {
        throw new WorkspaceApiError({
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Provide an answer or waiver reason.",
        });
      }
      finding.status = ans.action === "WAIVE" ? "WAIVED" : "ANSWERED";
      finding.resolutionText = ans.resolutionText.trim();
      finding.resolvedByName = user.name;
      finding.resolvedAt = this.tickNow();
    }

    const remainingBlockers = run.findings.filter(
      (f) => f.severity === "BLOCKER" && f.status === "OPEN"
    );
    if (remainingBlockers.length === 0 && run.status === "NEEDS_INPUT") {
      run.status = "REVIEW";
      if (run.revisions.length === 0) {
        const generated: DraftPlanItem[] = [
          {
            tempId: "e_clarified_1",
            type: "EPIC",
            title: "Session Expiry & Hardening Controls",
            description: "Generated after Lead clarified idle and absolute session timeout policy.",
            parentTempId: null,
            dependsOnTempIds: [],
            requirementIds: ["REQ-1", "REQ-2"],
            acceptanceCriteria: ["Sessions enforce confirmed idle and absolute timeout."],
            requiredSkills: [],
            priority: "HIGH",
            priorityReason: "Security baseline",
            storyPoints: null,
            estimateReason: "Container epic",
            assigneeId: null,
            assignmentReason: null,
            unassignedReason: null,
            alternativeAssigneeIds: [],
            overrideReason: null,
          },
          {
            tempId: "t_clarified_1",
            type: "TASK",
            title: "Enforce sliding idle timeout & absolute session cap",
            description: "Apply Lead-confirmed session expiry windows in auth middleware.",
            parentTempId: "e_clarified_1",
            dependsOnTempIds: [],
            requirementIds: ["REQ-1"],
            acceptanceCriteria: ["Expired session returns 401 and redirects to /sign-in."],
            requiredSkills: ["backend", "security"],
            priority: "HIGH",
            priorityReason: "Resolves REQ-1 blocker",
            storyPoints: 3,
            estimateReason: "Bounded auth middleware change",
            assigneeId: "u_dev",
            assignmentReason: "Matches backend + security with remaining capacity",
            unassignedReason: null,
            alternativeAssigneeIds: ["u_maya"],
            overrideReason: null,
          },
        ];
        const rev = this.recomputePlanRevisionValidation(project, run, generated);
        run.revisions.push(rev);
        run.latestRevisionNumber = rev.revision;
      }
    }

    run.updatedAt = this.tickNow();
    return clone(run);
  }

  async savePlanRevision(
    workspaceKey: string,
    projectKey: string,
    runId: string,
    items: DraftPlanItem[]
  ): Promise<PlanRevision> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    this.ensureProjectMutable(project);
    if (!canPerform(role, "PLANNER_RUN_AND_PUBLISH")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Leads or Admins can edit plan revisions.",
      });
    }
    const run = this.db.planRuns.find(
      (r) => r.projectId === project.id && r.id === runId
    );
    if (!run) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Planner run not found." });
    }
    if (run.status === "PUBLISHED") {
      throw new WorkspaceApiError({
        status: 422,
        code: "PLAN_INVALID",
        message: "Published plans are immutable.",
      });
    }
    const nextRev = this.recomputePlanRevisionValidation(project, run, items);
    run.revisions.push(nextRev);
    run.latestRevisionNumber = nextRev.revision;
    run.updatedAt = this.tickNow();
    return clone(nextRev);
  }

  async validatePlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string
  ): Promise<PlanRun> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    if (!canPerform(role, "PLANNER_RUN_AND_PUBLISH")) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Forbidden." });
    }
    const run = this.db.planRuns.find(
      (r) => r.projectId === project.id && r.id === runId
    );
    if (!run) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Planner run not found." });
    }
    // Recheck refreshes snapshot to latest document revisions
    const latestDocRevIds = this.db.documents
      .filter((d) => d.projectId === project.id)
      .map((d) => d.currentRevisionId);
    run.sourceDocRevisionIds = latestDocRevIds;
    run.snapshotId = nextId("snap");
    run.snapshotStale = false;
    run.staleReasons = [];
    const latest = run.revisions[run.revisions.length - 1];
    if (latest) {
      const refreshed = this.recomputePlanRevisionValidation(project, run, latest.items);
      run.revisions.push(refreshed);
      run.latestRevisionNumber = refreshed.revision;
    }
    run.updatedAt = this.tickNow();
    return clone(run);
  }

  async publishPlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string,
    input: PublishPlanInput,
    idempotencyKey: string
  ): Promise<PlanPublication> {
    const { user, workspace, project, role } = this.requireProjectAccess(
      workspaceKey,
      projectKey
    );
    this.ensureProjectMutable(project);
    if (!canPerform(role, "PLANNER_RUN_AND_PUBLISH")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can approve and publish a plan.",
      });
    }

    const run = this.db.planRuns.find(
      (r) => r.projectId === project.id && r.id === runId
    );
    if (!run) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Planner run not found." });
    }

    // Idempotent retry check (FR-046 / AT-15)
    if (run.publication) {
      if (
        run.publication.idempotencyKey === idempotencyKey &&
        run.publication.revision === input.revision
      ) {
        return clone(run.publication);
      }
      throw new WorkspaceApiError({
        status: 409,
        code: "IDEMPOTENCY_CONFLICT",
        message: "This run has already been published with a different revision or key.",
      });
    }

    if (run.snapshotStale || run.snapshotId !== input.snapshotId) {
      throw new WorkspaceApiError({
        status: 409,
        code: "STALE_PLAN",
        message:
          "Requirements or project context changed since this plan was generated. Run Recheck before publishing.",
        details: { staleReasons: run.staleReasons },
      });
    }

    const latestRev = run.revisions[run.revisions.length - 1];
    if (
      !latestRev ||
      latestRev.revision !== input.revision ||
      latestRev.proposalHash !== input.proposalHash
    ) {
      throw new WorkspaceApiError({
        status: 409,
        code: "VERSION_CONFLICT",
        message:
          "You attempted to approve an outdated proposal revision. Review the latest revision first.",
      });
    }

    if (latestRev.validation.blockingErrors.length > 0) {
      throw new WorkspaceApiError({
        status: 422,
        code: "PLAN_INVALID",
        message: latestRev.validation.blockingErrors.join(" "),
      });
    }

    const requiredWarningIds = latestRev.validation.warnings.map((w) => w.id);
    const unacknowledged = requiredWarningIds.filter(
      (id) => !input.acknowledgedWarnings.includes(id)
    );
    if (unacknowledged.length > 0) {
      throw new WorkspaceApiError({
        status: 422,
        code: "PLAN_INVALID",
        message: "Acknowledge all capacity/unassigned warnings before publishing.",
      });
    }

    // Atomically materialize issues (two passes: create issues, then wire parent/dependsOn)
    const now = this.tickNow();
    const tempToIssue = new Map<string, Issue>();
    const issueMapping: PlanPublication["issueMapping"] = [];
    const createdBatch: Issue[] = [];

    for (const item of latestRev.items) {
      project.seq += 1;
      const newIssue: Issue = {
        id: nextId("iss"),
        workspaceId: workspace.id,
        projectId: project.id,
        projectKey: project.key,
        key: `${project.key}-${project.seq}`,
        number: project.seq,
        title: item.title,
        description: sanitizeText(item.description),
        type: item.type,
        status: "TODO",
        priority: item.priority,
        storyPoints: item.storyPoints,
        assigneeId: item.assigneeId,
        reporterId: user.id, // Approving human is reporter (FR-046)
        parentId: null,
        dependsOn: [],
        acceptanceCriteria: item.acceptanceCriteria,
        labels: ["planned"],
        requiredSkills: item.requiredSkills,
        startDate: run.windowStart,
        dueDate: run.windowEnd,
        resolution: null,
        rank: 600 + createdBatch.length * 100,
        version: 1,
        provenance: {
          kind: "ORCHESTRATOR",
          runId: run.id,
          revisionId: latestRev.id,
          draftItemId: item.tempId,
          requirementRefs: item.requirementIds,
        },
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        closedAt: null,
        archivedAt: null,
      };
      tempToIssue.set(item.tempId, newIssue);
      createdBatch.push(newIssue);
      issueMapping.push({
        tempId: item.tempId,
        issueId: newIssue.id,
        issueKey: newIssue.key,
      });
    }

    for (const item of latestRev.items) {
      const target = tempToIssue.get(item.tempId)!;
      if (item.parentTempId) {
        target.parentId = tempToIssue.get(item.parentTempId)?.id ?? null;
      }
      target.dependsOn = item.dependsOnTempIds
        .map((d) => tempToIssue.get(d)?.id)
        .filter((x): x is string => Boolean(x));
    }

    this.db.issues.push(...createdBatch);
    project.contextVersion += 1;

    const publication: PlanPublication = {
      id: nextId("pub"),
      runId: run.id,
      revision: latestRev.revision,
      idempotencyKey,
      approvedById: user.id,
      approvedByName: user.name,
      acknowledgedWarnings: input.acknowledgedWarnings,
      issueMapping,
      publishedAt: now,
    };
    run.publication = publication;
    run.status = "PUBLISHED";
    run.updatedAt = now;

    for (const created of createdBatch) {
      this.recordActivity({
        workspaceId: workspace.id,
        projectId: project.id,
        projectKey: project.key,
        issueId: created.id,
        issueKey: created.key,
        issueTitle: created.title,
        action: "PLAN_PUBLISHED_ISSUE",
        actorId: user.id,
        actorName: user.name,
        reason: `Published from ${run.title} (rev ${latestRev.revision})`,
        diffs: [{ field: "provenance", before: null, after: run.id }],
      });
      this.notifyAssignee({
        workspaceKey,
        projectKey: project.key,
        issue: created,
        actorId: user.id,
      });
    }

    return clone(publication);
  }

  async cancelPlanRun(
    workspaceKey: string,
    projectKey: string,
    runId: string
  ): Promise<PlanRun> {
    const { project, role } = this.requireProjectAccess(workspaceKey, projectKey);
    if (!canPerform(role, "PLANNER_RUN_AND_PUBLISH")) {
      throw new WorkspaceApiError({ status: 403, code: "FORBIDDEN", message: "Forbidden." });
    }
    const run = this.db.planRuns.find(
      (r) => r.projectId === project.id && r.id === runId
    );
    if (!run) {
      throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "Planner run not found." });
    }
    if (run.status === "PUBLISHED") {
      throw new WorkspaceApiError({
        status: 422,
        code: "INVALID_TRANSITION",
        message: "Cannot cancel an already published plan.",
      });
    }
    run.status = "CANCELED";
    run.updatedAt = this.tickNow();
    return clone(run);
  }

  async resetDemoData(): Promise<void> {
    resetGlobalFixtureDb();
  }
}
