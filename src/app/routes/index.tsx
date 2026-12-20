import type { LoaderFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { getApiForRequest } from "@app/lib/regista-session.server";
import { workspaceHome } from "@app/lib/workspace-home";

export const loader: LoaderFunction = async ({ request }) => {
  const { api } = await getApiForRequest(request);
  const session = await api.getSession();
  if (!session) {
    return redirect("/sign-in");
  }
  return redirect(workspaceHome(session.workspace.key));
};

export default function IndexRoute() {
  return null;
}
