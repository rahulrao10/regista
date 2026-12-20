import React from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json } from "@remix-run/node";
import { Form, useActionData, useLoaderData, useOutletContext } from "@remix-run/react";
import invariant from "tiny-invariant";
import { FiAlertTriangle } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import { PROJECT_ROLES } from "@shared/contracts";
import type {
  EffectiveRole,
  Project,
  ProjectMemberDetail,
  ProjectRole,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { ErrorBanner, MemberAvatar, RolePill } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [
  { title: "Regista — People & Capacity" },
];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    const members = await api.listMembers(params.workspaceKey, params.projectKey);
    return json<ProjectMemberDetail[]>(members);
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const intent = formData.get("_intent") as string;
  const userId = formData.get("userId") as string;

  try {
    if (intent === "updateMember") {
      const skills = ((formData.get("skillTags") as string) || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await api.updateProjectMember(params.workspaceKey, params.projectKey, userId, {
        role: (formData.get("role") as ProjectRole) || undefined,
        skillTags: skills,
        availabilityNotes: (formData.get("availabilityNotes") as string) ?? undefined,
      });
      return json({ ok: true, notice: "Updated roster entry." });
    }
    if (intent === "updateCapacity") {
      const rawCap = ((formData.get("usablePoints") as string) || "").trim();
      await api.upsertCapacity(params.workspaceKey, userId, {
        windowStart: (formData.get("windowStart") as string) || "2027-01-04",
        windowEnd: (formData.get("windowEnd") as string) || "2027-01-15",
        usablePoints: rawCap === "" ? null : Number(rawCap),
        availabilityPercent: Number(formData.get("availabilityPercent") || 100),
        timeOffSummary: (formData.get("timeOffSummary") as string) || "",
      });
      return json({ ok: true, notice: "Updated planning-window capacity." });
    }
    return json({ ok: false }, { status: 400 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export default function PeopleRoute() {
  const members = useLoaderData<ProjectMemberDetail[]>();
  const { project, role } = useOutletContext<{
    project: Project;
    role: EffectiveRole;
  }>();
  const actionData = useActionData<{
    ok?: boolean;
    notice?: string;
    error?: { message: string };
  }>();

  const isArchived = !project.active || Boolean(project.archivedAt);
  const canManage = !isArchived && canPerform(role, "PROJECT_MANAGE_MEMBERS");
  const canSeeCapacity = canPerform(role, "CAPACITY_VIEW_DETAILED");

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-section font-semibold text-ink">
          Project roster & planning capacity
        </h1>
        <p className="mt-1 text-body text-muted">
          Explicit role eligibility, skill tags, and team-relative story-point capacity per planning window (never converted to hours or worker ratings).
        </p>
      </div>

      {actionData?.error ? <ErrorBanner message={actionData.error.message} /> : null}
      {actionData?.notice ? (
        <div className="rounded-lg border border-success bg-success-bg px-4 py-2.5 text-body text-success">
          {actionData.notice}
        </div>
      ) : null}

      <div className="space-y-4">
        {members.map((m) => {
          const isUnknownCap =
            canSeeCapacity &&
            m.role !== "VIEWER" &&
            (m.capacityWindow?.usablePoints === null ||
              m.capacityWindow?.usablePoints === undefined);
          const isOverloaded =
            canSeeCapacity &&
            m.remainingPoints !== null &&
            m.remainingPoints !== undefined &&
            m.remainingPoints < 0;

          return (
            <div
              key={m.id}
              className="rounded-lg border border-line bg-surface p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <MemberAvatar
                    initials={m.user.initials}
                    name={m.user.name}
                    color={m.user.avatarColor}
                    size="md"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-section font-semibold text-ink">
                        {m.user.name}
                      </span>
                      <RolePill role={m.role} />
                    </div>
                    <div className="text-meta text-muted">{m.user.email}</div>
                  </div>
                </div>

                {canSeeCapacity && m.role !== "VIEWER" ? (
                  <div className="flex flex-wrap items-center gap-3 font-sans text-meta tabular-nums">
                    <div className="rounded border border-line bg-surface-subtle px-3 py-1.5">
                      <span className="text-muted">Committed: </span>
                      <span className="font-semibold text-ink">
                        {m.committedPoints ?? 0} pts
                      </span>
                      {(m.unestimatedCount ?? 0) > 0 ? (
                        <span className="ml-1 text-caution">
                          (+{m.unestimatedCount} unest.)
                        </span>
                      ) : null}
                    </div>
                    {isUnknownCap ? (
                      <span className="inline-flex items-center gap-1 rounded bg-caution-bg px-3 py-1.5 font-semibold text-caution">
                        <FiAlertTriangle size={13} />
                        Capacity unknown (blocks auto-allocation)
                      </span>
                    ) : (
                      <div
                        className={`rounded px-3 py-1.5 font-semibold ${
                          isOverloaded
                            ? "bg-danger-bg text-danger"
                            : "bg-success-bg text-success"
                        }`}
                      >
                        Remaining: {m.remainingPoints ?? "—"} /{" "}
                        {m.capacityWindow?.usablePoints} pts
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Skills & Role form */}
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-line pt-4 lg:grid-cols-2">
                <Form method="post" className="space-y-3">
                  <input type="hidden" name="_intent" value="updateMember" />
                  <input type="hidden" name="userId" value={m.userId} />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-meta font-semibold text-muted">
                        Project role
                      </label>
                      <select
                        name="role"
                        defaultValue={m.role}
                        disabled={!canManage}
                        className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                      >
                        {PROJECT_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-meta font-semibold text-muted">
                        Declared skill tags (comma separated)
                      </label>
                      <input
                        name="skillTags"
                        defaultValue={m.skillTags.join(", ")}
                        disabled={!canManage}
                        className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-table text-ink disabled:bg-surface-subtle"
                      />
                    </div>
                  </div>
                  <div className="flex items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-meta font-semibold text-muted">
                        Availability notes
                      </label>
                      <input
                        name="availabilityNotes"
                        defaultValue={m.availabilityNotes}
                        disabled={!canManage}
                        className="mt-1 w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-table text-ink disabled:bg-surface-subtle"
                      />
                    </div>
                    {canManage ? (
                      <button
                        type="submit"
                        className="rounded border border-line-strong bg-surface-subtle px-3 py-1.5 text-meta font-semibold text-ink hover:bg-surface-hover"
                      >
                        Save roster
                      </button>
                    ) : null}
                  </div>
                </Form>

                {/* Lead/Admin Planning Window Capacity Form */}
                {canSeeCapacity && m.role !== "VIEWER" ? (
                  <Form
                    method="post"
                    className="space-y-3 rounded-lg border border-line bg-surface-subtle p-3.5"
                  >
                    <input type="hidden" name="_intent" value="updateCapacity" />
                    <input type="hidden" name="userId" value={m.userId} />
                    <div className="text-meta font-semibold text-ink">
                      Planning-window capacity (Lead/Admin only)
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-muted">
                          Window start
                        </label>
                        <input
                          name="windowStart"
                          type="date"
                          defaultValue={m.capacityWindow?.windowStart ?? "2027-01-04"}
                          disabled={!canManage}
                          className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1 font-sans text-meta text-ink tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-muted">
                          Window end
                        </label>
                        <input
                          name="windowEnd"
                          type="date"
                          defaultValue={m.capacityWindow?.windowEnd ?? "2027-01-15"}
                          disabled={!canManage}
                          className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1 font-sans text-meta text-ink tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-muted">
                          Usable points (blank = Unknown)
                        </label>
                        <input
                          name="usablePoints"
                          type="number"
                          min={0}
                          max={200}
                          defaultValue={m.capacityWindow?.usablePoints ?? ""}
                          placeholder="Unknown"
                          disabled={!canManage}
                          className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1 font-sans text-meta text-ink tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-medium text-muted">
                          Time-off / constraints
                        </label>
                        <input
                          name="timeOffSummary"
                          defaultValue={m.capacityWindow?.timeOffSummary ?? ""}
                          disabled={!canManage}
                          className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1 text-meta text-ink"
                        />
                      </div>
                      {canManage ? (
                        <button
                          type="submit"
                          className="rounded bg-brand px-3 py-1.5 text-meta font-semibold text-brand-on hover:bg-brand-hover"
                        >
                          Save capacity
                        </button>
                      ) : null}
                    </div>
                  </Form>
                ) : (
                  <div className="flex items-center rounded-lg border border-dashed border-line bg-surface-subtle p-4 text-meta text-muted">
                    {m.role === "VIEWER"
                      ? "Viewers do not carry execution capacity."
                      : "Detailed individual capacity is visible to Project Leads and Admins only."}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
