import type { ActionFunction, LoaderFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { getUserSession } from "@app/session-storage";

export const action: ActionFunction = async ({ request }) => {
  const userSession = await getUserSession(request);
  return redirect("/sign-in", {
    headers: {
      "Set-Cookie": await userSession.destroyUser(),
    },
  });
};

export const loader: LoaderFunction = async () => redirect("/sign-in");
