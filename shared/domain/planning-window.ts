import type { CapacityWindow } from "../contracts/dto";

type Range = Pick<CapacityWindow, "windowStart" | "windowEnd">;

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** The window in progress or coming up next; otherwise the most recent one. */
export function currentOrNextWindow<T extends Range>(windows: T[], today: string): T | null {
  const sorted = [...windows].sort((a, b) => a.windowStart.localeCompare(b.windowStart) || a.windowEnd.localeCompare(b.windowEnd));
  return sorted.find(({ windowEnd }) => windowEnd >= today) ?? sorted[sorted.length - 1] ?? null;
}

/** Use the team's declared window, or two working weeks from the next Monday. */
export function defaultPlanningWindow(windows: Range[], today: string): { start: string; end: string } {
  const declared = currentOrNextWindow(windows, today);
  if (declared && declared.windowEnd >= today) return { start: declared.windowStart, end: declared.windowEnd };
  const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  const start = addDays(today, weekday === 1 ? 0 : (8 - weekday) % 7);
  return { start, end: addDays(start, 11) };
}

/**
 * Capacity counts only when one declared window covers the whole planning window.
 * Points are never scaled by day (spec 04, section 5).
 */
export function windowCovering<T extends Range>(windows: T[], start: string, end: string): T | null {
  return windows
    .filter(({ windowStart, windowEnd }) => windowStart <= start && windowEnd >= end)
    .sort((a, b) => b.windowStart.localeCompare(a.windowStart) || a.windowEnd.localeCompare(b.windowEnd))[0] ?? null;
}
