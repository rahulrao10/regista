import { useState } from "react";
import { Link, useNavigate } from "@remix-run/react";
import type { ConversationDetail, ConversationSummary, SendMessageInput } from "@shared/contracts";
import { Composer } from "./composer";
import { ChatMessage } from "./message";
import { Working } from "./thinking";
import { pendingMessage, runAction } from "./use-conversation";

export function conversationUrl(workspace: string, { id, project }: Pick<ConversationSummary, "id" | "project">): string {
  const key = encodeURIComponent(id);
  return project ? `/w/${workspace}/p/${project.key}/planner?c=${key}` : `/w/${workspace}/chat/${key}`;
}

type Props = {
  workspace: string;
  projectKey: string | null;
  title: string;
  description: string;
  placeholder: string;
  recent: ConversationSummary[];
  children?: React.ReactNode;
};

/** The first message creates the conversation, then moves to its own page. */
export function StartChat({ workspace, projectKey, title, description, placeholder, recent, children }: Props) {
  const navigate = useNavigate();
  const [sent, setSent] = useState<SendMessageInput>();

  async function start(message: SendMessageInput) {
    setSent(message);
    let detail: ConversationDetail;
    try {
      detail = await runAction(workspace, { op: "start", input: { projectKey, message } });
    } catch (error) {
      setSent(undefined);
      throw error;
    }
    navigate(conversationUrl(workspace, detail));
  }

  return (
    <div className="mx-auto flex w-full max-w-[49rem] flex-1 flex-col px-4 pb-12 pt-[min(14vh,8rem)] sm:px-6">
      {sent ? <div className="mb-8 space-y-8"><ChatMessage message={pendingMessage(sent)} renderCard={() => null} /><Working steps={[]} /></div> : (
        <div className="mb-6 text-center">
          <h1 className="text-page font-semibold text-ink">{title}</h1>
          <p className="mx-auto mt-2 max-w-lg text-body text-muted">{description}</p>
        </div>
      )}
      <div className={sent ? "hidden" : undefined}>
        <Composer onSend={start} placeholder={placeholder} autoFocus rows={3} />
        {children}
        {recent.length > 0 && (
          <section aria-labelledby="recent-conversations" className="mt-10">
            <h2 id="recent-conversations" className="text-table font-semibold text-muted">Recent conversations</h2>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {recent.map((entry) => (
                <li key={entry.id}>
                  <Link to={conversationUrl(workspace, entry)} className="flex items-center justify-between gap-4 px-1 py-3 text-body text-ink hover:text-brand">
                    <span className="min-w-0 truncate">{entry.title}</span>
                    {entry.project && <span className="shrink-0 rounded bg-brand-tint px-2 py-0.5 font-sans text-meta font-semibold text-brand tabular-nums">{entry.project.key}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
