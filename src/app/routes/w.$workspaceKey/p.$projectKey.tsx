import React, { useEffect, useRef, useState } from "react";
import type { LoaderFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import {
  NavLink,
  Outlet,
  useCatch,
  useLoaderData,
  useLocation,
  useNavigation,
  useOutletContext,
  useParams,
  useRevalidator,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import cx from "classix";
import {
  FiArchive,
  FiBarChart2,
  FiColumns,
  FiCpu,
  FiFileText,
  FiList,
  FiPlus,
  FiSettings,
  FiUsers,
} from "react-icons/fi";
import {
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import { pageInfo } from "@app/lib/page-info";
import type {
  EffectiveRole,
  IssueSummary,
  Project,
  ProjectMemberDetail,
  ProjectVersion,
  SessionContext,
} from "@shared/contracts";
import { canPerform, toIssueSummary } from "@shared/domain";
import { ErrorBanner, RolePill } from "@app/ui/regista/primitives";
import { CreateIssueModal } from "@app/ui/regista/create-issue-modal";
import { RouteSkeleton } from "@app/ui/regista/page-skeletons";
import { useDelayedLoading } from "@app/ui/regista/skeleton";

export type ProjectLayoutLoaderData = {
  project: Project;
  role: EffectiveRole;
  members: ProjectMemberDetail[];
  projectIssues: IssueSummary[];
  pollForUpdates: boolean;
};

export { ignoreFilterChanges as shouldRevalidate } from "@app/lib/should-revalidate";

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api, session } = await requireAuthenticatedApi(request);

  const url = new URL(request.url);
  const basePath = `/w/${params.workspaceKey}/p/${params.projectKey}`;
  if (url.pathname === basePath || url.pathname === `${basePath}/`) {
    return redirect(`${basePath}/overview`);
  }

  try {
    const [project, members, issuePage] = await Promise.all([
      api.getProject(params.workspaceKey, params.projectKey),
      api.listMembers(params.workspaceKey, params.projectKey),
      api.listIssues(params.workspaceKey, params.projectKey, {
        includeEpics: true,
        pageSize: 100,
      }),
    ]);
    const role = session.effectiveRoleForProject[project.key] ?? "VIEWER";
    return json<ProjectLayoutLoaderData>({
      project,
      role,
      members,
      projectIssues: issuePage.items.map(toIssueSummary),
      pollForUpdates: process.env.VERCEL === "1",
    });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export function CatchBoundary() {
  const caught = useCatch();
  const message =
    caught.status === 403
      ? "Access denied: You are not a member of this project."
      : "Project not found in this workspace.";
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <ErrorBanner message={message} />
    </div>
  );
}

export default function ProjectLayoutRoute() {
  const { workspaceKey } = useParams();
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const { session, projects } = useOutletContext<{
    session: SessionContext;
    projects: Project[];
  }>();
  const { project, role, members, projectIssues, pollForUpdates } =
    useLoaderData<ProjectLayoutLoaderData>();
  const [createOpen, setCreateOpen] = useState(false);
  const revalidator = useRevalidator();
  const latestRevalidator = useRef(revalidator);
  latestRevalidator.current = revalidator;
  const loadedVersion = useRef(project.contextVersion);
  loadedVersion.current = project.contextVersion;

  // Scoped SSE subscription in Gate G2 live mode (BE-205)
  useEffect(() => {
    if (session.mode !== "http" || typeof window === "undefined" || !workspaceKey) {
      return;
    }
    const refresh = () => {
      if (latestRevalidator.current.state === "idle") latestRevalidator.current.revalidate();
    };

    // Vercel instances don't share live events, so visible tabs ask whether anything changed and reload only then.
    if (pollForUpdates) {
      let seenEvent: string | null | undefined;
      let stopped = false;
      const check = async () => {
        if (document.visibilityState !== "visible") return;
        const response = await fetch(`/api/v1/workspaces/${encodeURIComponent(workspaceKey)}/projects/${encodeURIComponent(project.key)}/version`).catch(() => null);
        if (!response || stopped) return;
        // Signed out, removed from the project, or it was deleted: reloading shows the right page.
        if ([401, 403, 404].includes(response.status)) return refresh();
        if (!response.ok) return;
        const { data } = await response.json() as { data: ProjectVersion };
        if (stopped) return;
        const changed = data.contextVersion !== loadedVersion.current || (seenEvent !== undefined && data.lastEventId !== seenEvent);
        seenEvent = data.lastEventId;
        if (changed) refresh();
      };
      void check();
      const timer = window.setInterval(() => void check(), 30_000);
      return () => {
        stopped = true;
        window.clearInterval(timer);
      };
    }

    const url = `/api/v1/workspaces/${encodeURIComponent(workspaceKey)}/events?project=${encodeURIComponent(project.key)}`;
    const es = new EventSource(url);
    es.addEventListener("ISSUE_CREATED", refresh);
    es.addEventListener("PLAN_PUBLISHED", refresh);
    es.addEventListener("PROJECT_DELETED", refresh);
    es.addEventListener("ISSUE_UPDATED", refresh);
    es.addEventListener("ISSUE_MOVED", refresh);
    es.addEventListener("ISSUE_ARCHIVED", refresh);
    es.addEventListener("ISSUE_RESTORED", refresh);
    es.addEventListener("COMMENT_ADDED", refresh);
    es.addEventListener("RESYNC_REQUIRED", refresh);
    es.addEventListener("ACCESS_REVOKED", () => {
      es.close();
      window.location.href = "/sign-in";
    });
    return () => es.close();
  }, [session.mode, workspaceKey, project.key, pollForUpdates]);

  const isArchived = !project.active || Boolean(project.archivedAt);
  const canCreate = !isArchived && canPerform(role, "ISSUE_CREATE");
  const base = `/w/${workspaceKey}/p/${project.key}`;

  const nextPath =
    navigation.state === "loading" ? navigation.location?.pathname ?? null : null;
  const nextInfo = nextPath ? pageInfo(nextPath) : null;
  const isIntraProjectLoading = Boolean(
    nextPath &&
      nextPath !== pathname &&
      nextInfo?.projectKey === project.key.toUpperCase()
  );
  const showTabSkeleton = useDelayedLoading(isIntraProjectLoading, 120);

  const tabs = [
    { to: `${base}/overview`, label: "Overview", icon: <FiBarChart2 size={15} /> },
    { to: `${base}/list`, label: "List", icon: <FiList size={15} /> },
    { to: `${base}/board`, label: "Board", icon: <FiColumns size={15} /> },
    { to: `${base}/requirements`, label: "Requirements", icon: <FiFileText size={15} /> },
    { to: `${base}/people`, label: "People", icon: <FiUsers size={15} /> },
    { to: `${base}/planner`, label: "Planner", icon: <FiCpu size={15} />, accent: true },
    { to: `${base}/settings`, label: "Settings", icon: <FiSettings size={15} /> },
  ];

  return (
    <div className="flex min-h-full flex-col">
      {/* Project Masthead */}
      <div className="border-b border-line bg-surface px-4 pt-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-page font-semibold text-ink">
                {project.name}
              </h1>
              <RolePill role={role} />
              {isArchived ? (
                <span className="inline-flex items-center gap-1 rounded bg-status-closed-bg px-2 py-0.5 text-meta font-semibold text-status-closed">
                  <FiArchive size={12} />
                  Archived (Read-only)
                </span>
              ) : null}
            </div>
            {project.objective ? (
              <p className="mt-1.5 max-w-3xl text-body text-muted">
                {project.objective}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {canCreate ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-brand px-3.5 py-2 text-table font-semibold text-brand-on hover:bg-brand-hover"
              >
                <FiPlus size={15} aria-hidden="true" />
                New issue
              </button>
            ) : null}
          </div>
        </div>

        {/* Project Navigation Tabs (rounded rectangular pills) */}
        <nav
          aria-label="Project views"
          className="mt-4 flex items-center gap-1 overflow-x-auto pb-3 scrollbar-hide"
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive, isPending }) =>
                cx(
                  "inline-flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-table font-medium transition-colors",
                  isActive
                    ? "bg-brand-tint font-semibold text-brand"
                    : isPending
                      ? "bg-brand-tint/60 font-medium text-brand"
                      : tab.accent
                        ? "text-ink hover:bg-brand-tint/50 hover:text-brand"
                        : "text-muted hover:bg-surface-subtle hover:text-ink"
                )
              }
            >
              {tab.icon}
              <span>{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {isArchived ? (
        <div className="border-b border-line bg-status-closed-bg px-4 py-2 text-meta text-status-closed sm:px-6 lg:px-8">
          This project is archived. All views remain readable, while mutations and planning runs are disabled.
        </div>
      ) : null}

      {/* The planner chat fills the page, so its composer stays at the bottom. */}
      <div className={cx("min-w-0 flex-1", /\/planner\/?$/.test(nextPath ?? pathname) && "flex flex-col")}>
        {showTabSkeleton && nextPath ? (
          <RouteSkeleton pathname={nextPath} includeMasthead={false} />
        ) : (
          <Outlet
            context={{
              session,
              projects,
              project,
              role,
              members,
              projectIssues,
              openCreateIssue: () => setCreateOpen(true),
            }}
          />
        )}
      </div>

      <CreateIssueModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        workspaceKey={workspaceKey!}
        projects={projects}
        defaultProjectKey={project.key}
        members={members}
        existingIssues={projectIssues}
      />
    </div>
  );
}
