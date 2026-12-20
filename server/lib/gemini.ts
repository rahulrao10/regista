import { WorkspaceApiError } from "@shared/contracts";

type GeminiJsonRequest = {
  instruction: string;
  input: string;
  responseSchema?: object;
  maxOutputTokens?: number;
};

type Diagnostics = Record<string, string | number | string[] | undefined>;

export class GeminiRequestError extends WorkspaceApiError {
  constructor(stage: string, readonly diagnostics: Diagnostics = {}) {
    const configured = stage !== "configuration";
    super({
      status: configured ? 502 : 503,
      code: "INTERNAL_ERROR",
      message: configured
        ? "Gemini couldn’t return a JSON response. Try again."
        : "Gemini requires GEMINI_API_KEY and GEMINI_MODEL on the server.",
    });
    this.diagnostics = { stage, ...diagnostics };
  }
}

export type GeminiPart = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { id?: string; name: string; args?: unknown };
  functionResponse?: { id?: string; name: string; response: object };
};
export type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };
export type GeminiTool = { name: string; description: string; parametersJsonSchema: object };
export type GeminiUsage = { inputTokens: number; outputTokens: number };

type GeminiResponse = {
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  error?: { message?: unknown; status?: unknown; details?: Array<{ reason?: unknown; retryDelay?: unknown; fieldViolations?: Array<{ field?: unknown }> }> };
  promptFeedback?: { blockReason?: unknown };
  candidates?: Array<{ finishReason?: unknown; content?: { role?: string; parts?: GeminiPart[] } }>;
};

const statusCode = (value: unknown) =>
  typeof value === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(value) ? value : undefined;

// Provider messages can include request data. Use fixed labels for known failures.
const providerIssues = [
  [/api key (?:not valid|is invalid|expired|was reported as leaked)|invalid api key/i, "api_key"],
  [/user location|location is not supported|unsupported (?:country|region)/i, "location"],
  [/billing|paid tier/i, "billing"],
  [/response[_ ]?(?:json[_ ]?)?schema|response_format|schema.{0,40}(?:complex|states|depth|nesting)|too many states/i, "response_schema"],
  [/invalid json payload|unknown name/i, "request_payload"],
] as const;

const TIMEOUT_MS = 45_000;

/** Send one request. Failures carry safe diagnostics, never prompts or provider messages. */
async function callGemini(body: object, signal?: AbortSignal): Promise<{ payload: GeminiResponse; model: string }> {
  const key = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  if (!key || !model || !/^[a-zA-Z0-9._-]+$/.test(model)) {
    throw new GeminiRequestError("configuration");
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) controller.abort();

  let response: Response;
  let payload: GeminiResponse | null;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    });
    payload = await response.json().catch((error) => {
      if (controller.signal.aborted) throw error;
      return null;
    }) as GeminiResponse | null;
  } catch (error) {
    const cause = error instanceof Error && "cause" in error
      ? error.cause as { code?: unknown } | undefined : undefined;
    throw new GeminiRequestError(signal?.aborted ? "canceled" : timedOut ? "timeout" : "transport", {
      model, networkCode: statusCode(cause?.code),
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }

  if (!response.ok) {
    const upstreamDetails = payload?.error?.details;
    const details = Array.isArray(upstreamDetails) ? upstreamDetails : [];
    const message = payload?.error?.message;
    throw new GeminiRequestError("provider_http", {
      model,
      httpStatus: response.status,
      providerStatus: statusCode(payload?.error?.status),
      providerIssue: typeof message === "string" ? providerIssues.find(([pattern]) => pattern.test(message))?.[1] : undefined,
      retryAfterMs: details.map((detail) => /^(\d+(?:\.\d+)?)s$/.exec(String(detail?.retryDelay))?.[1]).filter(Boolean).map((seconds) => Math.ceil(Number(seconds) * 1000))[0],
      providerReasons: details.map((detail) => statusCode(detail?.reason)).filter((reason): reason is string => Boolean(reason)),
      providerFields: details.flatMap((detail) =>
        (Array.isArray(detail?.fieldViolations) ? detail.fieldViolations : []).flatMap((violation) => {
          const field = violation?.field;
          return typeof field === "string" && /^(?:generation_config|generationConfig|system_instruction|systemInstruction|contents)[.[\]a-zA-Z0-9_]{0,140}$/.test(field)
            ? [field] : [];
        })).slice(0, 8),
    });
  }

  if (!payload) throw new GeminiRequestError("response_body", { model });
  return { payload, model };
}

/** Call Gemini from the server. Callers validate the JSON against their own contract. */
export async function generateGeminiJson({
  instruction,
  input,
  responseSchema,
  maxOutputTokens = 8192,
}: GeminiJsonRequest): Promise<unknown> {
  const { payload, model } = await callGemini({
    systemInstruction: { parts: [{ text: instruction }] },
    contents: [{ role: "user", parts: [{ text: input }] }],
    generationConfig: { maxOutputTokens, responseMimeType: "application/json", responseJsonSchema: responseSchema },
  });
  const candidate = payload.candidates?.[0];
  const finishReason = statusCode(candidate?.finishReason);
  const blockReason = statusCode(payload.promptFeedback?.blockReason);
  if (blockReason || (finishReason && finishReason !== "STOP")) {
    throw new GeminiRequestError("generation_stopped", { model, finishReason, blockReason });
  }
  const parts = candidate?.content?.parts;
  const output = Array.isArray(parts)
    ? parts.filter((part) => part && !part.thought).map((part) => part.text ?? "").join("").trim()
    : "";
  if (!output) throw new GeminiRequestError("empty_response", { model, finishReason });
  try {
    return JSON.parse(output) as unknown;
  } catch {
    throw new GeminiRequestError("invalid_json", { model, finishReason });
  }
}

const RETRYABLE_STATUS = new Set([500, 502, 503, 504]);
/** The longest usage-limit wait worth holding a reply for. */
const MAX_RETRY_WAIT_MS = 20_000;

/** How long to wait before one more try, or null when trying again won't help. */
function retryDelay(error: unknown): number | null {
  if (!(error instanceof GeminiRequestError)) return null;
  const { stage, finishReason, httpStatus, retryAfterMs } = error.diagnostics;
  if (httpStatus === 429) return typeof retryAfterMs === "number" && retryAfterMs <= MAX_RETRY_WAIT_MS ? retryAfterMs : null;
  const transient = stage === "transport" || stage === "empty_response" || finishReason === "MALFORMED_FUNCTION_CALL"
    || (typeof httpStatus === "number" && RETRYABLE_STATUS.has(httpStatus));
  return transient ? 600 : null;
}

function pause(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); signal?.removeEventListener("abort", done); resolve(); };
    const timer = setTimeout(done, milliseconds);
    signal?.addEventListener("abort", done, { once: true });
  });
}

/** One step of a conversation: the model either answers or asks for tools. */
export async function generateGeminiTurn({ system, contents, tools, allowTools, signal }: {
  system: string;
  contents: GeminiContent[];
  tools: GeminiTool[];
  allowTools: boolean;
  signal?: AbortSignal;
}): Promise<{ content: GeminiContent; calls: Array<NonNullable<GeminiPart["functionCall"]>>; text: string; model: string; usage: GeminiUsage }> {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    ...(tools.length ? {
      tools: [{ functionDeclarations: tools }],
      toolConfig: { functionCallingConfig: { mode: allowTools ? "AUTO" : "NONE" } },
    } : {}),
    generationConfig: { maxOutputTokens: 16384 },
  };
  for (let attempt = 0; ; attempt++) {
    try {
      const { payload, model } = await callGemini(body, signal);
      const candidate = payload.candidates?.[0];
      const finishReason = statusCode(candidate?.finishReason);
      const blockReason = statusCode(payload.promptFeedback?.blockReason);
      const parts = candidate?.content?.parts;
      if (blockReason || (finishReason && finishReason !== "STOP")) {
        throw new GeminiRequestError("generation_stopped", { model, finishReason, blockReason });
      }
      if (!Array.isArray(parts) || !parts.length) throw new GeminiRequestError("empty_response", { model, finishReason });
      return {
        // Keep the parts exactly as returned: later steps need their thought signatures.
        content: { role: "model", parts },
        calls: parts.flatMap(({ functionCall }) => functionCall ? [functionCall] : []),
        text: parts.filter(({ thought }) => !thought).map(({ text }) => text ?? "").join("").trim(),
        model,
        usage: {
          inputTokens: payload.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: (payload.usageMetadata?.candidatesTokenCount ?? 0) + (payload.usageMetadata?.thoughtsTokenCount ?? 0),
        },
      };
    } catch (error) {
      const delay = retryDelay(error);
      if (attempt > 0 || delay === null || signal?.aborted) throw error;
      await pause(delay, signal);
    }
  }
}
