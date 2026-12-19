import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, useActionData, useLoaderData, useNavigation, useSearchParams } from "@remix-run/react";
import { getUserSession } from "@app/session-storage";
import { getApiForRequest } from "@app/lib/regista-session.server";
import { isWorkspaceApiError } from "@shared/contracts";
import type { User } from "@shared/contracts";
import { MemberAvatar } from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [
  { title: "Regista — Sign in" },
];

type LoaderData = {
  fixtureUsers: Array<User & { label: string }>;
};

type ActionData = {
  error?: string;
};

function sanitizeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw === "/sign-in") {
    return "/w/studio/projects";
  }
  return raw;
}

export const loader: LoaderFunction = async ({ request }) => {
  const { api } = await getApiForRequest(request);
  const session = await api.getSession();
  if (session) {
    const url = new URL(request.url);
    return redirect(sanitizeRedirect(url.searchParams.get("redirectTo")));
  }
  const fixtureUsers = api.listFixtureUsers ? await api.listFixtureUsers() : [];
  return json<LoaderData>({ fixtureUsers });
};

export const action: ActionFunction = async ({ request }) => {
  const formData = await request.formData();
  const fixtureUserId = (formData.get("fixtureUserId") as string | null) || undefined;
  const email = (formData.get("email") as string | null) || undefined;
  const password = (formData.get("password") as string | null) || undefined;
  const redirectTo = sanitizeRedirect(formData.get("redirectTo") as string | null);

  const { api } = await getApiForRequest(request);
  try {
    const session = await api.signIn({ fixtureUserId, email, password });
    const userSession = await getUserSession(request);
    userSession.setUser(session.user.id);
    return redirect(redirectTo, {
      headers: { "Set-Cookie": await userSession.commit() },
    });
  } catch (err) {
    const message = isWorkspaceApiError(err)
      ? err.message
      : "Unable to sign in. Check your credentials and try again.";
    return json<ActionData>({ error: message }, { status: 401 });
  }
};

export default function SignInRoute() {
  const { fixtureUsers } = useLoaderData<LoaderData>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get("redirectTo") || "/w/studio/projects";
  const isSubmitting = navigation.state !== "idle";

  return (
    <div className="flex min-h-full items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-4xl overflow-hidden rounded-xl border border-line bg-surface shadow-popover md:grid md:grid-cols-12">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between bg-rail p-8 text-rail-fg md:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/images/regista.svg"
                width={32}
                height={32}
                alt="Regista"
                className="rounded"
              />
              <span className="text-section font-semibold tracking-tight">
                Regista
              </span>
            </div>
            <h1 className="mt-8 text-page font-semibold text-rail-fg">
              Plan with clarity. Execute with control.
            </h1>
            <p className="mt-3 text-body text-rail-muted">
              Canonical work tracking paired with an approval-first planning
              orchestrator and capacity-aware allocation.
            </p>
          </div>
          <div className="mt-8 border-t border-rail-border pt-4 text-meta text-rail-muted">
            Gate G1 Interactive Workspace · Shared Fixture Contracts
          </div>
        </div>

        {/* Right sign-in card */}
        <div className="p-8 md:col-span-7">
          <h2 className="text-section font-semibold text-ink">
            Sign in to Studio workspace
          </h2>
          <p className="mt-1 text-meta text-muted">
            Use an invited workspace email or pick a seeded role below in G1 demo mode.
          </p>

          {actionData?.error ? (
            <div
              role="alert"
              className="mt-4 rounded border border-danger bg-danger-bg px-3.5 py-2.5 text-body text-danger"
            >
              {actionData.error}
            </div>
          ) : null}

          <Form method="post" className="mt-5 space-y-4">
            <input type="hidden" name="redirectTo" value={redirectTo} />
            <div>
              <label htmlFor="signin-email" className="block text-meta font-semibold text-ink">
                Work email
              </label>
              <input
                id="signin-email"
                name="email"
                type="email"
                required
                placeholder="maya@studio.example"
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
              />
            </div>
            <div>
              <label htmlFor="signin-password" className="block text-meta font-semibold text-ink">
                Password
              </label>
              <input
                id="signin-password"
                name="password"
                type="password"
                required
                defaultValue="demo-password"
                className="mt-1 w-full rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded bg-brand px-4 py-2.5 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50"
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>
          </Form>

          {fixtureUsers.length > 0 ? (
            <div className="mt-7 border-t border-line pt-5">
              <div className="flex items-center justify-between">
                <span className="text-meta font-semibold uppercase tracking-wide text-caution">
                  Development-only fixture role picker
                </span>
                <span className="rounded bg-caution-bg px-2 py-0.5 font-mono text-[11px] font-medium text-caution">
                  Demo data
                </span>
              </div>
              <p className="mt-1 text-meta text-muted">
                Test role permissions (Admin/Lead, Member, QA with unknown capacity, Viewer).
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {fixtureUsers.map((user) => (
                  <Form key={user.id} method="post">
                    <input type="hidden" name="fixtureUserId" value={user.id} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface-subtle px-3 py-2 text-left transition-colors hover:border-brand hover:bg-brand-tint/40"
                    >
                      <MemberAvatar
                        initials={user.initials}
                        name={user.name}
                        color={user.avatarColor}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-table font-semibold text-ink">
                          {user.name}
                        </div>
                        <div className="truncate text-[11px] text-muted">
                          {user.label}
                        </div>
                      </div>
                    </button>
                  </Form>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
