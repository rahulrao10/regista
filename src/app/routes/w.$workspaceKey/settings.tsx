import React, { useEffect, useRef } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json } from "@remix-run/node";
import { Form, useActionData, useCatch, useLoaderData, useLocation } from "@remix-run/react";
import invariant from "tiny-invariant";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import type { WorkspaceSettingsDetail } from "@shared/contracts";
import { ErrorBanner, MemberAvatar, RolePill } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [
  { title: "Regista · Workspace Settings" },
];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    const settings = await api.getWorkspaceSettings(params.workspaceKey);
    return json<WorkspaceSettingsDetail>(settings);
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const intent = formData.get("_intent") as string;
  try {
    if (intent === "rename") {
      await api.updateWorkspace(params.workspaceKey, {
        name: (formData.get("name") as string) || "",
      });
      return json({ ok: true, notice: "Workspace renamed." });
    }
    if (intent === "invite") {
      await api.inviteWorkspaceMember(params.workspaceKey, {
        email: (formData.get("email") as string) || "",
        role: ((formData.get("role") as string) || "MEMBER") as "ADMIN" | "MEMBER",
      });
      return json({ ok: true, notice: "Invitation recorded." });
    }
    if (intent === "updateMember") {
      const userId = formData.get("userId") as string;
      const role = formData.get("role") as "ADMIN" | "MEMBER" | null;
      const activeRaw = formData.get("active") as string | null;
      await api.updateWorkspaceMember(params.workspaceKey, userId, {
        ...(role ? { role } : {}),
        ...(activeRaw !== null ? { active: activeRaw === "true" } : {}),
      });
      return json({ ok: true, notice: "Member updated." });
    }
    return json({ ok: false }, { status: 400 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export function CatchBoundary() {
  const caught = useCatch();
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <ErrorBanner
        message={
          caught.status === 403
            ? "Access restricted: Only Workspace Admins can view or modify workspace settings."
            : "Unable to load workspace settings."
        }
      />
    </div>
  );
}

export default function WorkspaceSettingsRoute() {
  const { workspace, members, invites, auditLog } =
    useLoaderData<WorkspaceSettingsDetail>();
  const { hash, key } = useLocation();
  const inviteEmail = useRef<HTMLInputElement>(null);
  // "Invite teammates" in the rail leads straight to the form.
  useEffect(() => {
    if (hash !== "#invite") return;
    document.getElementById("invite")?.scrollIntoView({ block: "start" });
    inviteEmail.current?.focus({ preventScroll: true });
  }, [hash, key]);
  const actionData = useActionData<{
    ok?: boolean;
    notice?: string;
    error?: { message: string };
  }>();

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-page font-semibold text-ink">Workspace settings</h1>
        <p className="mt-1 text-body text-muted">
          Manage workspace identity, membership, invites, and read-only audit history.
        </p>
      </div>

      {actionData?.error ? <ErrorBanner message={actionData.error.message} /> : null}
      {actionData?.notice ? (
        <div className="rounded border border-success bg-success-bg px-4 py-2.5 text-body text-success">
          {actionData.notice}
        </div>
      ) : null}

      {/* Identity */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="text-section font-semibold text-ink">Identity</h2>
        <Form method="post" className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="_intent" value="rename" />
          <div className="min-w-[240px] flex-1">
            <label htmlFor="ws-name" className="block text-meta font-semibold text-ink">
              Workspace name
            </label>
            <input
              id="ws-name"
              name="name"
              defaultValue={workspace.name}
              className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
            />
          </div>
          <div>
            <div className="text-meta font-semibold text-muted">Workspace key</div>
            <div className="mt-1 rounded border border-line bg-surface-subtle px-3 py-2 font-sans text-body text-muted tabular-nums">
              {workspace.key}
            </div>
          </div>
          <button
            type="submit"
            className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
          >
            Save name
          </button>
        </Form>
      </section>

      {/* Invite */}
      <section id="invite" className="rounded-lg border border-line bg-surface p-5">
        <h2 className="text-section font-semibold text-ink">Invite member</h2>
        <p className="mt-1 text-meta text-muted">
          Invite-only onboarding; duplicate active invites are deduplicated automatically.
        </p>
        <Form method="post" className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="_intent" value="invite" />
          <div className="min-w-[240px] flex-1">
            <label htmlFor="inv-email" className="block text-meta font-semibold text-ink">
              Email address
            </label>
            <input
              ref={inviteEmail}
              id="inv-email"
              name="email"
              type="email"
              required
              placeholder="teammate@studio.example"
              className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
            />
          </div>
          <div>
            <label htmlFor="inv-role" className="block text-meta font-semibold text-ink">
              Workspace role
            </label>
            <select
              id="inv-role"
              name="role"
              defaultValue="MEMBER"
              className="mt-1 rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
            >
              <option value="MEMBER">Member</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
          >
            Send invite
          </button>
        </Form>

        {invites.length > 0 ? (
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-meta font-semibold uppercase tracking-wide text-muted">
              Pending & recent invitations
            </h3>
            <div className="mt-2 divide-y divide-line">
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-table"
                >
                  <span className="font-medium text-ink">{inv.email}</span>
                  <div className="flex items-center gap-2">
                    <RolePill role={inv.role} />
                    <span className="text-meta text-muted">{inv.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* Members */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="text-section font-semibold text-ink">Workspace members</h2>
        <div className="mt-3 divide-y divide-line">
          {members.map((m) => (
            <div
              key={m.userId}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="flex items-center gap-3">
                <MemberAvatar
                  initials={m.user.initials}
                  name={m.user.name}
                  color={m.user.avatarColor}
                  src={m.user.avatarUrl}
                  size="sm"
                />
                <div>
                  <div className="text-body font-medium text-ink">{m.user.name}</div>
                  <div className="text-meta text-muted">{m.user.email}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Form method="post" className="inline-flex items-center gap-2">
                  <input type="hidden" name="_intent" value="updateMember" />
                  <input type="hidden" name="userId" value={m.userId} />
                  <select
                    name="role"
                    aria-label={`Workspace role for ${m.user.name}`}
                    defaultValue={m.role}
                    className="rounded border border-line-strong bg-surface px-2 py-1 text-meta text-ink"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="MEMBER">MEMBER</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded border border-line-strong px-2.5 py-1 text-meta font-medium text-ink hover:bg-surface-subtle"
                  >
                    Update
                  </button>
                </Form>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Read-only audit log */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="text-section font-semibold text-ink">Recent audit history</h2>
        <div className="mt-3 max-h-72 divide-y divide-line overflow-y-auto">
          {auditLog.map((ev) => (
            <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-table">
              <div>
                <span className="font-semibold text-ink">{ev.actorName}</span>{" "}
                <span className="text-muted">{ev.action.toLowerCase().replace(/_/g, " ")}</span>{" "}
                {ev.issueKey ? (
                  <span className="font-sans font-medium text-brand tabular-nums">{ev.issueKey}</span>
                ) : null}
              </div>
              <span className="font-sans text-meta text-muted tabular-nums">
                {ev.createdAt.slice(0, 16).replace("T", " ")} UTC
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
