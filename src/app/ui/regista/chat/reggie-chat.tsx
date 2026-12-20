import { useEffect, useRef, useState } from "react";
import { useNavigate, useRevalidator } from "@remix-run/react";
import type { CardPart, ConversationAction, ConversationDetail } from "@shared/contracts";
import { Composer } from "./composer";
import { ChatMessage } from "./message";
import { PlanCard } from "./plan-card";
import { ProjectSetup, QuestionsForm } from "./setup-cards";
import { Working } from "./thinking";
import { newMessage, useConversation } from "./use-conversation";

type Props = { workspace: string; userId: string; initial: ConversationDetail; readOnly?: boolean };

/** Follow new content unless the reader scrolled away. Tall replies are shown from their start. */
export function useFollow(content: unknown) {
  const thread = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const target = useRef(0);

  useEffect(() => {
    const scroller = thread.current?.closest("[data-chat-scroll], main");
    if (!scroller) return;
    const onScroll = () => { following.current = scroller.scrollTop >= target.current - 80; };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const scroller = thread.current?.closest("[data-chat-scroll], main");
    const latest = thread.current?.lastElementChild;
    if (!scroller || !latest || !following.current) return;
    const top = latest.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24;
    target.current = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, top));
    scroller.scrollTop = target.current;
  }, [content]);

  return { thread, follow: () => { following.current = true; } };
}

export function ReggieChat({ workspace, userId, initial, readOnly }: Props) {
  const { detail, pending, act, send } = useConversation(workspace, initial);
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string>();
  const { id, messages, running } = detail;
  const { thread, follow } = useFollow([messages, pending]);
  const busy = running || acting || Boolean(pending) || Boolean(readOnly);
  const last = messages[messages.length - 1];

  async function perform(action: ConversationAction) {
    setActing(true);
    setError(undefined);
    follow();
    try {
      return await act(action);
    } finally {
      setActing(false);
    }
  }
  const attempt = (action: ConversationAction) => void perform(action).catch((failure: Error) => setError(failure.message));

  function renderCard(part: CardPart) {
    const { card, state } = part;
    if (card.kind === "questions") {
      return <QuestionsForm card={card} active={state === "ACTIVE"} busy={busy} onAnswer={(text) => { follow(); return send(newMessage(text, [])); }} />;
    }
    if (card.kind === "project_setup") {
      return <ProjectSetup part={{ ...part, card }} workspace={workspace} userId={userId} busy={busy} onConfirm={async (input) => {
        const next = await perform({ op: "confirm-project", id, input });
        // The same conversation carries on inside the new project.
        if (next.project) navigate(`/w/${workspace}/p/${next.project.key}/planner?c=${encodeURIComponent(id)}`, { replace: true });
      }} />;
    }
    return <PlanCard part={{ ...part, card }} plan={detail.plan} project={detail.project} workspace={workspace} busy={busy}
      onSave={(input) => perform({ op: "save-plan", id, input })}
      onPublish={async (revision, acknowledgedWarnings) => {
        await perform({ op: "publish", id, input: { revision, acknowledgedWarnings } });
        revalidator.revalidate();
      }} />;
  }

  return (
    <div className="mx-auto flex w-full max-w-[49rem] flex-1 flex-col px-4 sm:px-6">
      <div ref={thread} role="log" aria-label="Conversation with Reggie" className="flex-1 space-y-8 pb-8 pt-6">
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} renderCard={renderCard}
            onRetry={message === last && !pending && !readOnly ? () => attempt({ op: "retry", id }) : undefined} />
        ))}
        {pending && <div className="space-y-8"><ChatMessage message={pending} renderCard={renderCard} /><Working steps={[]} /></div>}
      </div>
      <div className="sticky bottom-0 z-10 -mx-1 bg-canvas px-1 pb-4 pt-2">
        {error && <p role="alert" className="mb-2 text-table text-danger">{error}</p>}
        <Composer running={running} disabled={readOnly} placeholder={readOnly ? "This project is archived." : "Reply to Reggie"}
          onSend={(message) => { follow(); return send(message); }} onStop={() => attempt({ op: "stop", id })} />
      </div>
    </div>
  );
}
