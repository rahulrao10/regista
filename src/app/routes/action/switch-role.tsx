import type { ActionFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { getUserSession } from "@app/session-storage";
import { createWorkspaceApi } from "@adapters/index";

export const action: ActionFunction = async ({ request }) => {
  const formData = await request.formData();
  const userId = formData.get("userId") as string;
  const referer = request.headers.get("Referer");
  const api = createWorkspaceApi({ currentUserId: null });
  const session = await api.signIn({ fixtureUserId: userId });

  const userSession = await getUserSession(request);
  userSession.setUser(session.user.id);

  let target = `/w/${session.workspace.key}/projects`;
  if (referer) {
    try {
      const url = new URL(referer);
      if (url.pathname.startsWith("/w/")) {
        target = url.pathname + url.search;
      }
    } catch {
      // fall back to projects
    }
  }

  return redirect(target, {
    headers: { "Set-Cookie": await userSession.commit() },
  });
};
