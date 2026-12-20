import * as Dialog from "@radix-ui/react-dialog";
import { useLocation } from "@remix-run/react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { FiEye, FiMessageSquare, FiPlus, FiX } from "react-icons/fi";
import { pageInfo, type PageInfo } from "@app/lib/page-info";
import type { ConversationDetail, SendMessageInput } from "@shared/contracts";
import { Composer } from "./chat/composer";
import { ChatMessage } from "./chat/message";
import { useFollow } from "./chat/reggie-chat";
import { Working } from "./chat/thinking";
import { loadConversation, newMessage, pendingMessage, runAction, useConversation } from "./chat/use-conversation";

type Props = {
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement>;
  workspace: string;
  userId: string;
  /** Reggie needs the live model. */
  live: boolean;
};
type ChatProps = { workspace: string; page: PageInfo; path: string };

function Suggestions({ page, onPick }: { page: PageInfo; onPick: (text: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {page.suggestions.map((suggestion) => (
        <button key={suggestion} type="button" onClick={() => onPick(suggestion)}
          className="rounded-lg border border-line-strong px-3 py-2 text-left text-table text-ink hover:border-brand hover:bg-brand-tint">{suggestion}</button>
      ))}
    </div>
  );
}

function Layout({ thread, footer }: { thread: ReactNode; footer: ReactNode }) {
  return (
    <>
      <div data-chat-scroll className="min-h-0 flex-1 overflow-y-auto px-4 py-5">{thread}</div>
      <div className="border-t border-line p-3">{footer}</div>
    </>
  );
}

function NewChat({ workspace, page, path, onStarted }: ChatProps & { onStarted: (detail: ConversationDetail) => void }) {
  const [sent, setSent] = useState<SendMessageInput>();
  const [error, setError] = useState<string>();

  async function start(message: SendMessageInput) {
    setSent(message);
    setError(undefined);
    try {
      onStarted(await runAction(workspace, { op: "start", page: path, input: { projectKey: null, kind: "PAGE", message } }));
    } catch (failure) {
      setSent(undefined);
      throw failure;
    }
  }

  return (
    <Layout
      thread={sent ? (
        <div className="space-y-6"><ChatMessage message={pendingMessage(sent)} renderCard={() => null} /><Working steps={[]} /></div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-section font-semibold text-ink">Ask about {page.label}</p>
            <p className="mt-1 text-body text-muted">Reggie can see what&rsquo;s on this page and follows along as you move around.</p>
          </div>
          <Suggestions page={page} onPick={(text) => void start(newMessage(text, [])).catch((failure: Error) => setError(failure.message))} />
          {error && <p role="alert" className="text-table text-danger">{error}</p>}
        </div>
      )}
      footer={<Composer autoFocus disabled={Boolean(sent)} placeholder={`Ask about ${page.label}`} onSend={start} />}
    />
  );
}

function OpenChat({ workspace, page, path, initial }: ChatProps & { initial: ConversationDetail }) {
  const { detail, pending, act, send } = useConversation(workspace, initial);
  const [error, setError] = useState<string>();
  const { id, messages, running } = detail;
  const { thread, follow } = useFollow([messages, pending]);
  const last = messages[messages.length - 1];
  const lastPage = [...messages].reverse().find((message) => message.role === "user")?.page;

  function attempt(work: Promise<unknown>) {
    setError(undefined);
    follow();
    work.catch((failure: Error) => setError(failure.message));
  }

  return (
    <Layout
      thread={<>
        <div ref={thread} role="log" aria-label="Conversation with Reggie" className="space-y-6">
          {messages.map((message) => (
            <ChatMessage key={message.id} message={message} renderCard={() => null}
              onRetry={message === last && !pending ? () => attempt(act({ op: "retry", id, page: path })) : undefined} />
          ))}
          {pending && <div className="space-y-6"><ChatMessage message={pending} renderCard={() => null} /><Working steps={[]} /></div>}
        </div>
        {/* Offer fresh ideas after moving to another page. */}
        {!running && !pending && lastPage !== page.label && (
          <div className="mt-6 space-y-2 border-t border-line pt-4">
            <p className="text-meta text-muted">You&rsquo;re now on {page.label}</p>
            <Suggestions page={page} onPick={(text) => attempt(send(newMessage(text, []), path))} />
          </div>
        )}
      </>}
      footer={<>
        {error && <p role="alert" className="mb-2 text-table text-danger">{error}</p>}
        <Composer autoFocus running={running} placeholder={`Ask about ${page.label}`}
          onSend={(message) => { follow(); return send(message, path); }} onStop={() => attempt(act({ op: "stop", id }))} />
      </>}
    />
  );
}

/** Keeps one conversation going across pages and reloads, until the user starts a new one. */
function PanelChat({ workspace, userId, page, path, conversation, onConversation }: ChatProps & {
  userId: string; conversation: ConversationDetail | null; onConversation: (detail: ConversationDetail | null) => void;
}) {
  const storageKey = `reggie:${userId}:${workspace}`;
  const [loading, setLoading] = useState(true);
  const update = useRef(onConversation);
  update.current = onConversation;

  useEffect(() => {
    let active = true;
    const id = sessionStorage.getItem(storageKey);
    if (!id) {
      setLoading(false);
      return;
    }
    loadConversation(workspace, id).then((detail) => { if (active) update.current(detail); })
      .catch(() => { if (active) update.current(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [storageKey, workspace]);

  if (loading) return <p role="status" className="flex-1 px-4 py-5 text-table text-muted">Opening your conversation…</p>;
  if (conversation) return <OpenChat key={conversation.id} workspace={workspace} page={page} path={path} initial={conversation} />;
  return <NewChat workspace={workspace} page={page} path={path} onStarted={(detail) => {
    sessionStorage.setItem(storageKey, detail.id);
    onConversation(detail);
  }} />;
}

export function ReggiePanel({ open, onClose, triggerRef, workspace, userId, live }: Props) {
  const { pathname, search } = useLocation();
  const [desktop, setDesktop] = useState(false);
  const [conversation, setConversation] = useState<ConversationDetail | null>(null);
  const [chat, setChat] = useState(0);
  const page = pageInfo(pathname);
  const visited = useRef(pathname);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // On small screens the panel covers the page, so following a link closes it.
  useEffect(() => {
    if (visited.current === pathname) return;
    visited.current = pathname;
    if (!desktop) onClose();
  }, [pathname, desktop, onClose]);

  function close() {
    onClose();
    if (desktop) triggerRef.current?.focus();
  }

  function newChat() {
    sessionStorage.removeItem(`reggie:${userId}:${workspace}`);
    setConversation(null);
    setChat(chat + 1);
  }

  if (!open) return null;
  const content = (
    <>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <FiMessageSquare aria-hidden="true" className="text-brand" />
        {desktop
          ? <h2 id="reggie-heading" className="flex-1 text-section font-semibold">Reggie</h2>
          : <Dialog.Title className="flex-1 text-section font-semibold">Reggie</Dialog.Title>}
        {live && <button type="button" onClick={newChat} aria-label="New chat" title="New chat" className="rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink">
          <FiPlus size={17} aria-hidden="true" />
        </button>}
        <button type="button" onClick={close} aria-label="Close Reggie" className="rounded p-2 text-muted hover:bg-surface-subtle hover:text-ink">
          <FiX size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-2 border-b border-line bg-brand-tint px-4 py-2 text-meta font-medium text-brand">
        <FiEye size={13} aria-hidden="true" className="shrink-0" />
        <span className="truncate">Viewing {page.label}{search.length > 1 && (page.section === "list" || page.section === "board") ? " with your filters" : ""}</span>
      </div>
      {live
        ? <PanelChat key={chat} workspace={workspace} userId={userId} page={page} path={pathname + search} conversation={conversation} onConversation={setConversation} />
        : <p className="px-4 py-5 text-body text-muted">Reggie isn&rsquo;t available in demo mode. Connect MongoDB and Gemini to use it.</p>}
    </>
  );

  if (desktop) {
    return (
      <aside aria-labelledby="reggie-heading" className="flex w-96 shrink-0 flex-col border-l border-line bg-surface text-ink" onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}>
        {content}
      </aside>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background-interaction" />
        <Dialog.Content aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-surface text-ink shadow-dialog"
          onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus(); }}>
          {content}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
