import { json, redirect, type LoaderFunction, type V2_MetaFunction } from "@remix-run/node";
import { Link, useCatch, useLoaderData, useOutletContext, useParams } from "@remix-run/react";
import { FiArrowLeft } from "react-icons/fi";
import { requireAuthenticatedApi, throwLoaderApiError } from "@app/lib/regista-session.server";
import { ReggieChat } from "@app/ui/regista/chat/reggie-chat";
import { conversationUrl } from "@app/ui/regista/chat/start-chat";
import { EmptyState } from "@app/ui/regista/primitives";
import type { ConversationDetail, SessionContext } from "@shared/contracts";

export const meta: V2_MetaFunction = ({ data }) => [{ title: `${(data as ConversationDetail | undefined)?.title ?? "Conversation"} · Regista` }];

export const loader: LoaderFunction = async ({ request, params }) => {
  const { api } = await requireAuthenticatedApi(request);
  const workspace = params.workspaceKey ?? "";
  if (!api.conversations) return redirect(`/w/${workspace}/new-project`);
  let detail: ConversationDetail;
  try {
    detail = await api.conversations.get(workspace, params.conversationId ?? "");
  } catch (error) {
    throwLoaderApiError(error);
  }
  if (detail.project) return redirect(conversationUrl(workspace, detail));
  return json(detail, { headers: { "Cache-Control": "private, no-store" } });
};

export function CatchBoundary() {
  const { workspaceKey } = useParams();
  useCatch();
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <EmptyState title="This conversation isn't available" description="It may have been removed, or it belongs to someone else."
        action={<Link to={`/w/${workspaceKey}/new-project`} className="text-body text-link underline">Start a new project</Link>} />
    </div>
  );
}

export default function ConversationRoute() {
  const { workspaceKey = "" } = useParams();
  const { session } = useOutletContext<{ session: SessionContext }>();
  const detail = useLoaderData() as ConversationDetail;
  return (
    <div className="flex min-h-full flex-col">
      <header className="mx-auto flex w-full max-w-[49rem] items-center gap-3 px-4 pt-4 sm:px-6">
        <Link to={`/w/${workspaceKey}/new-project`} aria-label="Back to New project" className="-ml-2 rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink"><FiArrowLeft size={17} aria-hidden="true" /></Link>
        <h1 className="min-w-0 truncate text-body font-semibold text-ink">{detail.title}</h1>
      </header>
      <ReggieChat key={detail.id} workspace={workspaceKey} userId={session.user.id} initial={detail} />
    </div>
  );
}
