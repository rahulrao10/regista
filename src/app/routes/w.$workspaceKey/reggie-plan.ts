import { json, type ActionFunction } from "@remix-run/node";
import { apiErrorToResponse, requireAuthenticatedApi } from "@app/lib/regista-session.server";
import { ProjectDraftActionSchema } from "@shared/contracts/project-draft";

export const action: ActionFunction = async ({ request, params }) => {
  const workspace = params.workspaceKey;
  if (!workspace) return json({ error: { message: "Open the workspace first." } }, { status: 400 });
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: { message: "Open Reggie from the workspace." } }, { status: 403 });
  }
  if (request.headers.get("Content-Type")?.split(";", 1)[0] !== "application/json") {
    return json({ error: { message: "Reggie requires a JSON draft request." } }, { status: 415 });
  }
  const { api } = await requireAuthenticatedApi(request);
  if (!api.saveProjectBrief || !api.draftProjectPlan || !api.reviewProjectDraft) {
    return json({ error: { message: "Live drafting is unavailable in fixture mode." } }, { status: 400 });
  }
  const input = ProjectDraftActionSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: { message: input.error.issues[0]?.message ?? "Check the project inputs." } }, { status: 400 });
  }
  try {
    const result = input.data.action === "accept" ? await api.saveProjectBrief(workspace, input.data)
      : input.data.action === "review" ? await api.reviewProjectDraft(workspace, input.data)
      : await api.draftProjectPlan(workspace, input.data);
    return json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiErrorToResponse(error);
  }
};
