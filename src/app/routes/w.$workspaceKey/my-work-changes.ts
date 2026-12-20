import { json, type LoaderFunction } from "@remix-run/node";
import { requireAuthenticatedApi } from "@app/lib/regista-session.server";
import type { ActivityEvent } from "@shared/contracts";

export type ChangesData = { changes: ActivityEvent[]; failed?: boolean };

/** Loaded after the queue. A failure is reported here instead of replacing the page. */
export const loader: LoaderFunction = async ({ request, params }) => {
  const { api } = await requireAuthenticatedApi(request);
  try {
    return json<ChangesData>({ changes: await api.getMyRecentChanges(params.workspaceKey!) });
  } catch {
    return json<ChangesData>({ changes: [], failed: true });
  }
};
