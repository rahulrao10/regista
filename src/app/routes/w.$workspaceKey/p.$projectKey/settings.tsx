import React from "react";
import type { ActionFunction, V2_MetaFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, useActionData, useOutletContext } from "@remix-run/react";
import invariant from "tiny-invariant";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
} from "@app/lib/regista-session.server";
import type { EffectiveRole, Project } from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { DeleteProject } from "@app/ui/regista/delete-project";
import { ErrorBanner } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [
  { title: "Regista · Project Settings" },
];

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const intent = formData.get("_intent") as string;

  try {
    if (intent === "update") {
      await api.updateProject(params.workspaceKey, params.projectKey, {
        name: (formData.get("name") as string) || undefined,
        objective: (formData.get("objective") as string) ?? undefined,
        description: (formData.get("description") as string) ?? undefined,
        timezone: (formData.get("timezone") as string) || undefined,
        targetDate: ((formData.get("targetDate") as string) || "").trim() || null,
      });
      return json({ ok: true, notice: "Project settings updated." });
    }
    if (intent === "archive") {
      await api.updateProject(params.workspaceKey, params.projectKey, {
        archive: true,
      });
      return json({ ok: true, notice: "Project archived (now read-only)." });
    }
    if (intent === "delete") {
      const typed = String(formData.get("confirmKey") ?? "").trim().toUpperCase();
      if (typed !== params.projectKey.toUpperCase()) {
        return json({ error: { message: "Type the project key to confirm." } }, { status: 400 });
      }
      await api.deleteProject(params.workspaceKey, params.projectKey);
      return redirect(`/w/${encodeURIComponent(params.workspaceKey)}/projects`);
    }
    if (intent === "restore") {
      await api.updateProject(params.workspaceKey, params.projectKey, {
        archive: false,
      });
      return json({ ok: true, notice: "Project restored to active status." });
    }
    return json({ ok: false }, { status: 400 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function ProjectSettingsRoute() {
  const { project, role } = useOutletContext<{
    project: Project;
    role: EffectiveRole;
  }>();
  const actionData = useActionData<{
    ok?: boolean;
    notice?: string;
    error?: { message: string };
  }>();

  const canManage = canPerform(role, "PROJECT_MANAGE_MEMBERS");
  const isArchived = !project.active || Boolean(project.archivedAt);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-section font-semibold text-ink">Project settings</h1>
        <p className="mt-1 text-body text-muted">
          Project key is immutable after creation so issue keys remain permanently stable.
        </p>
      </div>

      {actionData?.error ? <ErrorBanner message={actionData.error.message} /> : null}
      {actionData?.notice ? (
        <div className="rounded-lg border border-success bg-success-bg px-4 py-2.5 text-body text-success">
          {actionData.notice}
        </div>
      ) : null}

      <section className="rounded-lg border border-line bg-surface p-5">
        <Form method="post" className="space-y-4">
          <input type="hidden" name="_intent" value="update" />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="ps-name" className="block text-meta font-semibold text-ink">
                Project name
              </label>
              <input
                id="ps-name"
                name="name"
                defaultValue={project.name}
                disabled={!canManage || isArchived}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink disabled:bg-surface-subtle"
              />
            </div>
            <div>
              <div className="text-meta font-semibold text-muted">
                Immutable key
              </div>
              <div className="mt-1 rounded border border-line bg-surface-subtle px-3 py-2 font-sans text-body font-semibold text-muted tabular-nums">
                {project.key}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="ps-obj" className="block text-meta font-semibold text-ink">
              Objective
            </label>
            <input
              id="ps-obj"
              name="objective"
              defaultValue={project.objective}
              disabled={!canManage || isArchived}
              className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink disabled:bg-surface-subtle"
            />
          </div>

          <div>
            <label htmlFor="ps-desc" className="block text-meta font-semibold text-ink">
              Description
            </label>
            <textarea
              id="ps-desc"
              name="description"
              rows={3}
              defaultValue={project.description}
              disabled={!canManage || isArchived}
              className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink disabled:bg-surface-subtle"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ps-tz" className="block text-meta font-semibold text-ink">
                Project timezone
              </label>
              <input
                id="ps-tz"
                name="timezone"
                defaultValue={project.timezone}
                disabled={!canManage || isArchived}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-sans text-table text-ink disabled:bg-surface-subtle"
              />
            </div>
            <div>
              <label htmlFor="ps-target" className="block text-meta font-semibold text-ink">
                Target date
              </label>
              <input
                id="ps-target"
                name="targetDate"
                type="date"
                defaultValue={project.targetDate ?? ""}
                disabled={!canManage || isArchived}
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 font-sans text-table text-ink tabular-nums disabled:bg-surface-subtle"
              />
            </div>
            <div>
              <div className="text-meta font-semibold text-muted">
                Story-point scale (beta default)
              </div>
              <div className="mt-1 rounded border border-line bg-surface-subtle px-3 py-2 font-sans text-table text-muted tabular-nums">
                {project.pointScale.join(", ")}
              </div>
            </div>
          </div>

          {canManage && !isArchived ? (
            <div className="flex justify-end border-t border-line pt-4">
              <button
                type="submit"
                className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
              >
                Save settings
              </button>
            </div>
          ) : null}
        </Form>
      </section>

      {/* Separate Destructive Archive / Restore Zone */}
      {canManage ? (
        <section className="rounded-lg border border-danger bg-surface p-5">
          <h2 className="text-section font-semibold text-danger">
            {isArchived ? "Restore archived project" : "Archive project"}
          </h2>
          <p className="mt-1 text-body text-muted">
            {isArchived
              ? "Restoring makes this project editable again and returns it to the active project switcher."
              : "Archiving preserves all issue history, keys, and requirements in read-only mode and hides the project from the default active switcher."}
          </p>
          <Form
            method="post"
            onSubmit={(e) => {
              const msg = isArchived
                ? `Restore project ${project.key} to active status?`
                : `Archive project ${project.key}? All views will become read-only.`;
              if (!window.confirm(msg)) e.preventDefault();
            }}
            className="mt-4"
          >
            <input
              type="hidden"
              name="_intent"
              value={isArchived ? "restore" : "archive"}
            />
            <button
              type="submit"
              className={
                isArchived
                  ? "rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
                  : "rounded border border-danger bg-danger-bg px-4 py-2 text-body font-semibold text-danger hover:opacity-90"
              }
            >
              {isArchived ? "Restore project" : "Archive project"}
            </button>
          </Form>
        </section>
      ) : null}

      {canPerform(role, "PROJECT_DELETE") ? (
        <DeleteProject project={project} error={actionData?.error?.message} />
      ) : null}
    </div>
  );
}
