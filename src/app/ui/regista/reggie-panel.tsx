import * as Dialog from "@radix-ui/react-dialog";
import { Link, useLocation } from "@remix-run/react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { FiArrowUp, FiMessageSquare, FiPlus, FiX } from "react-icons/fi";
import type { ReggieAnswer } from "@app/routes/w.$workspaceKey/reggie";
import { DraftConversation, useProjectDraft } from "./project-draft";

type Turn = { prompt: string; answer: ReggieAnswer };

function parseCommand(prompt: string, issue: string | undefined) {
  const command = prompt.toLowerCase().trim().replace(/\s+/g, " ").replace(/[.?!]+$/, "");
  const key = command.match(/^open ([a-z][a-z0-9]*-\d+)$/)?.[1];
  if (key) return { command: "open", issue: key.toUpperCase() };
  switch (command) {
    case "show my work": return { command: "my-work" };
    case "summarize project":
    case "summarize this project": return { command: "project" };
    case "show blocked issues": return { command: "blocked" };
    case "show unassigned issues": return { command: "unassigned" };
    case "summarize this issue": return issue ? { command: "issue", issue } : null;
    default: return null;
  }
}

type Props = {
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement>;
  workspace: string;
  project?: { key: string; name: string };
  issue?: string;
  newProject: boolean;
  canCreateProject: boolean;
};

export function ReggiePanel({ open, onClose, triggerRef, workspace, project, issue, newProject, canCreateProject }: Props) {
  const { pathname } = useLocation();
  const projectDraft = useProjectDraft();
  const newProjectUrl = `/w/${encodeURIComponent(workspace)}/new-project`;
  const [desktop, setDesktop] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>(() => projectDraft.completed && projectDraft.completed.key === project?.key
    ? projectDraft.completed.turns.map(({ prompt, message }) => ({ prompt, answer: { message } }))
    : []);
  const [pending, setPending] = useState<string>();
  const requestRef = useRef<AbortController>();
  const inputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    setPending(undefined);
    return () => requestRef.current?.abort();
  }, [pathname, open]);

  useEffect(() => {
    if (open && desktop) (newProject ? composerRef : inputRef).current?.focus();
  }, [open, desktop, newProject]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, turns.length, pending]);

  const suggestions = [
    ...(issue ? ["Summarize this issue"] : []),
    ...(project ? ["Summarize project", "Show blocked issues", "Show unassigned issues"] : []),
    "Show my work",
    ...(canCreateProject ? ["Start a new project"] : []),
  ];

  function close() {
    onClose();
    if (desktop) triggerRef.current?.focus();
  }

  function newChat() {
    requestRef.current?.abort();
    setPending(undefined);
    setDraft("");
    setTurns([]);
    inputRef.current?.focus();
  }

  async function send(raw: string) {
    const prompt = raw.trim();
    if (!prompt || pending || prompt.length > 200) return;
    setDraft("");
    if (canCreateProject && /^(?:start|create) (?:a )?(?:new )?project[.!?]?$/i.test(prompt)) {
      setTurns((previous) => [...previous, {
        prompt,
        answer: { message: "We can start a draft together.", links: [{ label: "Open project creation", href: newProjectUrl }] },
      }]);
      return;
    }
    const command = parseCommand(prompt, issue);
    if (!command || (!project && command.command !== "my-work")) {
      setTurns((previous) => [...previous, {
        prompt,
        answer: { message: "Try one of the suggested commands." },
      }]);
      return;
    }

    const params = new URLSearchParams({ command: command.command });
    if (project && command.command !== "my-work") params.set("project", project.key);
    if (command.issue) params.set("issue", command.issue);
    const controller = new AbortController();
    requestRef.current = controller;
    setPending(prompt);

    let answer: ReggieAnswer;
    try {
      const response = await fetch(`/w/${encodeURIComponent(workspace)}/reggie?${params}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      answer = await response.json() as ReggieAnswer;
      if (typeof answer.message !== "string") throw new Error("Unexpected Reggie response");
    } catch {
      answer = { message: "Reggie couldn’t load that data. Try again." };
    }
    if (!controller.signal.aborted && requestRef.current === controller) {
      setTurns((previous) => [...previous, { prompt, answer }]);
      setPending(undefined);
    }
  }

  if (!open) return null;
  const content = (
    <>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <FiMessageSquare aria-hidden="true" className="text-brand" />
        {desktop
          ? <h2 id="reggie-heading" className="flex-1 text-section font-semibold">Reggie</h2>
          : <Dialog.Title className="flex-1 text-section font-semibold">Reggie</Dialog.Title>}
        {newProject ? <button type="button" onClick={() => projectDraft.setView("chat")} className="rounded px-2 py-1.5 text-meta text-link hover:underline">Expand chat</button>
          : <button type="button" onClick={newChat} aria-label="New chat" title="New chat" className="rounded p-2 text-muted hover:bg-surface-subtle">
          <FiPlus size={17} aria-hidden="true" />
        </button>}
        <button type="button" onClick={close} aria-label="Close Reggie" className="rounded p-2 text-muted hover:bg-surface-subtle">
          <FiX size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="border-b border-line px-4 py-2 text-meta text-muted">
        {newProject ? "New project · Draft" : project?.name ?? "Workspace"}{issue ? ` · ${issue}` : ""}
      </div>
      {newProject ? <DraftConversation composerRef={composerRef} /> : <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div role="log" aria-label="Reggie conversation" className="space-y-3 text-body">
          {turns.map(({ prompt, answer }, index) => (
            <div key={index} className="space-y-2 break-words">
              <p className="ml-6 rounded-lg bg-brand-tint px-3 py-2">{prompt}</p>
              <div className="mr-3 rounded-lg border border-line bg-surface-subtle px-3 py-2">
                <p>{answer.message}</p>
                {answer.links?.length ? (
                  <ul className="mt-2 space-y-1">
                    {answer.links.map(({ label, href }) => (
                      <li key={href}><Link className="text-link underline" to={href} onClick={() => {
                        if (href === newProjectUrl) {
                          projectDraft.setTurns((previous) => {
                            const carried = turns.map((entry) => ({ prompt: entry.prompt, message: entry.answer.message }));
                            return [...previous, ...carried.filter((entry) => !previous.some((old) => old.prompt === entry.prompt && old.message === entry.message))];
                          });
                          projectDraft.setAssisted(true);
                          projectDraft.setView("chat");
                        }
                        if (!desktop) onClose();
                      }}>{label}</Link></li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        {pending && <p role="status" className="mt-3 text-meta text-muted">Looking up {pending.toLowerCase()}…</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button key={suggestion} type="button" disabled={Boolean(pending)} onClick={() => void send(suggestion)} className="rounded border border-line px-2.5 py-1.5 text-meta text-ink hover:bg-surface-subtle disabled:opacity-50">
              {suggestion}
            </button>
          ))}
        </div>
        <div ref={endRef} />
      </div>
      <form className="flex gap-2 border-t border-line p-4" onSubmit={(event) => {
        event.preventDefault();
        void send(draft);
      }}>
        <input ref={inputRef} aria-label="Message Reggie" placeholder="Try a suggested command" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={200} className="min-w-0 flex-1 rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink" />
        <button type="submit" disabled={!draft.trim() || Boolean(pending)} aria-label="Send message" className="rounded bg-brand p-2.5 text-brand-on hover:bg-brand-hover disabled:opacity-50">
          <FiArrowUp size={17} aria-hidden="true" />
        </button>
      </form>
      </>}
    </>
  );

  if (desktop) {
    return (
      <aside aria-labelledby="reggie-heading" className="flex w-[22rem] shrink-0 flex-col border-l border-line bg-surface text-ink" onKeyDown={(event) => {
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
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col bg-surface text-ink shadow-dialog"
          onOpenAutoFocus={(event) => { event.preventDefault(); (newProject ? composerRef : inputRef).current?.focus(); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus(); }}
        >
          {content}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
