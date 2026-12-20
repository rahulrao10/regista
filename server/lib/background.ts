const requestContextKey = Symbol.for("@vercel/request-context");
type RuntimeGlobals = typeof globalThis & {
  [requestContextKey]?: { get(): { waitUntil?: (job: Promise<void>) => void } | undefined };
};

export async function keepJobAlive(job: Promise<void>): Promise<void> {
  if (process.env.VERCEL !== "1") return;

  // Use the same invocation context as @vercel/functions, with an awaited fallback.
  const context = (globalThis as RuntimeGlobals)[requestContextKey]?.get();
  if (context?.waitUntil) context.waitUntil(job);
  else await job;
}
