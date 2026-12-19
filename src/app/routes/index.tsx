import type { LoaderFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { getApiForRequest } from "@app/lib/regista-session.server";

export const loader: LoaderFunction = async ({ request }) => {
  const { api } = await getApiForRequest(request);
  const session = await api.getSession();
  if (!session) {
    return redirect("/sign-in");
  }
  return redirect(`/w/${session.workspace.key}/projects`);
};

export default function IndexRoute() {
  return null;
}
