import { WorkspaceApiError } from "../contracts/errors";
import {
  PEOPLE_PAGE_SIZE, PhotoSchema, UpdateProfileSchema,
  type DirectoryPerson, type MemberIssue, type MemberPreview, type MemberProfile, type OwnProfile, type PeopleDirectory,
  type PeopleFilters, type PersonSummary, type ProfileFields,
} from "../contracts/people";
import type { Issue, Project, ProjectMember, User, WorkspaceMember } from "../contracts/dto";
import type { ProjectRole, WorkspaceRole } from "../contracts/enums";
import { compareWork } from "./my-work";
import { isOpenStatus } from "./workload";

export type PersonRecord = User & Partial<ProfileFields>;

type Viewer = { id: string; role: WorkspaceRole };

/** What one viewer may know about people. `projects` must hold only active projects they can open. */
export type PeopleScope = {
  viewer: Viewer;
  projects: Array<Pick<Project, "id" | "key" | "name">>;
  memberships: ProjectMember[];
  members: WorkspaceMember[];
};

export type VisiblePerson = {
  user: PersonRecord;
  workspaceRole: WorkspaceRole;
  projects: Array<{ key: string; name: string; role: ProjectRole }>;
  skills: string[];
};

/** Admins see every active member. Everyone else sees themselves and people in a project they can open. */
export function visibleUserIds({ viewer, projects, memberships, members }: PeopleScope): string[] {
  const open = new Set(projects.map(({ id }) => id));
  const shared = new Set(memberships.filter(({ projectId, active }) => active && open.has(projectId)).map(({ userId }) => userId));
  return members
    .filter(({ active, userId }) => active && (viewer.role === "ADMIN" || userId === viewer.id || shared.has(userId)))
    .map(({ userId }) => userId);
}

export function visiblePeople(scope: PeopleScope, users: PersonRecord[]): VisiblePerson[] {
  const ids = new Set(visibleUserIds(scope));
  const roles = new Map(scope.members.map(({ userId, role }) => [userId, role]));
  const projects = new Map(scope.projects.map((project) => [project.id, project]));
  return users
    .filter(({ id, active }) => active && ids.has(id))
    .map((user) => {
      // Memberships of projects the viewer can't open are dropped here, so nothing later can count them.
      const own = scope.memberships.filter(({ userId, active, projectId }) => active && userId === user.id && projects.has(projectId));
      return {
        user,
        workspaceRole: roles.get(user.id) ?? "MEMBER",
        projects: own.flatMap(({ projectId, role }) => {
          const project = projects.get(projectId);
          return project ? [{ key: project.key, name: project.name, role }] : [];
        }).sort((a, b) => a.name.localeCompare(b.name)),
        skills: [...new Set(own.flatMap(({ skillTags }) => skillTags.map((skill) => skill.trim().toLowerCase())))].filter(Boolean).sort(),
      };
    })
    .sort((a, b) => a.user.name.localeCompare(b.user.name) || a.user.id.localeCompare(b.user.id));
}

/** Unknown people and people the viewer can't see get the same answer. */
export function findPerson(people: VisiblePerson[], userId: string): VisiblePerson {
  const person = people.find(({ user }) => user.id === userId);
  if (!person) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "This person isn't available." });
  return person;
}

const summary = ({ user }: VisiblePerson): PersonSummary => ({
  id: user.id, name: user.name, initials: user.initials, avatarColor: user.avatarColor,
  ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  jobTitle: user.jobTitle ?? null,
});

const projectRef = ({ key, name }: { key: string; name: string }) => ({ key, name });

export function buildDirectory(scope: PeopleScope, people: VisiblePerson[], { q, project, skill, page = 1 }: PeopleFilters): PeopleDirectory {
  const search = q?.trim().toLowerCase();
  const wanted = skill?.trim().toLowerCase();
  const matches = people.filter((person) =>
    (!project || person.projects.some(({ key }) => key === project.toUpperCase())) &&
    (!wanted || person.skills.includes(wanted)) &&
    (!search || [person.user.name, person.user.jobTitle ?? "", ...person.skills].some((text) => text.toLowerCase().includes(search))));
  const pageCount = Math.max(1, Math.ceil(matches.length / PEOPLE_PAGE_SIZE));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  return {
    people: matches.slice((current - 1) * PEOPLE_PAGE_SIZE, current * PEOPLE_PAGE_SIZE).map((person): DirectoryPerson => ({
      ...summary(person), skills: person.skills, projects: person.projects.map(projectRef),
    })),
    total: matches.length, visibleTotal: people.length, page: current, pageCount,
    projects: scope.projects.map(projectRef).sort((a, b) => a.name.localeCompare(b.name)),
    skills: [...new Set(people.flatMap(({ skills }) => skills))].sort(),
  };
}

export const buildPreview = (person: VisiblePerson): MemberPreview => ({
  ...summary(person), workspaceRole: person.workspaceRole, timezone: person.user.timezone ?? null, skills: person.skills.slice(0, 3),
});

const memberIssue = ({ id, key, projectKey, type, title, status, priority, dueDate, updatedAt }: Issue): MemberIssue =>
  ({ id, key, projectKey, type, title, status, priority, dueDate, updatedAt });

/** `issues` are this person's assignments in projects the viewer can open. */
export function currentAssignments(issues: Issue[]): MemberIssue[] {
  return issues.filter(({ status, type }) => isOpenStatus(status) && type !== "EPIC").sort(compareWork).map(memberIssue);
}

export const buildProfile = (person: VisiblePerson, issues: Issue[], viewerId: string): MemberProfile => ({
  ...summary(person),
  isSelf: person.user.id === viewerId,
  email: person.user.email,
  workspaceRole: person.workspaceRole,
  bio: person.user.bio ?? null,
  workingWithMe: person.user.workingWithMe ?? null,
  timezone: person.user.timezone ?? null,
  skills: person.skills,
  projects: person.projects,
  recentWork: [...issues].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5).map(memberIssue),
});

export const ownProfile = (user: PersonRecord): OwnProfile => ({
  name: user.name, email: user.email, jobTitle: user.jobTitle ?? null, bio: user.bio ?? null,
  workingWithMe: user.workingWithMe ?? null, timezone: user.timezone ?? null, version: user.profileVersion ?? 0,
});

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : ""].map((word) => [...word][0] ?? "").join("");
  return letters.toUpperCase().slice(0, 3) || "U";
}

export function parseProfileUpdate(input: unknown) {
  const parsed = UpdateProfileSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fieldErrors: Record<string, string> = {};
  for (const { path, message } of parsed.error.issues) if (path.length) fieldErrors[String(path[0])] ??= message;
  throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Check the highlighted fields and try again.", fieldErrors });
}

export function parsePhoto(input: unknown): string {
  const parsed = PhotoSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: parsed.error.issues[0].message });
}

export const photoMissing = () => new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "This photo isn't available." });

export const profileConflict = () => new WorkspaceApiError({
  status: 409, code: "VERSION_CONFLICT", message: "Your profile was changed somewhere else since you opened this page.",
});
