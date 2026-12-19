import type { ActionFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import invariant from "tiny-invariant";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
} from "@app/lib/regista-session.server";

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const notificationId = formData.get("notificationId") as string;
  try {
    const updated = await api.markNotificationRead(
      params.workspaceKey,
      notificationId
    );
    return json({ ok: true, notification: updated });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};
