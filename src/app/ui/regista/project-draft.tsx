import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { FiArrowUp, FiFileText, FiPlus, FiX } from "react-icons/fi";
import { collectPreviewRequirements } from "@shared/domain/project-plan-draft";
import type { AcceptedProjectBrief, PreviewEpic, ProjectDraftResult, SavedProjectDraft } from "@shared/contracts/project-draft";

const emptyBrief = { name: "", key: "", objective: "", description: "", targetDate: "", timezone: "" };
export type Brief = typeof emptyBrief;
type DraftView = "choices" | "details" | "chat";
type Attachment = { id: number; name: string; text?: string; error?: string };
type DraftTurn = { prompt: string; message: string };
type CompletedDraft = { key: string; turns: DraftTurn[] };
const fieldLabels: Record<keyof Brief, string> = {
  name: "Project title",
  key: "Project key",
  objective: "Project brief",
  description: "Description",
  targetDate: "Target date",
  timezone: "Time zone",
};

export function proposeProjectBrief(source: string, brief: Brief) {
  const explicitTitle = source.match(/^\s*(?:project )?(?:title|name):\s*(.+)$/im)?.[1];
  const explicitKey = source.match(/^\s*(?:project )?key:\s*([a-z][a-z0-9]{1,9})\s*$/im)?.[1];
  const explicitDate = source.match(/^\s*(?:target date|deadline):\s*(\d{4}-\d{2}-\d{2})\s*$/im)?.[1];
  const explicitDescription = source.match(/^\s*description:\s*(.+)$/im)?.[1];
  const lines = source.split(/\n/).map((line) => line.replace(/^\s*[-*#]+\s*/, "").trim())
    .filter((line) => line && !/^(?:(?:project )?(?:title|name|key)|target date|deadline|description):/i.test(line))
    .filter((line) => !/^(?:(?:project )?requirements|project brief|overview):?$/i.test(line));
  const first = lines[0]?.split(/[.!?](?:\s|$)/)[0] ?? "";
  const subject = first.replace(/^(?:we (?:want|need) to |i (?:want|need) to )?(?:build|create|develop)\s+(?:an?\s+)?/i, "");
  const proposedTitle = subject.split(/\s+/).slice(0, 6).join(" ");
  const proposal: Partial<Brief> = {
    name: (explicitTitle ?? (proposedTitle.charAt(0).toUpperCase() + proposedTitle.slice(1))).slice(0, 100),
    objective: lines.join(" ").slice(0, 400),
  };
  if (explicitKey) proposal.key = explicitKey.toUpperCase();
  if (explicitDate) {
    const parsed = new Date(explicitDate);
    if (Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === explicitDate) proposal.targetDate = explicitDate;
  }
  if (explicitDescription) proposal.description = explicitDescription.slice(0, 5000);
  const changes: Partial<Brief> = {};
  const conflicts: Partial<Brief> = {};
  for (const field of Object.keys(proposal) as Array<keyof Brief>) {
    const value = proposal[field];
    if (!value || value === brief[field]) continue;
    if (brief[field].trim()) conflicts[field] = value;
    else changes[field] = value;
  }
  return { changes, conflicts };
}

function useDraftState() {
  const [view, setView] = useState<DraftView>("choices");
  const [assisted, setAssisted] = useState(false);
  const [conversationInputs, setConversationInputs] = useState<string[]>([]);
  const [result, setResult] = useState<ProjectDraftResult>();
  const [plan, setPlan] = useState<PreviewEpic[]>([]);
  const [approved, setApproved] = useState(false);
  const [saved, setSaved] = useState<SavedProjectDraft>();
  const [brief, setBrief] = useState(emptyBrief);
  const [composer, setComposer] = useState("");
  const [turns, setTurns] = useState<DraftTurn[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Partial<Brief>>({});
  const [completed, setCompleted] = useState<CompletedDraft>();
  const nextFile = useRef(0);
  const pendingId = useRef<string>();
  const hasDraft = Object.values(brief).some(Boolean) || !!composer.trim() || !!turns.length || !!attachments.length;
  const reading = attachments.some(({ text, error }) => text === undefined && !error);

  const sources = [
    ...attachments.flatMap(({ name, text }) => text ? [{ source: name, text }] : []),
    { source: "Project brief", text: [brief.objective, brief.description].filter(Boolean).join("\n") },
    { source: "Reggie conversation", text: conversationInputs.join("\n") },
  ].filter(({ text }) => text.trim());
  const requirements = collectPreviewRequirements(sources);
  const acceptedBrief: AcceptedProjectBrief = {
    title: brief.name, brief: brief.objective, description: brief.description,
    attachments: attachments.flatMap(({ name, text }) => text ? [{ source: name, text }] : []),
    conversation: conversationInputs.join("\n"),
  };

  function draftVersion() {
    if (saved) return { id: saved.id, revision: saved.revision };
    pendingId.current ??= window.crypto.randomUUID();
    return { id: pendingId.current, revision: 0 };
  }

  function applySaved(value: SavedProjectDraft, reflectPlan = true) {
    setSaved(value);
    if (!reflectPlan) return;
    setResult(value.result ?? undefined);
    setPlan(value.result?.plan ?? []);
    setApproved(value.reviewed);
  }

  function invalidatePlan() {
    setPlan([]);
    setResult(undefined);
    setApproved(false);
  }

  function edit(field: keyof Brief, value: string) {
    invalidatePlan();
    setBrief((previous) => ({ ...previous, [field]: value }));
  }

  function remove(id: number) {
    invalidatePlan();
    setAttachments((previous) => previous.filter((file) => file.id !== id));
  }

  async function attach(files: FileList | File[]) {
    invalidatePlan();
    for (const file of Array.from(files)) {
      const id = ++nextFile.current;
      setAttachments((previous) => [...previous, { id, name: file.name }]);
      let result: Pick<Attachment, "text" | "error">;
      if (!/\.(txt|md|markdown)$/i.test(file.name)) {
        result = { error: "This preview can read text and Markdown. Export the document as text and attach it again." };
      } else if (file.size > 5 * 1024 * 1024) {
        result = { error: "This file exceeds the 5 MB preview limit." };
      } else {
        try {
          const text = (await file.text()).trim();
          result = text && !text.includes("\0")
            ? { text: text.slice(0, 35000) }
            : { error: "No readable text found. Try another file or paste the requirements." };
        } catch {
          result = { error: "Couldn’t read this file. Remove it and try again." };
        }
      }
      setAttachments((previous) => previous.map((entry) => entry.id === id ? { ...entry, ...result } : entry));
    }
  }

  function reply(prompt: string, message: string) {
    setTurns((previous) => [...previous, { prompt, message }]);
  }

  function dismissSuggestion(field: keyof Brief) {
    setSuggestions(({ [field]: _removed, ...remaining }) => remaining);
  }

  function send(onPlan?: () => void) {
    if (reading) return;
    const prompt = composer.trim();
    const documents = attachments.filter(({ text }) => Boolean(text));
    if (!prompt && !documents.length) {
      reply("", "Describe the project or attach a readable requirements document.");
      return;
    }
    setComposer("");
    if (/^(?:(?:draft|generate|build) (?:the |a )?plan|who should (?:be involved|join the team)|suggest (?:a |the )?team)[.!?]?$/i.test(prompt)) {
      if (onPlan) {
        reply(prompt, "I’ll use the brief and attachments to propose the work and team.");
        onPlan();
      } else {
        reply(prompt, "Expand this conversation to draft a plan.");
      }
      return;
    }
    const titleEdit = prompt.match(/^(?:change|set|rename) (?:the )?(?:(?:project )?title|(?:project )?name) to\s+(.+)$/i);
    if (titleEdit) {
      const title = titleEdit[1].trim().slice(0, 100);
      edit("name", title);
      dismissSuggestion("name");
      reply(prompt, `I’ve updated the project title to “${title}”.`);
      return;
    }
    if (/^(?:what should i include|what is (?:the |my )?current title)\??$/i.test(prompt)) {
      reply(prompt, /^what is/i.test(prompt)
        ? (brief.name ? `Your current project title is “${brief.name}”.` : "Add a project title in the details form.")
        : "Describe what you’re building, who it’s for, and what needs to work. Add exclusions or constraints if you know them.");
      return;
    }

    const inputs = prompt && !conversationInputs.includes(prompt) ? [...conversationInputs, prompt] : conversationInputs;
    setConversationInputs(inputs);
    invalidatePlan();
    const source = [...inputs, ...documents.map(({ text }) => text)].filter(Boolean).join("\n");
    const { changes, conflicts } = proposeProjectBrief(source, brief);
    setBrief((previous) => ({ ...previous, ...changes }));
    setSuggestions(conflicts);
    const keyMissing = !(brief.key || changes.key);
    reply(prompt || `Read ${documents.map(({ name }) => name).join(", ")}`,
      (Object.keys(conflicts).length
        ? "I’ve put conflicting suggestions beside your current values so you can choose what to keep."
        : Object.keys(changes).length
          ? "I’ve updated the brief from what you shared. Keep going here, or ask me to draft the plan when you’re ready."
          : "There’s no new project information to add.") +
      (keyMissing ? " Add a project key in the form before creating the project." : ""));
  }

  function reset() {
    setView("choices");
    setAssisted(false);
    setConversationInputs([]);
    invalidatePlan();
    setBrief(emptyBrief);
    setComposer("");
    setTurns([]);
    setAttachments([]);
    setSuggestions({});
    setSidebarOpen(false);
    setSaved(undefined);
    pendingId.current = undefined;
  }

  function resume(value: SavedProjectDraft) {
    reset();
    const { title, brief: objective, description, attachments, conversation } = value.brief;
    setBrief({ ...emptyBrief, name: title, objective, description });
    setAttachments(attachments.map(({ source: name, text }) => ({ id: ++nextFile.current, name, text })));
    setConversationInputs(conversation ? conversation.split("\n") : []);
    if (conversation) setTurns([{ prompt: conversation, message: "I reopened your saved draft." }]);
    setAssisted(true);
    setView("chat");
    applySaved(value);
  }

  function finish(key: string) {
    setCompleted({ key, turns });
    reset();
  }

  return {
    view, setView, brief, edit, composer, setComposer, turns, setTurns,
    attachments, attach, remove, reading, sidebarOpen, setSidebarOpen,
    suggestions, dismissSuggestion, completed, finish, reset, hasDraft, send,
    assisted, setAssisted, sources, requirements, plan, setPlan, result, setResult, reply, approved, setApproved,
    acceptedBrief, saved, draftVersion, applySaved, resume,
  };
}

const DraftContext = createContext<ReturnType<typeof useDraftState> | null>(null);
export function ProjectDraftProvider({ children }: { children: ReactNode }) {
  return <DraftContext.Provider value={useDraftState()}>{children}</DraftContext.Provider>;
}
export function useProjectDraft() {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error("Project draft requires the workspace shell.");
  return draft;
}

function AttachmentPicker({ compact = false }: { compact?: boolean }) {
  const { attach } = useProjectDraft();
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 rounded px-3 py-2 text-table font-medium text-ink focus-within:ring-2 focus-within:ring-brand ${compact ? "hover:bg-surface-subtle" : "border border-line-strong"}`}>
      <FiPlus size={17} aria-hidden="true" />
      <span className={compact ? "sr-only" : undefined}>Attach requirements</span>
      <input type="file" multiple accept=".txt,.md,.markdown,text/plain,text/markdown" className="sr-only"
        onChange={(event) => {
          if (event.target.files) void attach(event.target.files);
          event.target.value = "";
        }} />
    </label>
  );
}

function AttachmentCards() {
  const { attachments, remove } = useProjectDraft();
  if (!attachments.length) return null;
  return (
    <ul className="flex max-h-40 flex-wrap items-start gap-2 overflow-y-auto" aria-label="Requirements attachments">
      {attachments.map((file) => (
        <li key={file.id} className="group relative w-44 max-w-full rounded-lg border border-line bg-surface-subtle p-2 text-table">
          <div className="flex min-w-0 items-center gap-2 pr-5">
            <span className="shrink-0 rounded bg-brand-tint p-2 text-brand"><FiFileText aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="truncate font-medium" title={file.name}>{file.name}</p>
              {file.text !== undefined && <p className="text-meta text-muted">Document</p>}
              {!file.error && file.text === undefined && <p role="status" className="text-meta text-muted">Reading…</p>}
            </div>
          </div>
          <button type="button" onClick={() => remove(file.id)} aria-label={`Remove ${file.name}`}
            className="absolute right-1 top-1 rounded p-1 text-muted hover:bg-surface hover:text-ink">
            <FiX size={14} aria-hidden="true" />
          </button>
          {file.error ? <p role="alert" className="mt-1 text-meta text-danger">{file.error}</p>
            : file.text !== undefined && <details className="mt-1 text-meta text-muted">
              <summary className="cursor-pointer">Read document</summary>
              <p className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words">{file.text}</p>
            </details>}
        </li>
      ))}
    </ul>
  );
}

export function DraftAttachments() {
  return <div className="space-y-2"><AttachmentPicker /><AttachmentCards /></div>;
}

export function DraftConversation({ expanded, composerRef, capabilities, onPlan }: {
  expanded?: boolean;
  composerRef?: RefObject<HTMLTextAreaElement>;
  capabilities?: ReactNode;
  onPlan?: () => void;
}) {
  const draft = useProjectDraft();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [draft.turns.length]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div role="log" aria-label="Project draft conversation" className="space-y-3 text-body">
          {!draft.turns.length && <p className="text-muted">Tell me about your project or share a requirements document.</p>}
          {draft.turns.map(({ prompt, message }, index) => (
            <div key={index} className="space-y-2 break-words">
              {prompt && <p className="ml-6 whitespace-pre-wrap rounded-lg bg-brand-tint px-3 py-2">{prompt}</p>}
              <p className="mr-3 rounded-lg border border-line bg-surface-subtle px-3 py-2">{message}</p>
            </div>
          ))}
        </div>
        {capabilities}
        <div ref={end} />
      </div>
      <div className="p-4 sm:p-6">
        <form className="space-y-2 rounded-xl border border-line-strong bg-surface p-3 focus-within:border-brand"
          onSubmit={(event) => { event.preventDefault(); draft.send(onPlan); }}>
          <AttachmentCards />
          <textarea ref={composerRef} aria-label="Describe the project" rows={expanded ? 4 : 2} value={draft.composer}
            maxLength={10000} onChange={(event) => draft.setComposer(event.target.value)}
            className="w-full resize-y rounded bg-surface px-2 py-2 text-body text-ink"
            placeholder="Describe the outcome, must-haves, or constraints…" />
          <div className="flex items-center gap-2">
            <AttachmentPicker compact />
            <span className="flex-1 text-meta text-muted">{draft.reading ? "Reading attachments…" : "Text and Markdown"}</span>
            <button type="submit" aria-label="Send to Reggie"
              disabled={draft.reading || (!draft.composer.trim() && !draft.attachments.some(({ text }) => text))}
              className="rounded-full bg-brand p-2.5 text-brand-on disabled:opacity-50">
              <FiArrowUp size={17} aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DraftSuggestions() {
  const { brief, suggestions, edit, dismissSuggestion } = useProjectDraft();
  return <>{Object.entries(suggestions).map(([field, value]) => {
    const key = field as keyof Brief;
    return (
      <div key={field} className="space-y-2 rounded border border-line bg-surface-subtle p-3 text-table">
        <p className="font-semibold">Suggested {fieldLabels[key].toLowerCase()}</p>
        <p className="break-words text-muted">Current: {brief[key]}</p>
        <p className="break-words">Suggested: {value}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded bg-brand px-3 py-1.5 text-brand-on"
            onClick={() => { edit(key, value); dismissSuggestion(key); }}>Apply</button>
          <button type="button" className="rounded border border-line-strong px-3 py-1.5"
            onClick={() => dismissSuggestion(key)}>Keep current</button>
        </div>
      </div>
    );
  })}</>;
}
