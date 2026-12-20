import { useCallback, useEffect, useRef, useState } from "react";
import type { ConversationAction, ConversationDetail, ConversationMessage, SendMessageInput } from "@shared/contracts";

export class ChatError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ChatError("Couldn't reach Regista. Check your connection and try again.");
  }
  if (response.redirected) {
    window.location.assign(`/sign-in?redirectTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    throw new ChatError("Your session ended. Sign in to continue.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new ChatError(body?.error?.message ?? "Something went wrong. Try again.", body?.error?.code);
  return body as T;
}

export const runAction = (workspace: string, action: ConversationAction) =>
  request<ConversationDetail>(`/w/${encodeURIComponent(workspace)}/conversations`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(action),
  });

export const loadConversation = (workspace: string, id: string) =>
  request<ConversationDetail>(`/w/${encodeURIComponent(workspace)}/conversations?id=${encodeURIComponent(id)}`);

/** A message that can be sent again without being saved twice. */
export function newMessage(text: string, attachments: SendMessageInput["attachments"]): SendMessageInput {
  return { clientMessageId: crypto.randomUUID(), text, attachments };
}

export function pendingMessage({ clientMessageId, text, attachments }: SendMessageInput): ConversationMessage {
  return {
    id: `pending-${clientMessageId}`, seq: Number.MAX_SAFE_INTEGER, role: "user", status: "COMPLETE", error: null,
    createdAt: new Date().toISOString(), endedAt: null,
    parts: [
      ...attachments.map(({ name, text: content }) => ({ type: "attachment" as const, sourceId: name, name, size: content.length })),
      ...(text ? [{ type: "text" as const, text }] : []),
    ],
  };
}

const POLL_MS = 2500;

/**
 * Saved conversation state, kept live while Reggie works. The server's copy always wins:
 * events only show steps sooner, and every (re)connection starts from a fresh load.
 */
export function useConversation(workspace: string, initial: ConversationDetail) {
  const [detail, setDetail] = useState(initial);
  const [pending, setPending] = useState<ConversationMessage>();
  const { id, running, pollForUpdates } = detail;
  const updates = useRef(0);

  useEffect(() => {
    setDetail((current) => current.running || initial.updatedAt < current.updatedAt ? current : initial);
  }, [initial]);

  const refresh = useCallback(async () => {
    let seen;
    do {
      // Load again if a newer step arrived meanwhile, so the page never moves backwards.
      seen = updates.current;
      const next = await loadConversation(workspace, id);
      if (seen === updates.current) setDetail(next);
    } while (seen !== updates.current);
  }, [workspace, id]);

  useEffect(() => {
    if (!running) return;
    const reload = () => void refresh().catch(() => undefined);
    if (pollForUpdates) {
      const timer = setInterval(reload, POLL_MS);
      return () => clearInterval(timer);
    }
    let poll: ReturnType<typeof setInterval> | undefined;
    const startPolling = () => { poll ??= setInterval(reload, POLL_MS); };
    const events = new EventSource(`/api/v1/workspaces/${encodeURIComponent(workspace)}/conversations/${encodeURIComponent(id)}/events`);
    events.onopen = () => {
      clearInterval(poll);
      poll = undefined;
      reload();
    };
    events.onerror = startPolling;
    events.addEventListener("message", (event) => {
      updates.current++;
      const message = JSON.parse(event.data) as ConversationMessage;
      setDetail((current) => current.messages.some((entry) => entry.id === message.id)
        ? { ...current, messages: current.messages.map((entry) => entry.id === message.id ? message : entry) } : current);
    });
    events.addEventListener("refresh", () => {
      updates.current++;
      reload();
    });
    return () => {
      events.close();
      clearInterval(poll);
    };
  }, [running, refresh, workspace, id, pollForUpdates]);

  const act = useCallback(async (action: ConversationAction) => {
    const next = await runAction(workspace, action);
    updates.current++;
    setDetail(next);
    return next;
  }, [workspace]);

  const send = useCallback(async (message: SendMessageInput, page?: string) => {
    setPending(pendingMessage(message));
    try {
      await act({ op: "send", id, page, input: message });
    } finally {
      setPending(undefined);
    }
  }, [act, id]);

  return { detail, pending, act, send };
}
