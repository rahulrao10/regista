import type { LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import invariant from "tiny-invariant";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
} from "@app/lib/regista-session.server";

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";
  try {
    const result = await api.searchWorkspace(params.workspaceKey, q);
    return json(result);
  } catch (err) {
    return apiErrorToResponse(err);
  }
};
