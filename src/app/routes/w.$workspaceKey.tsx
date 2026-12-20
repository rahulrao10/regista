import type { LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Outlet, useCatch, useLoaderData, useParams } from "@remix-run/react";
import invariant from "tiny-invariant";
import {
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import type { Notification, Project, SessionContext, User } from "@shared/contracts";
import { AppShell } from "@app/ui/regista/app-shell";
import { ProjectDraftProvider } from "@app/ui/regista/project-draft";
import { Error404 } from "@app/components/error-404";

export type WorkspaceLayoutLoaderData = {
  session: SessionContext;
  projects: Project[];
  notifications: Notification[];
  fixtureUsers: Array<User & { label: string }>;
};

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api, session } = await requireAuthenticatedApi(request);
  try {
    const [projects, notifications, fixtureUsers] = await Promise.all([
      api.listProjects(params.workspaceKey, { includeArchived: true }),
      api.listNotifications(params.workspaceKey),
      api.listFixtureUsers ? api.listFixtureUsers() : Promise.resolve([]),
    ]);
    return json<WorkspaceLayoutLoaderData>({
      session,
      projects,
      notifications,
      fixtureUsers,
    });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export function CatchBoundary() {
  const caught = useCatch();
  const message =
    caught.status === 403
      ? "You do not have permission to access this workspace."
      : "Workspace not found.";
  return (
    <div className="flex h-full items-center justify-center bg-canvas p-8">
      <Error404 message={message} href="/w/studio/projects" />
    </div>
  );
}

export default function WorkspaceLayoutRoute() {
  const { workspaceKey } = useParams();
  const { session, projects, notifications, fixtureUsers } =
    useLoaderData<WorkspaceLayoutLoaderData>();
  return (
    <ProjectDraftProvider key={JSON.stringify([session.user.id, workspaceKey])}>
      <AppShell
        session={session}
        projects={projects}
        notifications={notifications}
        fixtureUsers={fixtureUsers}
      >
        <Outlet context={{ session, projects }} />
      </AppShell>
    </ProjectDraftProvider>
  );
}
