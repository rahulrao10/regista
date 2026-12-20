import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateGeminiJson, generateGeminiTurn } from "../../server/lib/gemini";

const previousKey = process.env.GEMINI_API_KEY;
const previousModel = process.env.GEMINI_MODEL;

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
});

afterEach(() => {
  if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = previousKey;
  if (previousModel === undefined) delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL = previousModel;
  vi.restoreAllMocks();
});

it("classifies a Gemini 400 with empty details without including upstream text", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
    error: { status: "INVALID_ARGUMENT", message: "Response schema is too complex: sensitive value" },
  }), { status: 400 }));

  const failure = await generateGeminiJson({ instruction: "Example", input: "Example", responseSchema: {} })
    .catch((error) => error);
  expect(failure).toMatchObject({ diagnostics: {
    stage: "provider_http", httpStatus: 400, providerIssue: "response_schema", providerReasons: [], providerFields: [],
  } });
  expect(JSON.stringify(failure)).not.toContain("sensitive value");
});

const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const turn = { system: "Rules", contents: [{ role: "user" as const, parts: [{ text: "Hi" }] }], tools: [{ name: "look", description: "Look", parametersJsonSchema: {} }], allowTools: true };

it("returns tool calls with the provider's parts unchanged", async () => {
  const parts = [{ functionCall: { id: "1", name: "look", args: {} }, thoughtSignature: "signature" }];
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ candidates: [{ finishReason: "STOP", content: { role: "model", parts } }] }));
  const result = await generateGeminiTurn(turn);
  expect(result.calls).toEqual([parts[0].functionCall]);
  expect(result.content.parts).toEqual(parts);
});

it("retries a busy provider once, and never retries a rejected request", async () => {
  const fetchMock = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(reply({ error: { status: "UNAVAILABLE" } }, 503))
    .mockResolvedValueOnce(reply({ candidates: [{ content: { parts: [{ text: "Hello" }] } }] }));
  expect((await generateGeminiTurn(turn)).text).toBe("Hello");
  expect(fetchMock).toHaveBeenCalledTimes(2);

  fetchMock.mockReset().mockResolvedValue(reply({ error: { status: "INVALID_ARGUMENT" } }, 400));
  await expect(generateGeminiTurn(turn)).rejects.toMatchObject({ diagnostics: { httpStatus: 400 } });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("waits out a short usage limit, but not a long one", async () => {
  const limited = (retryDelay: string) => reply({ error: { status: "RESOURCE_EXHAUSTED", details: [{ retryDelay }] } }, 429);
  const fetchMock = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(limited("0.05s"))
    .mockResolvedValueOnce(reply({ candidates: [{ content: { parts: [{ text: "Hello" }] } }] }));
  expect((await generateGeminiTurn(turn)).text).toBe("Hello");
  fetchMock.mockReset().mockResolvedValue(limited("3600s"));
  await expect(generateGeminiTurn(turn)).rejects.toMatchObject({ diagnostics: { httpStatus: 429 } });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("stops waiting when the turn is canceled", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  }));
  const controller = new AbortController();
  const pending = generateGeminiTurn({ ...turn, signal: controller.signal });
  controller.abort();
  await expect(pending).rejects.toMatchObject({ diagnostics: { stage: "canceled" } });
});
