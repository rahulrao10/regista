import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useFetcher, useParams } from "@remix-run/react";
import cx from "classix";
import type { User } from "@shared/contracts";
import type { PreviewData } from "@app/routes/w.$workspaceKey/people/$userId.preview";
import { LocalTime } from "./local-time";
import { MemberAvatar, RolePill } from "./primitives";
import { Skeleton } from "./skeleton";

export type LinkedPerson = Pick<User, "id" | "name" | "initials" | "avatarColor" | "avatarUrl">;

export const profilePath = (workspaceKey: string, userId: string) => `/w/${workspaceKey}/people/${encodeURIComponent(userId)}`;

const CARD_WIDTH = 264;
const EDGE = 8;

/** Only one preview is open at a time. */
let closeOpenPreview: (() => void) | null = null;

/** A name that opens the profile, beside an avatar that previews it. Don't put it inside a link or button. */
export function MemberLink({ person, label, size = "xs", className, nameClassName, insideDraggable = false }: {
  person: LinkedPerson;
  /** Shown instead of the full name where space is short. */
  label?: string;
  size?: "xs" | "sm" | "md";
  className?: string;
  nameClassName?: string;
  /** Stops a drag that starts here from moving the card around it. */
  insideDraggable?: boolean;
}) {
  const { workspaceKey = "" } = useParams();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>();
  const restoringFocus = useRef(false);
  const cardId = useId();

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(false);
  }, []);
  const show = () => {
    window.clearTimeout(timer.current);
    if (closeOpenPreview !== hide) closeOpenPreview?.();
    closeOpenPreview = hide;
    setOpen(true);
  };
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (closeOpenPreview === hide) closeOpenPreview = null;
  }, [hide]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Focus goes back to the avatar, unless the preview was only hovered.
      if (wrapper.current?.contains(document.activeElement)) {
        restoringFocus.current = true;
        trigger.current?.focus();
        restoringFocus.current = false;
      }
      hide();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) hide();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, hide]);

  return (
    <span
      ref={wrapper}
      data-member=""
      draggable={insideDraggable || undefined}
      onDragStart={insideDraggable ? (event) => { event.preventDefault(); event.stopPropagation(); } : undefined}
      onPointerEnter={() => { if (open) window.clearTimeout(timer.current); }}
      onPointerLeave={({ pointerType }) => {
        window.clearTimeout(timer.current);
        if (pointerType === "mouse" && open && !wrapper.current?.contains(document.activeElement)) timer.current = window.setTimeout(hide, 200);
      }}
      onBlur={({ relatedTarget }) => { if (relatedTarget && !wrapper.current?.contains(relatedTarget)) hide(); }}
      className={cx("inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle", className)}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={`Preview ${person.name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? cardId : undefined}
        onClick={show}
        onFocus={({ currentTarget }) => { if (!restoringFocus.current && currentTarget.matches(":focus-visible")) show(); }}
        onPointerEnter={({ pointerType }) => {
          if (pointerType !== "mouse" || open) return;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(show, 300);
        }}
        className="-m-0.5 inline-flex shrink-0 rounded-full p-0.5"
      >
        <MemberAvatar initials={person.initials} name={person.name} color={person.avatarColor} src={person.avatarUrl} size={size} />
      </button>
      {open ? <PreviewCard id={cardId} person={person} workspaceKey={workspaceKey} anchor={trigger} /> : null}
      <Link to={profilePath(workspaceKey, person.id)} data-member-link="" title={label ? person.name : undefined}
        aria-label={label ? person.name : undefined}
        className={cx("truncate hover:text-brand hover:underline", nameClassName ?? "font-medium text-ink")}>
        {label ?? person.name}
      </Link>
    </span>
  );
}

/**
 * Stays beside its trigger in the page, so Tab moves straight into it. Loaded each time it opens,
 * so nothing is left behind after signing out, switching workspace or losing access.
 * Built from spans because names also appear inside paragraphs.
 */
function PreviewCard({ id, person, workspaceKey, anchor }: { id: string; person: LinkedPerson; workspaceKey: string; anchor: React.RefObject<HTMLElement> }) {
  const card = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const { load, data } = useFetcher<PreviewData>();
  const path = profilePath(workspaceKey, person.id);
  useEffect(() => load(`${path}/preview`), [load, path]);

  useLayoutEffect(() => {
    const move = () => {
      const from = anchor.current?.getBoundingClientRect();
      const height = card.current?.offsetHeight ?? 0;
      if (!from) return;
      const below = from.bottom + 6;
      const fits = below + height <= window.innerHeight - EDGE;
      setPlace({
        left: Math.max(EDGE, Math.min(from.left, window.innerWidth - CARD_WIDTH - EDGE)),
        top: fits ? below : Math.max(EDGE, from.top - height - 6),
      });
    };
    move();
    window.addEventListener("scroll", move, true);
    window.addEventListener("resize", move);
    return () => {
      window.removeEventListener("scroll", move, true);
      window.removeEventListener("resize", move);
    };
  }, [anchor, data]);

  const preview = data?.preview;
  const shown = preview ?? person;
  return (
    <span
      ref={card}
      id={id}
      role="dialog"
      aria-label={`${person.name}, preview`}
      aria-busy={!data}
      tabIndex={-1}
      style={{ width: CARD_WIDTH, left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : "hidden" }}
      className="fixed z-40 block cursor-default whitespace-normal rounded-lg border border-line bg-surface p-4 text-left text-table font-normal text-ink shadow-popover outline-none"
    >
      <span className="flex items-center gap-3">
        <MemberAvatar initials={shown.initials} name={shown.name} color={shown.avatarColor} src={preview?.avatarUrl} size="md" />
        <span className="min-w-0">
          <span className="block break-words text-body font-semibold">{shown.name}</span>
          {preview?.jobTitle ? <span className="block break-words text-meta text-muted">{preview.jobTitle}</span> : null}
        </span>
      </span>
      {!data ? (
        <span className="mt-3 block space-y-2"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-3.5 w-40" /></span>
      ) : preview ? (
        <>
          <span className="mt-3 flex flex-wrap items-center gap-2 text-meta text-muted">
            <RolePill role={preview.workspaceRole} />
            {preview.timezone ? <LocalTime timeZone={preview.timezone} /> : null}
          </span>
          {preview.skills.length ? <SkillTags skills={preview.skills} className="mt-3" /> : null}
          <Link to={path} className="mt-3 block rounded border border-line-strong px-3 py-1.5 text-center font-semibold text-ink hover:bg-surface-subtle">View profile</Link>
        </>
      ) : <span className="mt-3 block text-meta text-muted">No more details are available.</span>}
    </span>
  );
}

export function SkillTags({ skills, className }: { skills: string[]; className?: string }) {
  return (
    <span className={cx("flex flex-wrap gap-1.5", className)}>
      {skills.map((skill) => <span key={skill} className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 text-meta text-ink">{skill}</span>)}
    </span>
  );
}
