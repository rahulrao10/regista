import React, { useEffect, useState } from "react";
import cx from "classix";

/**
 * Prevents skeleton flash on fast (<120ms) local/cached transitions while
 * immediately surfacing skeletons on genuine network/DB latency.
 */
export function useDelayedLoading(active: boolean, delayMs = 120): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);

  return active && visible;
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("regista-skeleton block rounded", className)}
    />
  );
}

export function SkeletonAvatar({
  size = "sm",
  className,
}: {
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const dims =
    size === "xs"
      ? "h-5 w-5"
      : size === "md"
        ? "h-8 w-8"
        : "h-6 w-6";
  return (
    <span
      aria-hidden="true"
      className={cx("regista-skeleton inline-block shrink-0 rounded-full", dims, className)}
    />
  );
}

export function SkeletonText({
  lines = 2,
  widths,
  className,
}: {
  lines?: number;
  widths?: string[];
  className?: string;
}) {
  const defaults = ["w-full", "w-5/6", "w-2/3", "w-3/4"];
  return (
    <div aria-hidden="true" className={cx("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={cx(
            "h-3.5",
            widths?.[idx] ?? defaults[idx % defaults.length]
          )}
        />
      ))}
    </div>
  );
}

export function SkeletonRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={cx("relative", className)}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
