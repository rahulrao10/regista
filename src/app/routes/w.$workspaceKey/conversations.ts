import { json, type ActionFunction, type LoaderFunction } from "@remix-run/node";
import { apiErrorToResponse, requireAuthenticatedApi } from "@app/lib/regista-session.server";
import { loadPageContext } from "@app/lib/page-context.server";
import { ConversationActionSchema, type ConversationApi, type ConversationDetail, type WorkspaceApi } from "@shared/contracts";

const failure = (status: number, message: string) => json({ error: { message } }, { status });
const headers = { "Cache-Control": "private, no-store" };

export const loader: LoaderFunction = async ({ request, params }) => {
  const { api } = await requireAuthenticatedApi(request);
  const id = new URL(request.url).searchParams.get("id");
  if (!api.conversations || !id) return failure(404, "That conversation is unavailable.");
  try {
    return json(await api.conversations.get(params.workspaceKey ?? "", id), { headers });
  } catch (error) {
    return apiErrorToResponse(error);
  }
};

async function perform(api: WorkspaceApi, conversations: ConversationApi, workspace: string, body: unknown): Promise<ConversationDetail | Response> {
  const parsed = ConversationActionSchema.safeParse(body);
  if (!parsed.success) return failure(400, parsed.error.issues[0]?.message ?? "Check what you entered.");
  const { data } = parsed;
  // The browser names the page; its content is loaded here with the user's own access.
  const page = "page" in data && data.page ? await loadPageContext(api, workspace, data.page) : undefined;
  switch (data.op) {
    case "start": return conversations.start(workspace, { ...data.input, message: { ...data.input.message, page } });
    case "send": return conversations.send(workspace, data.id, { ...data.input, page });
    case "stop": return conversations.stop(workspace, data.id);
    case "retry": return conversations.retry(workspace, data.id, page);
    case "confirm-project": return conversations.confirmProject(workspace, data.id, data.input);
    case "save-plan": return conversations.savePlan(workspace, data.id, data.input);
    case "publish": return conversations.publishPlan(workspace, data.id, data.input);
  }
}

export const action: ActionFunction = async ({ request, params }) => {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return failure(403, "Open Reggie from the workspace.");
  if (request.headers.get("Content-Type")?.split(";", 1)[0] !== "application/json") return failure(415, "Send this request as JSON.");
  const { api } = await requireAuthenticatedApi(request);
  if (!api.conversations) return failure(400, "Reggie isn't available in demo mode.");
  try {
    const result = await perform(api, api.conversations, params.workspaceKey ?? "", await request.json().catch(() => null));
    return result instanceof Response ? result : json(result, { headers });
  } catch (error) {
    return apiErrorToResponse(error);
  }
};
