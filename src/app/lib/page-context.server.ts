import {
  isWorkspaceApiError, ISSUE_STATUS_LABELS,
  type Issue, type IssueFilterParams, type PageContext, type WorkspaceApi,
} from "@shared/contracts";
import { parseIssueFilterParams } from "./filter-params";
import { pageInfo, type PageInfo } from "./page-info";
import { parsePeopleFilters } from "./people-filters";

const MAX_DATA = 45_000;
const clip = (text: string | null | undefined, limit: number) => !text ? undefined : text.length > limit ? `${text.slice(0, limit)}… [shortened]` : text;

type Names = Map<string, string>;

/** Only fields the pages show. Emails and internal IDs are left out. */
function describeIssue(issue: Issue, names: Names, base: string) {
  return {
    key: issue.key, title: issue.title, type: issue.type, status: ISSUE_STATUS_LABELS[issue.status], priority: issue.priority,
    points: issue.storyPoints, assignee: issue.assigneeId ? names.get(issue.assigneeId) ?? "someone outside this project" : null,
    due: issue.dueDate ?? undefined, blocked_by: issue.unresolvedBlockerKeys?.length ? issue.unresolvedBlockerKeys : undefined,
    link: `${base}/p/${issue.projectKey}/issues/${issue.key}`,
  };
}

function describeFilters(filters: IssueFilterParams, names: Names) {
  const active = {
    search: filters.q, status: filters.statuses, priority: filters.priorities, type: filters.types,
    assignee: filters.assigneeIds?.map((id) => id === "__UNASSIGNED__" ? "unassigned" : names.get(id) ?? "unknown"),
    blocked_only: filters.blocked, overdue_only: filters.overdue, includes_archived: filters.includeArchived,
  };
  return Object.values(active).some((value) => value !== undefined) ? active : "none";
}

async function projectData(api: WorkspaceApi, workspace: string, info: PageInfo & { projectKey: string }, search: URLSearchParams) {
  const { projectKey, section } = info;
  const base = `/w/${workspace}`;
  const [project, members] = await Promise.all([api.getProject(workspace, projectKey), api.listMembers(workspace, projectKey)]);
  const names: Names = new Map(members.map(({ userId, user }) => [userId, user.name]));
  const issue = (item: Issue) => describeIssue(item, names, base);
  const about = {
    key: project.key, name: project.name, goal: project.objective, target_date: project.targetDate,
    archived: !project.active || Boolean(project.archivedAt), link: `${base}/p/${project.key}/overview`,
  };

  if (section === "issue" && info.issueKey) {
    const detail = await api.getIssue(workspace, projectKey, info.issueKey);
    const open = detail.issue;
    return {
      project: about,
      open_issue: {
        ...issue(open), description: clip(open.description, 8000), acceptance_criteria: open.acceptanceCriteria,
        skills: open.requiredSkills, labels: open.labels, start: open.startDate, resolution: open.resolution,
        parent: detail.parent ? issue(detail.parent) : null, children: detail.children.map(issue),
        waits_for: detail.blockers.map(issue), others_wait_for_it: detail.dependents.map(issue),
        comments: detail.comments.slice(-20).map(({ authorId, body, createdAt }) => ({ by: names.get(authorId) ?? "someone", at: createdAt, text: clip(body, 1500) })),
        recent_changes: detail.activity.slice(0, 10).map(({ action, actorName, createdAt, diffs }) => ({
          action, by: actorName, at: createdAt, fields: diffs.map(({ field }) => field),
        })),
      },
    };
  }

  const filters = parseIssueFilterParams(search, { includeEpics: section !== "board" });
  const usesFilters = section === "list" || section === "board";
  const [overview, issues, documents] = await Promise.all([
    api.getOverview(workspace, projectKey),
    api.listIssues(workspace, projectKey, usesFilters ? { ...filters, page: 1, pageSize: 100 } : { pageSize: 100, includeEpics: true }),
    section === "requirements" ? api.listDocuments(workspace, projectKey) : [],
  ]);
  return {
    project: about,
    totals: {
      issues: overview.totalInScope, ...overview.counters,
      by_status: Object.fromEntries(overview.statusDistribution.map(({ status, count }) => [ISSUE_STATUS_LABELS[status], count])),
      unassigned: overview.planningAttention.unassignedLeafCount, blocked: overview.planningAttention.blockedLeafCount,
      unestimated: overview.planningAttention.unestimatedLeafCount,
    },
    // Capacity is present only when this person may see it.
    people: members.filter(({ active }) => active).map(({ user, role, skillTags, capacityWindow, committedPoints, remainingPoints }) => ({
      name: user.name, role, skills: skillTags, capacity_points: capacityWindow?.usablePoints, assigned_points: committedPoints, free_points: remainingPoints,
    })),
    ...(section === "overview" ? {
      recent_activity: overview.recentActivity.slice(0, 15).map(({ action, actorName, issueKey, issueTitle, createdAt }) => ({ action, by: actorName, issue: issueKey, title: issueTitle, at: createdAt })),
    } : {}),
    ...(section === "requirements" ? {
      documents: documents.map(({ title, currentRevision }) => ({ title, revision: currentRevision.revision, text: clip(currentRevision.markdown, Math.floor(20_000 / documents.length)) })),
    } : {}),
    ...(usesFilters ? { active_filters: describeFilters(filters, names) } : {}),
    matching_issues: issues.total,
    issues: issues.items.map(issue),
  };
}

async function workspaceData(api: WorkspaceApi, workspace: string, info: PageInfo, search: URLSearchParams) {
  const base = `/w/${workspace}`;
  if (info.section === "preferences") return { note: "The user's own settings form. Its contents are not shared." };
  if (info.section === "directory") {
    const { people, total, page, pageCount } = await api.listPeople(workspace, parsePeopleFilters(search));
    return {
      matching_people: total, page, pages: pageCount,
      people: people.map(({ name, jobTitle, skills, projects }) => ({ name, title: jobTitle ?? undefined, skills, projects: projects.map((project) => project.name) })),
    };
  }
  if (info.section === "person" && info.personId) {
    const [person, work] = await Promise.all([api.getPerson(workspace, info.personId), api.listPersonWork(workspace, info.personId)]);
    return {
      name: person.name, is_the_user: person.isSelf, title: person.jobTitle, bio: person.bio, working_with_them: person.workingWithMe, timezone: person.timezone,
      skills: person.skills, projects: person.projects.map(({ name, role }) => ({ name, role })),
      open_work: work.slice(0, 50).map(({ key, projectKey, title, status, dueDate }) => ({
        key, title, status: ISSUE_STATUS_LABELS[status], due: dueDate ?? undefined, link: `${base}/p/${projectKey}/issues/${key}`,
      })),
    };
  }
  if (info.section === "my-work") {
    const work = await api.getMyWork(workspace);
    const list = (items: Issue[]) => items.slice(0, 50).map((item) => {
      const { assignee: _you, ...rest } = describeIssue(item, new Map(), base);
      return { ...rest, project: item.projectKey };
    });
    return { note: "Open issues assigned to the user.", totals: work.counts, ready_to_start: list(work.readyToStart), in_progress: list(work.inProgress), blocked: list(work.blocked) };
  }
  const projects = await api.listProjects(workspace, { includeArchived: info.section === "projects" });
  return {
    projects: projects.slice(0, 100).map((project) => ({
      key: project.key, name: project.name, goal: clip(project.objective, 300), target_date: project.targetDate, members: project.memberCount,
      open_issues: project.openIssueCount, archived: !project.active || Boolean(project.archivedAt), link: `${base}/p/${project.key}/overview`,
    })),
  };
}

/** Keep valid JSON within the limit by shortening the longest list first. */
function fit(data: Record<string, unknown>): string {
  let text = JSON.stringify(data);
  const issues = data.issues;
  if (text.length > MAX_DATA && Array.isArray(issues)) {
    const spare = MAX_DATA - JSON.stringify({ ...data, issues: [] }).length - 100;
    const kept = [...issues];
    while (kept.length && JSON.stringify(kept).length > spare) kept.length = Math.floor(kept.length * 0.8);
    text = JSON.stringify({ ...data, issues: kept, issues_partial: true });
  }
  return text.slice(0, 60_000);
}

/** What the user sees on a page, loaded through the same API and permissions as the page itself. */
export async function loadPageContext(api: WorkspaceApi, workspace: string, path: string): Promise<PageContext> {
  const url = new URL(path, "http://regista.local");
  const info = pageInfo(url.pathname);
  let data: Record<string, unknown>;
  try {
    data = info.projectKey ? await projectData(api, workspace, { ...info, projectKey: info.projectKey }, url.searchParams) : await workspaceData(api, workspace, info, url.searchParams);
  } catch (error) {
    if (!isWorkspaceApiError(error) || error.status === 401) throw error;
    data = { note: "This page could not be loaded, or the user has no access to it." };
  }
  return { label: info.label, path: url.pathname, data: fit(data) };
}
