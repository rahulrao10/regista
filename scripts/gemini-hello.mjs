import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const key = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL?.trim();

try {
  if (!key || !model) throw new Error("Set GEMINI_API_KEY and GEMINI_MODEL in Regista's .env file.");

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: "Hi! How are you, what are your capabilities?" }] }] }),
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = result?.error;
    const reasons = error?.details?.map(({ reason }) => reason).filter(Boolean) ?? [];
    throw new Error([`HTTP ${response.status}`, error?.status, ...reasons, error?.message].filter(Boolean).join(" | "));
  }

  const reply = result?.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text).join("").trim();
  if (!reply) throw new Error("Gemini returned no text.");
  console.log(reply);
} catch (error) {
  const message = [error.message, error.cause?.code].filter(Boolean).join(" | ");
  console.error(key ? message.replaceAll(key, "[redacted]") : message);
  process.exitCode = 1;
}
