import { expect, it, vi } from "vitest";
import { keepJobAlive } from "../../server/lib/background";

it("registers Reggie work with the Vercel invocation and waits if the context is missing", async () => {
  const previous = process.env.VERCEL;
  process.env.VERCEL = "1";
  const context = Symbol.for("@vercel/request-context");
  const globals = globalThis as typeof globalThis & Record<symbol, unknown>;
  const originalContext = globals[context];
  const waitUntil = vi.fn();
  try {
    globals[context] = { get: () => ({ waitUntil }) };
    let finish!: () => void;
    const job = new Promise<void>((resolve) => { finish = resolve; });
    await keepJobAlive(job);
    expect(waitUntil).toHaveBeenCalledWith(job);

    delete globals[context];
    let finished = false;
    const fallback = keepJobAlive(job).then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    finish();
    await fallback;
  } finally {
    if (originalContext === undefined) delete globals[context];
    else globals[context] = originalContext;
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  }
});
