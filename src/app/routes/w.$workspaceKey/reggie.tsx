import { json, type LoaderFunction } from "@remix-run/node";
import { getApiForRequest } from "@app/lib/regista-session.server";
import {
  isWorkspaceApiError,
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUS_LABELS,
  type Issue,
} from "@shared/contracts";

export type ReggieAnswer = {
  message: string;
  links?: Array<{ label: string; href: string }>;
};

function reply(answer: ReggieAnswer, status = 200) {
  return json(answer, { status, headers: { "Cache-Control": "private, no-store" } });
}

export const loader: LoaderFunction = async ({ request, params }) => {
  const workspace = params.workspaceKey;
  if (!workspace) return reply({ message: "Choose a workspace first." }, 400);
  const query = new URL(request.url).searchParams;
  const command = query.get("command");
  const project = query.get("project");
  const issueKey = query.get("issue");

  try {
    const { api } = await getApiForRequest(request);
    if (!(await api.getSession())) return reply({ message: "Sign in to use Reggie." }, 401);

    const workspacePath = `/w/${encodeURIComponent(workspace)}`;
    if (command === "my-work") {
      const { counts } = await api.getMyWork(workspace);
      return reply({
        message: `${counts.totalOpen} open issues: ${counts.readyToStart} ready to start, ${counts.inProgress} in progress or review, and ${counts.blocked} blocked.`,
        links: [{ label: "Open My Work", href: `${workspacePath}/my-work` }],
      });
    }

    if (!project) return reply({ message: "Open a project to use this command." }, 400);
    const projectPath = `${workspacePath}/p/${encodeURIComponent(project)}`;
    const issueLink = (issue: Issue) => ({
      label: `${issue.key} · ${issue.title}`,
      href: `${projectPath}/issues/${encodeURIComponent(issue.key)}`,
    });

    switch (command) {
      case "project": {
        const summary = await api.getOverview(workspace, project);
        const statuses = summary.statusDistribution
          .map(({ status, count }) => `${ISSUE_STATUS_LABELS[status]}: ${count}`)
          .join(" · ");
        return reply({
          message: `${summary.totalInScope} issues in scope.${statuses ? ` ${statuses}.` : ""} Blocked leaf issues: ${summary.planningAttention.blockedLeafCount}.`,
          links: [{ label: "Open Overview", href: `${projectPath}/overview` }],
        });
      }
      case "blocked":
      case "unassigned": {
        const blocked = command === "blocked";
        const { items, total } = await api.listIssues(workspace, project, {
          includeEpics: false,
          statuses: ["TODO", "IN_PROGRESS", "IN_REVIEW"],
          pageSize: 10,
          ...(blocked ? { blocked: true } : { assigneeIds: ["__UNASSIGNED__"] }),
        });
        return reply({
          message: total
            ? `${total} open ${command} ${total === 1 ? "issue" : "issues"}.${total > 5 ? " Showing the first five." : ""}`
            : `No open ${command} issues in this project.`,
          links: items.slice(0, 5).map(issueLink),
        });
      }
      case "issue":
      case "open": {
        if (!issueKey || !/^[A-Z][A-Z0-9]*-\d+$/i.test(issueKey)) {
          return reply({ message: "Give me an issue key, such as REG-4." }, 400);
        }
        const { issue, assignee } = await api.getIssue(workspace, project, issueKey);
        const message = command === "open"
          ? "Here’s the issue."
          : `${issue.title} · ${ISSUE_STATUS_LABELS[issue.status]} · ${ISSUE_PRIORITY_LABELS[issue.priority]} priority · ${issue.storyPoints === null ? "Unestimated" : `${issue.storyPoints} pts`} · ${assignee?.name ?? "Unassigned"}.${issue.unresolvedBlockerKeys?.length ? ` Waiting on ${issue.unresolvedBlockerKeys.join(", ")}.` : ""}`;
        return reply({ message, links: [issueLink(issue)] });
      }
      default:
        return reply({ message: "Choose one of Reggie’s suggested commands." }, 400);
    }
  } catch (error) {
    if (isWorkspaceApiError(error)) {
      if (error.status === 401) return reply({ message: "Sign in to use Reggie." }, 401);
      if (error.status === 403 || error.status === 404) {
        return reply({ message: "That project or issue isn’t available to you." }, error.status);
      }
    }
    return reply({ message: "Reggie couldn’t load that data. Try again." }, 500);
  }
};
