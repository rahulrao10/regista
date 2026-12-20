import { useEffect, useRef, useState } from "react";
import cx from "classix";
import { FiAlertCircle, FiCheck, FiChevronRight, FiSlash } from "react-icons/fi";
import type { ActivityPart, ConversationMessage } from "@shared/contracts";
import animation from "./thinking.json";

/** The same small work graph as the animation, for reduced motion and while the player loads. */
function StillGraph() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full">
      <path d="M60 32 87.7 80 32.3 80Z" fill="none" strokeWidth="5" strokeLinejoin="round" className="stroke-brand opacity-40" />
      {[[60, 32], [87.7, 80], [32.3, 80]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="12" className="fill-brand" />)}
    </svg>
  );
}

export function ThinkingAnimation() {
  const container = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let active = true;
    let stop: (() => void) | undefined;
    import("lottie-web/build/player/lottie_light").then(({ default: lottie }) => {
      if (!active || !container.current) return;
      const player = lottie.loadAnimation({
        container: container.current, renderer: "svg", loop: true, autoplay: true,
        // The player edits its data, so each one gets a copy.
        animationData: JSON.parse(JSON.stringify(animation)),
      });
      stop = () => player.destroy();
      setPlaying(true);
    }).catch(() => undefined);
    return () => {
      active = false;
      stop?.();
    };
  }, []);

  return (
    <span aria-hidden="true" data-testid="thinking-animation" data-playing={playing} className="relative block h-8 w-8 shrink-0">
      {!playing && <StillGraph />}
      {/* Colors come from the theme tokens, not from the file. */}
      <span ref={container} className="absolute inset-0 [&_.links_path]:stroke-brand [&_.tasks_path]:fill-brand" />
    </span>
  );
}

function StepIcon({ status }: { status: ActivityPart["status"] }) {
  if (status === "DONE") return <FiCheck size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />;
  if (status === "FAILED") return <FiAlertCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />;
  if (status === "STOPPED") return <FiSlash size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />;
  return <span aria-hidden="true" className="mx-[3px] mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-brand" />;
}

const STEP_STATUS = { DONE: "Done", FAILED: "Failed", STOPPED: "Stopped", RUNNING: "In progress" } as const;

function StepList({ steps }: { steps: ActivityPart[] }) {
  return (
    <ol className="space-y-1.5">
      {steps.map(({ id, title, status }) => (
        <li key={id} className="flex gap-2 text-table text-muted">
          <StepIcon status={status} />
          <span className={cx("min-w-0 break-words", status === "RUNNING" && "text-ink")}>{title}</span>
          <span className="sr-only">{STEP_STATUS[status]}</span>
        </li>
      ))}
    </ol>
  );
}

function formatSeconds(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

/** Shown where the reply will appear, from the moment a message is sent. */
export function Working({ steps, startedAt }: { steps: ActivityPart[]; startedAt?: string }) {
  const [elapsed, setElapsed] = useState<number>();
  useEffect(() => {
    const start = startedAt ? Date.parse(startedAt) : Date.now();
    const tick = () => setElapsed(Date.now() - start);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  const current = steps.filter(({ status }) => status === "RUNNING").pop();
  const title = current?.title ?? "Thinking";

  return (
    <div data-testid="working">
      <div className="flex items-center gap-2.5">
        <ThinkingAnimation />
        <span role="status" className="min-w-0 break-words text-body font-medium text-ink">{title}…</span>
        {elapsed !== undefined && elapsed >= 1000 && <span aria-hidden="true" className="text-meta tabular-nums text-muted">{formatSeconds(elapsed)}</span>}
      </div>
      {steps.length > 0 && <div className="ml-[42px] mt-2"><StepList steps={steps} /></div>}
    </div>
  );
}

/** After the reply, the steps fold away but stay available. */
export function CompletedSteps({ steps, message }: { steps: ActivityPart[]; message: ConversationMessage }) {
  const [open, setOpen] = useState(false);
  if (!steps.length) return null;
  const done = steps.filter(({ status }) => status === "DONE").length;
  const time = message.endedAt ? ` · ${formatSeconds(Date.parse(message.endedAt) - Date.parse(message.createdAt))}` : "";
  const label = done === steps.length ? `Completed ${done} ${done === 1 ? "step" : "steps"}` : `Completed ${done} of ${steps.length} steps`;
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-meta tabular-nums text-muted hover:text-ink">
        <FiChevronRight size={13} aria-hidden="true" className={cx("transition-transform", open && "rotate-90")} />
        {label}{time}
      </button>
      {open && <div className="ml-1 mt-2 border-l border-line pl-3"><StepList steps={steps} /></div>}
    </div>
  );
}
