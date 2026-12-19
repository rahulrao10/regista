import React, { useState } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, Link, useActionData, useLoaderData, useNavigation, useParams } from "@remix-run/react";
import invariant from "tiny-invariant";
import { FiArchive, FiFolder, FiPlus, FiSearch, FiUsers, FiX } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import type { Project, SessionContext } from "@shared/contracts";
import { EmptyState, ErrorBanner } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista — Projects" }];

type LoaderData = {
  session: SessionContext;
  projects: Project[];
};

type ActionData = {
  error?: { message: string; fieldErrors?: Record<string, string> };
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
    return redirect(`/w/${params.workspaceKey}/p/${created.key}/overview`);
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function ProjectsRoute() {
  const { workspaceKey } = useParams();
  const { session, projects } = useLoaderData<LoaderData>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();

  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(Boolean(actionData?.error));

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
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
          >
            <FiPlus size={16} aria-hidden="true" />
            New project
          </button>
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

      {/* Create Project Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background-interaction p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-line bg-surface shadow-dialog">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 id="create-project-title" className="text-section font-semibold text-ink">
                Create project
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded p-1.5 text-muted hover:bg-surface-subtle hover:text-ink"
              >
                <FiX size={18} />
              </button>
            </div>

            <Form method="post" className="space-y-4 px-6 py-5">
              {actionData?.error ? (
                <ErrorBanner message={actionData.error.message} />
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="cp-name" className="block text-meta font-semibold text-ink">
                    Project name <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cp-name"
                    name="name"
                    required
                    placeholder="Customer Portal Revamp"
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="cp-key" className="block text-meta font-semibold text-ink">
                    Key <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cp-key"
                    name="key"
                    required
                    maxLength={10}
                    placeholder="CPR"
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-mono text-body uppercase text-ink"
                  />
                  {actionData?.error?.fieldErrors?.key ? (
                    <p className="mt-1 text-meta text-danger">
                      {actionData.error.fieldErrors.key}
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <label htmlFor="cp-objective" className="block text-meta font-semibold text-ink">
                  Objective
                </label>
                <input
                  id="cp-objective"
                  name="objective"
                  placeholder="Short statement of delivery goal"
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
                />
              </div>

              <div>
                <label htmlFor="cp-desc" className="block text-meta font-semibold text-ink">
                  Description
                </label>
                <textarea
                  id="cp-desc"
                  name="description"
                  rows={3}
                  className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cp-tz" className="block text-meta font-semibold text-ink">
                    Timezone
                  </label>
                  <input
                    id="cp-tz"
                    name="timezone"
                    defaultValue="UTC"
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-mono text-table text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="cp-target" className="block text-meta font-semibold text-ink">
                    Target date
                  </label>
                  <input
                    id="cp-target"
                    name="targetDate"
                    type="date"
                    className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-mono text-table text-ink"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-medium text-ink hover:bg-surface-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={navigation.state !== "idle"}
                  className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50"
                >
                  {navigation.state !== "idle" ? "Creating..." : "Create project"}
                </button>
              </div>
            </Form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
