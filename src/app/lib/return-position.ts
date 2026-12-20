import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { useLocation, useNavigation, useNavigationType } from "@remix-run/react";

/** React warns about layout effects while rendering on the server, where neither kind runs. */
const useBrowserLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

type Position = { top: number; sideways: number[]; focus: { key: string; index: number } | null };

/** By history entry, for this tab only. */
const positions = new Map<string, Position>();

const SIDEWAYS = "[data-keep-scroll]";
const FOCUSABLE = "a[href], button, input, select, textarea";
const describe = (element: Element) =>
  [element.tagName, element.getAttribute("href") ?? element.id, element.getAttribute("aria-label") ?? element.textContent].join("|");

function read(main: HTMLElement): Position {
  let active = main.contains(document.activeElement) ? document.activeElement : null;
  // A preview is gone by the time someone comes back, so its name stands in for it.
  active = active?.closest("[data-member]")?.querySelector("[data-member-link]") ?? active;
  const key = active?.matches(FOCUSABLE) ? describe(active) : null;
  const same = key ? [...main.querySelectorAll(FOCUSABLE)].filter((element) => describe(element) === key) : [];
  return {
    top: main.scrollTop,
    sideways: [...main.querySelectorAll(SIDEWAYS)].map(({ scrollLeft }) => scrollLeft),
    focus: key && active ? { key, index: same.indexOf(active) } : null,
  };
}

function restore(main: HTMLElement, { top, sideways, focus }: Position) {
  if (focus) {
    const same = [...main.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => describe(element) === focus.key);
    (same[focus.index] ?? same[0])?.focus({ preventScroll: true });
  }
  main.querySelectorAll(SIDEWAYS).forEach((element, index) => { element.scrollLeft = sideways[index] ?? 0; });
  main.scrollTop = top;
}

/** The page scrolls inside `main`, which the browser doesn't restore. Back returns to the same scroll position and focus. */
export function useReturnPosition(main: RefObject<HTMLElement>) {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const leaving = useNavigation().state !== "idle";
  const shown = useRef({ key, pathname });

  // Read as soon as a navigation starts, before a loading placeholder takes the page's place.
  useBrowserLayoutEffect(() => {
    if (leaving && main.current) positions.set(shown.current.key, read(main.current));
  }, [leaving, main]);

  useBrowserLayoutEffect(() => {
    const previous = shown.current;
    shown.current = { key, pathname };
    if (!main.current || previous.key === key) return;
    const saved = type === "POP" ? positions.get(key) : undefined;
    if (saved) restore(main.current, saved);
    else if (previous.pathname !== pathname) main.current.scrollTop = 0;
  }, [key, pathname, type, main]);
}
