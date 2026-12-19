import { json, redirect } from "@remix-run/node";
import { createWorkspaceApi, getDataMode, HttpWorkspaceApi } from "@adapters/index";
import { getUserSession } from "@app/session-storage";
import { isWorkspaceApiError } from "@shared/contracts";
import type { SessionContext, WorkspaceApi } from "@shared/contracts";

export async function getApiForRequest(request: Request): Promise<{
  api: WorkspaceApi;
  userId: string | null;
  mode: "fixture" | "http";
}> {
  const mode = getDataMode();
  if (mode === "http") {
    const url = new URL(request.url);
    const api = createWorkspaceApi({
      requestOrigin: url.origin,
      cookieHeader: request.headers.get("Cookie"),
    });
    return { api, userId: null, mode };
  }
  const userSession = await getUserSession(request);
  const userId = userSession.getUser();
  const api = createWorkspaceApi({ currentUserId: userId });
  return { api, userId, mode };
}

export function getSetCookieFromApi(api: WorkspaceApi): string | null {
  if (api instanceof HttpWorkspaceApi) {
    return api.lastSetCookieHeader;
  }
  return null;
}

export async function requireAuthenticatedApi(request: Request): Promise<{
  api: WorkspaceApi;
  session: SessionContext;
  mode: "fixture" | "http";
}> {
  const { api, mode } = await getApiForRequest(request);
  const session = await api.getSession();
  if (!session) {
    const url = new URL(request.url);
    const redirectTo = encodeURIComponent(url.pathname + url.search);
    throw redirect(`/sign-in?redirectTo=${redirectTo}`);
  }
  return { api, session, mode };
}

export function apiErrorToResponse(err: unknown) {
  if (isWorkspaceApiError(err)) {
    return json(err.toJSON(), { status: err.status });
  }
  const message =
    err instanceof Error ? err.message : "An unexpected error occurred.";
  return json(
    { error: { code: "INTERNAL_ERROR", message } },
    { status: 500 }
  );
}

export function throwLoaderApiError(err: unknown): never {
  if (isWorkspaceApiError(err)) {
    throw json(err.toJSON(), { status: err.status });
  }
  throw err;
}
