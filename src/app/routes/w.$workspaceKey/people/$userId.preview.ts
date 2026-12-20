import { json, type LoaderFunction } from "@remix-run/node";
import invariant from "tiny-invariant";
import { requireAuthenticatedApi } from "@app/lib/regista-session.server";
import type { MemberPreview } from "@shared/contracts";

export type PreviewData = { preview: MemberPreview | null };

/** A preview that can't be loaded falls back to the name already on the page. */
export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.userId, "userId is required");
  const { api } = await requireAuthenticatedApi(request);
  const preview = await api.getPersonPreview(params.workspaceKey, params.userId).catch(() => null);
  return json<PreviewData>({ preview }, { headers: { "Cache-Control": "no-store" } });
};
