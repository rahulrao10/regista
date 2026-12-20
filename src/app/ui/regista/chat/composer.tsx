import { useEffect, useRef, useState, type FormEvent } from "react";
import cx from "classix";
import { FiArrowUp, FiFileText, FiPaperclip, FiSquare, FiX } from "react-icons/fi";
import { CONVERSATION_LIMITS, type SendMessageInput } from "@shared/contracts";
import { newMessage } from "./use-conversation";

type Props = {
  onSend: (message: SendMessageInput) => Promise<unknown>;
  onStop?: () => void;
  running?: boolean;
  disabled?: boolean;
  placeholder: string;
  autoFocus?: boolean;
  rows?: number;
};
type Attachment = SendMessageInput["attachments"][number];

async function readFile(file: File): Promise<Attachment | string> {
  if (!/\.(txt|md|markdown|csv|json)$/i.test(file.name) && !file.type.startsWith("text/")) return `${file.name} isn't a text file.`;
  const text = (await file.text().catch(() => "")).trim();
  if (!text || text.includes("\0")) return `${file.name} has no text Reggie can read.`;
  if (text.length > CONVERSATION_LIMITS.attachment) return `${file.name} is over 35,000 characters. Split it into smaller files.`;
  return { name: file.name.slice(0, 200), text };
}

export function Composer({ onSend, onStop, running, disabled, placeholder, autoFocus, rows = 1 }: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  // Kept after a failure, so resending the same content can't save it twice.
  const unsent = useRef<SendMessageInput>();
  const tooLong = text.length > CONVERSATION_LIMITS.message;
  const canSend = !disabled && !sending && !running && !tooLong && Boolean(text.trim() || files.length);

  useEffect(() => {
    const element = input.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 220)}px`;
  }, [text]);

  async function attach(list: FileList) {
    const results = await Promise.all([...Array.from(list)].map(readFile));
    const added = results.filter((result): result is Attachment => typeof result !== "string");
    const problems = results.filter((result): result is string => typeof result === "string");
    const next = [...files.filter(({ name }) => !added.some((file) => file.name === name)), ...added];
    if (next.length > CONVERSATION_LIMITS.attachments) problems.push(`Attach up to ${CONVERSATION_LIMITS.attachments} files at a time.`);
    setFiles(next.slice(0, CONVERSATION_LIMITS.attachments));
    setError(problems.join(" ") || undefined);
    input.current?.focus();
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    const draft = { text: text.trim(), files };
    const previous = unsent.current;
    const message = previous && previous.text === draft.text && previous.attachments === files ? previous : newMessage(draft.text, files);
    unsent.current = message;
    setSending(true);
    setError(undefined);
    setText("");
    setFiles([]);
    try {
      await onSend(message);
      unsent.current = undefined;
    } catch (failure) {
      setText((current) => current || draft.text);
      setFiles((current) => current.length ? current : draft.files);
      setError((failure as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Message Reggie"
      onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setDragging(false);
        void attach(event.dataTransfer.files);
      }}>
      {(error || tooLong) && <p role="alert" className="mb-2 text-table text-danger">{tooLong ? "Keep each message under 10,000 characters, or attach a file." : error}</p>}
      <div className={cx("rounded-xl border bg-surface shadow-sm focus-within:border-brand focus-within:ring-1 focus-within:ring-brand", dragging ? "border-brand bg-brand-tint" : "border-line-strong")}>
        {files.length > 0 && (
          <ul aria-label="Attached files" className="flex flex-wrap gap-2 px-3 pt-3">
            {files.map(({ name }) => (
              <li key={name} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-surface-subtle py-1 pl-2.5 pr-1 text-table text-ink">
                <FiFileText size={14} aria-hidden="true" className="shrink-0 text-brand" />
                <span className="truncate">{name}</span>
                <button type="button" aria-label={`Remove ${name}`} onClick={() => setFiles(files.filter((file) => file.name !== name))} className="rounded p-1.5 text-muted hover:bg-surface-hover hover:text-ink">
                  <FiX size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea ref={input} rows={rows} value={text} disabled={disabled} autoFocus={autoFocus}
          aria-label="Message Reggie" placeholder={dragging ? "Drop files to attach them" : placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void submit();
          }}
          className="block max-h-[220px] w-full resize-none bg-transparent px-4 pt-3 text-[0.9375rem] leading-relaxed text-ink outline-none placeholder:text-muted focus-visible:outline-none" />
        <div className="flex items-center justify-between gap-2 p-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-2 text-table text-muted focus-within:ring-2 focus-within:ring-focus hover:bg-surface-subtle hover:text-ink">
            <FiPaperclip size={16} aria-hidden="true" /> Attach
            <input type="file" multiple disabled={disabled} accept=".txt,.md,.markdown,.csv,.json,text/plain,text/markdown" className="sr-only" aria-label="Attach files"
              onChange={(event) => {
                if (event.target.files?.length) void attach(event.target.files);
                event.target.value = "";
              }} />
          </label>
          {running && onStop ? (
            <button type="button" onClick={onStop} aria-label="Stop reply" className="rounded-lg bg-ink p-2.5 text-canvas hover:opacity-90">
              <FiSquare size={16} aria-hidden="true" className="fill-current" />
            </button>
          ) : (
            <button type="submit" disabled={!canSend} aria-label="Send message" className="rounded-lg bg-brand p-2.5 text-brand-on hover:bg-brand-hover disabled:opacity-40">
              <FiArrowUp size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
