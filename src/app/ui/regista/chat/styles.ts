export const primaryButton = "inline-flex items-center justify-center gap-2 rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50";
export const secondaryButton = "inline-flex items-center justify-center gap-2 rounded border border-line-strong bg-surface px-4 py-2 text-body font-medium text-ink hover:bg-surface-subtle disabled:opacity-50";
export const field = "w-full min-w-0 rounded border border-line-strong bg-surface px-3 py-2 text-body text-ink";
export const card = "overflow-hidden rounded-lg border border-line bg-surface";
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
