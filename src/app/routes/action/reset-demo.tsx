import type { ActionFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { resetGlobalFixtureDb } from "@adapters/index";
import { workspaceHome } from "@app/lib/workspace-home";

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
  return redirect(workspaceHome());
};
