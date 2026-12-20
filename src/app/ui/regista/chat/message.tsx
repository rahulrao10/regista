import type { AnchorHTMLAttributes, ImgHTMLAttributes, ReactNode } from "react";
import { Link } from "@remix-run/react";
import Markdown from "markdown-to-jsx";
import { FiCheckCircle, FiFileText, FiRotateCcw } from "react-icons/fi";
import type { ActivityPart, CardPart, ConversationMessage } from "@shared/contracts";
import { CompletedSteps, Working } from "./thinking";

/** Only ordinary web links work. Everything else in a reply stays text. */
function SafeLink({ href, children }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  if (href?.startsWith("/") && !href.startsWith("//")) return <Link to={href} className="text-link underline">{children}</Link>;
  if (!href || !/^https?:\/\//i.test(href)) return <>{children}</>;
  return <a href={href} target="_blank" rel="noreferrer noopener" className="text-link underline">{children}</a>;
}
/** A remote image could report what was read, so only its description is shown. */
const ImageText = ({ alt }: ImgHTMLAttributes<HTMLImageElement>) => <>{alt}</>;
const Heading = ({ children }: { children?: ReactNode }) => <p className="font-semibold">{children}</p>;

const headings = Object.fromEntries(["h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => [tag, Heading]));
const markdown = { forceBlock: true, disableParsingRawHTML: true, overrides: { a: SafeLink, img: ImageText, ...headings } };

export function ReplyText({ text }: { text: string }) {
  return (
    <Markdown options={markdown} className="space-y-3 break-words text-[0.9375rem] leading-relaxed text-ink [&_code]:rounded [&_code]:bg-surface-subtle [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-table [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-surface-subtle [&_pre]:p-3 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-line [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc [&_ul]:pl-5">
      {text}
    </Markdown>
  );
}

const texts = (message: ConversationMessage) => message.parts.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n\n");

function UserMessage({ message }: { message: ConversationMessage }) {
  const text = texts(message);
  return (
    <div className="flex flex-col items-end gap-2">
      <span className="sr-only">You said</span>
      {message.parts.map((part) => part.type === "attachment" && (
        <span key={part.sourceId} className="inline-flex max-w-[85%] items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-table text-ink">
          <FiFileText size={15} aria-hidden="true" className="shrink-0 text-brand" />
          <span className="truncate">{part.name}</span>
        </span>
      ))}
      {text && <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-brand-tint px-4 py-2.5 text-[0.9375rem] leading-relaxed text-ink sm:max-w-[75%]">{text}</p>}
      {message.page && <span className="text-meta text-muted">From {message.page}</span>}
    </div>
  );
}

function EventMessage({ message }: { message: ConversationMessage }) {
  return (
    <>
      {message.parts.map((part, index) => part.type === "event" && (
        <div key={index} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-line py-3 text-table text-ink">
          <FiCheckCircle size={16} aria-hidden="true" className="text-success" />
          <span className="font-medium">{part.text}</span>
          {part.links.map(({ label, href }) => <Link key={href} to={href} className="text-link underline">{label}</Link>)}
        </div>
      ))}
    </>
  );
}

type Props = {
  message: ConversationMessage;
  renderCard: (part: CardPart) => ReactNode;
  /** Set on the latest reply only. */
  onRetry?: () => void;
};

/** Reggie's replies have no bubble. Text can grow in place once replies stream. */
export function ChatMessage({ message, renderCard, onRetry }: Props) {
  if (message.role === "user") return <UserMessage message={message} />;
  if (message.role === "event") return <EventMessage message={message} />;
  const steps = message.parts.filter((part): part is ActivityPart => part.type === "activity");
  const cards = message.parts.filter((part): part is CardPart => part.type === "card");
  const text = texts(message);
  const running = message.status === "RUNNING";
  return (
    <div className="space-y-4" aria-busy={running}>
      <span className="sr-only">Reggie</span>
      {running ? <Working steps={steps} startedAt={message.createdAt} /> : <CompletedSteps steps={steps} message={message} />}
      {text && <ReplyText text={text} />}
      {cards.map((part) => <div key={part.id}>{renderCard(part)}</div>)}
      {(message.status === "FAILED" || message.status === "STOPPED") && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body text-muted" role={message.status === "FAILED" ? "alert" : undefined}>
          <span>{message.status === "STOPPED" ? "You stopped this reply." : message.error}</span>
          {onRetry && <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded border border-line-strong px-3 py-1.5 text-table font-medium text-ink hover:bg-surface-subtle">
            <FiRotateCcw size={13} aria-hidden="true" /> Try again
          </button>}
        </div>
      )}
    </div>
  );
}
