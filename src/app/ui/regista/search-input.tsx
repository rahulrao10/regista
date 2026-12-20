import React, { useEffect, useRef, useState } from "react";

/** Typing stays instant; the address and the results follow after a short pause. */
export function SearchInput({ q, label, placeholder, onChange }: { q: string; label: string; placeholder: string; onChange: (value: string) => void }) {
  const [value, setValue] = useState(q);
  const timer = useRef<number>();
  const sent = useRef(q);
  // Other filters may change during the pause, so the newest handler is used.
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    // Changed from outside, for example by Clear filters or Back.
    if (q !== sent.current) {
      window.clearTimeout(timer.current);
      sent.current = q;
      setValue(q);
    }
  }, [q]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <input
      type="search"
      value={value}
      aria-label={label}
      onChange={({ target }) => {
        setValue(target.value);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          sent.current = target.value.trim();
          latest.current(sent.current);
        }, 250);
      }}
      placeholder={placeholder}
      className="h-10 w-full rounded border border-line-strong bg-surface px-3 sm:max-w-xs text-body text-ink placeholder:text-muted"
    />
  );
}
