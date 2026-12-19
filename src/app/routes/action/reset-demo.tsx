import type { ActionFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { resetGlobalFixtureDb } from "@adapters/index";

export const action: ActionFunction = async ({ request }) => {
  resetGlobalFixtureDb();
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      const url = new URL(referer);
      if (url.pathname.startsWith("/w/")) {
        return redirect(url.pathname);
      }
    } catch {
      // ignore
    }
  }
  return redirect("/w/studio/projects");
};
