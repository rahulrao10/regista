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

type GeminiResponse = {
  error?: { message?: unknown; status?: unknown; details?: Array<{ reason?: unknown; fieldViolations?: Array<{ field?: unknown }> }> };
  promptFeedback?: { blockReason?: unknown };
  candidates?: Array<{ finishReason?: unknown; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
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

/** Call Gemini from the server. Callers validate the JSON against their own contract. */
export async function generateGeminiJson({
  instruction,
  input,
  responseSchema,
  maxOutputTokens = 8192,
}: GeminiJsonRequest): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  if (!key || !model || !/^[a-zA-Z0-9._-]+$/.test(model)) {
    throw new GeminiRequestError("configuration");
  }

  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: AbortSignal.timeout(45000),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: "user", parts: [{ text: input }] }],
        generationConfig: { maxOutputTokens, responseMimeType: "application/json", responseJsonSchema: responseSchema },
      }),
    });
  } catch (error) {
    const cause = error instanceof Error && "cause" in error
      ? error.cause as { code?: unknown } | undefined : undefined;
    throw new GeminiRequestError(error instanceof Error && error.name === "TimeoutError" ? "timeout" : "transport", {
      model, networkCode: statusCode(cause?.code),
    });
  }

  const payload = await response.json().catch(() => null) as GeminiResponse | null;
  if (!response.ok) {
    const upstreamDetails = payload?.error?.details;
    const details = Array.isArray(upstreamDetails) ? upstreamDetails : [];
    const message = payload?.error?.message;
    throw new GeminiRequestError("provider_http", {
      model,
      httpStatus: response.status,
      providerStatus: statusCode(payload?.error?.status),
      providerIssue: typeof message === "string" ? providerIssues.find(([pattern]) => pattern.test(message))?.[1] : undefined,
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
