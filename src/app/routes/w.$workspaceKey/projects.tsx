import React, { useState } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Link, useLoaderData, useParams } from "@remix-run/react";
import invariant from "tiny-invariant";
import { FiArchive, FiFolder, FiPlus, FiSearch, FiUsers } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import type { Project, SessionContext } from "@shared/contracts";
import { EmptyState } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista — Projects" }];

type LoaderData = {
  session: SessionContext;
  projects: Project[];
};

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api, session } = await requireAuthenticatedApi(request);
  try {
    const projects = await api.listProjects(params.workspaceKey, {
      includeArchived: true,
    });
    return json<LoaderData>({ session, projects });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  try {
    const created = await api.createProject(params.workspaceKey, {
      name: (formData.get("name") as string) || "",
      key: (formData.get("key") as string) || "",
      objective: (formData.get("objective") as string) || "",
      description: (formData.get("description") as string) || "",
      timezone: (formData.get("timezone") as string) || "UTC",
      targetDate: ((formData.get("targetDate") as string) || "").trim() || null,
    });
    if (formData.get("_intent") === "create-draft") {
      return json({ projectKey: created.key }, { status: 201 });
    }
    return redirect(`/w/${params.workspaceKey}/p/${created.key}/overview`);
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function ProjectsRoute() {
  const { workspaceKey } = useParams();
  const { session, projects } = useLoaderData<LoaderData>();

  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const canCreate =
    session.workspaceRole === "ADMIN" ||
    Object.values(session.projectRoles).includes("LEAD");

  const filtered = projects.filter((p) => {
    if (!showArchived && (!p.active || p.archivedAt)) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.key.toLowerCase().includes(q) ||
        p.objective.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-page font-semibold text-ink">Projects</h1>
          <p className="mt-1 text-body text-muted">
            Authorized initiatives in {session.workspace.name}. Switch any project to view Overview, Work List, Board, Requirements, or Planner.
          </p>
        </div>
        {canCreate ? (
          <Link
            to={`/w/${workspaceKey}/new-project`}
            className="inline-flex items-center gap-2 rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
          >
            <FiPlus size={16} aria-hidden="true" />
            New project
          </Link>
        ) : null}
      </div>

      {/* Filter bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <FiSearch
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects by name, key, or objective..."
            className="w-full rounded border border-line-strong bg-surface py-2 pl-9 pr-3 text-body text-ink placeholder:text-muted"
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-table text-muted">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 rounded border-line-strong accent-brand"
          />
          Show archived projects
        </label>
      </div>

      {/* Project cards */}
      {filtered.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No matching projects"
            description={
              query
                ? "Clear your filter to view accessible projects."
                : "Create your first project to organize work items and requirements."
            }
            action={
              query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-medium text-ink hover:bg-surface-subtle"
                >
                  Clear filter
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => {
            const isArchived = !project.active || Boolean(project.archivedAt);
            const role = session.effectiveRoleForProject[project.key];
            return (
              <Link
                key={project.id}
                to={`/w/${workspaceKey}/p/${project.key}/overview`}
                className="group flex flex-col justify-between rounded-lg border border-line bg-surface p-5 transition-colors hover:border-brand"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-brand-tint px-2 py-0.5 font-mono text-meta font-semibold text-brand">
                        {project.key}
                      </span>
                      {isArchived ? (
                        <span className="inline-flex items-center gap-1 rounded bg-status-closed-bg px-2 py-0.5 text-meta font-medium text-status-closed">
                          <FiArchive size={11} />
                          Archived
                        </span>
                      ) : null}
                    </div>
                    {role ? (
                      <span className="font-mono text-meta text-muted">{role}</span>
                    ) : null}
                  </div>

                  <h2 className="mt-3 text-section font-semibold text-ink group-hover:text-brand">
                    {project.name}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-body text-muted">
                    {project.objective || project.description || "No objective set yet."}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-meta text-muted tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <FiUsers size={13} aria-hidden="true" />
                    {project.memberCount ?? 0} members
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FiFolder size={13} aria-hidden="true" />
                    {project.openIssueCount ?? 0} open items
                  </span>
                  {project.targetDate ? (
                    <span className="font-mono">Due {project.targetDate}</span>
                  ) : (
                    <span>No target date</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
