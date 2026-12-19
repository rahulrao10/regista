import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { getUserSession } from "@app/session-storage";
import {
  getApiForRequest,
  getSetCookieFromApi,
} from "@app/lib/regista-session.server";

export const action: ActionFunction = async ({ request }) => {
  const { api, mode } = await getApiForRequest(request);
  if (mode === "http") {
    await api.signOut().catch(() => undefined);
    const setCookie = getSetCookieFromApi(api);
    return redirect("/sign-in", {
      ...(setCookie ? { headers: { "Set-Cookie": setCookie } } : {}),
    });
  }
  const userSession = await getUserSession(request);
  return redirect("/sign-in", {
    headers: {
      "Set-Cookie": await userSession.destroyUser(),
    },
  });
};

export const loader: LoaderFunction = async () => redirect("/sign-in");
