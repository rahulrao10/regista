```markdown
# Gemini API Documentation (JavaScript / Node.js)

Complete reference for integrating the Gemini API in JavaScript using the official **`@google/genai`** SDK.

---

## 1. Prerequisites & Installation

- **Node.js:** Version 18+ recommended (supports ESM `import` and CommonJS `require`).
- **API Key:** Generate from Google AI Studio.

Install the SDK:

```bash
npm install @google/genai

```

Set your API key as an environment variable:

```bash
export GEMINI_API_KEY="YOUR_API_KEY"

```

---

## 2. Client Initialization

`GoogleGenAI` reads `process.env.GEMINI_API_KEY` automatically.

```javascript
import { GoogleGenAI } from "@google/genai";

// Recommended: reads GEMINI_API_KEY from environment
const ai = new GoogleGenAI();

// Alternative: explicit key (do not hardcode in production)
// const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

```

---

## 3. Basic Text Generation

```javascript
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI();

async function generateText() {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: "Explain how REST APIs work in 3 concise bullet points.",
  });

  console.log(response.text);
}

generateText();

```

---

## 4. Streaming Responses

Use `generateContentStream` for low-latency UI streaming:

```javascript
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI();

async function streamText() {
  const responseStream = await ai.models.generateContentStream({
    model: "gemini-2.5-flash",
    contents: "Write a short poem about debugging code at midnight.",
  });

  for await (const chunk of responseStream) {
    process.stdout.write(chunk.text);
  }
}

streamText();

```

---

## 5. System Instructions & Generation Config

Control behavior, tone, determinism, and output length via `config`:

```javascript
const response = await ai.models.generateContent({
  model: "gemini-2.5-flash",
  contents: "What is the time complexity of quicksort?",
  config: {
    systemInstruction: "You are a senior software engineer. Keep answers crisp and direct.",
    temperature: 0.2,
    maxOutputTokens: 300,
  },
});

console.log(response.text);

```

---

## 6. Multi-Turn Chat Conversations

Use `ai.chats.create()` to let the SDK manage conversation history:

```javascript
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI();

async function runChat() {
  const chat = ai.chats.create({
    model: "gemini-2.5-flash",
    config: {
      systemInstruction: "You are a helpful JavaScript tutor.",
    },
  });

  const turn1 = await chat.sendMessage({ message: "What is a closure?" });
  console.log("Turn 1:", turn1.text);

  const turn2 = await chat.sendMessage({ message: "Give me a 5-line example." });
  console.log("Turn 2:", turn2.text);
}

runChat();

```

---

## 7. Structured Output (JSON Schema)

Enforce valid JSON matching a strict schema using `responseMimeType` and `responseSchema`:

```javascript
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI();

async function getStructuredOutput() {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: "List 3 popular frontend frameworks with their primary use case.",
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            useCase: { type: Type.STRING },
          },
          required: ["name", "useCase"],
        },
      },
    },
  });

  const parsed = JSON.parse(response.text);
  console.log(parsed);
}

getStructuredOutput();

```

---

## 8. Function Calling (Tools)

Full round-trip pattern: declare the tool, capture the model's `functionCall`, execute it, and return the `functionResponse` while preserving the model's exact `parts` array (required for models that emit metadata such as `thoughtSignature`).

```javascript
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI();

const weatherTool = {
  functionDeclarations: [
    {
      name: "getWeather",
      description: "Get the current weather for a given city.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          city: { type: Type.STRING, description: "City name, e.g., Kolkata" },
        },
        required: ["city"],
      },
    },
  ],
};

function getWeather({ city }) {
  return { city, tempC: 26, condition: "Clear" };
}

async function runToolFlow() {
  const contents = [
    { role: "user", parts: [{ text: "What is the weather in Kolkata right now?" }] },
  ];

  // Step 1: Model requests a tool call
  const firstResponse = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents,
    config: { tools: [weatherTool] },
  });

  const modelContent = firstResponse.candidates?.[0]?.content;
  if (!modelContent) return;

  // Preserve the exact model content/parts (including any thoughtSignature)
  contents.push(modelContent);

  // Step 2: Execute requested function(s) and append functionResponse
  const functionCalls = firstResponse.functionCalls ?? [];
  if (functionCalls.length > 0) {
    const call = functionCalls[0];
    const result = getWeather(call.args);

    contents.push({
      role: "user",
      parts: [
        {
          functionResponse: {
            name: call.name,
            response: result,
          },
        },
      ],
    });

    // Step 3: Send tool result back to get the final natural-language answer
    const finalResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: { tools: [weatherTool] },
    });

    console.log(finalResponse.text);
  }
}

runToolFlow();

```

---

## 9. Multimodal Input (Inline Base64)

Send smaller images or PDFs inline as base64:

```javascript
import { GoogleGenAI } from "@google/genai";
import fs from "node:fs";

const ai = new GoogleGenAI();

async function analyzeImage() {
  const imageBase64 = fs.readFileSync("./sample.jpg").toString("base64");

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        inlineData: {
          mimeType: "image/jpeg",
          data: imageBase64,
        },
      },
      "Describe what is in this image concisely.",
    ],
  });

  console.log(response.text);
}

analyzeImage();

```

---

## 10. Error Handling & Debugging

Wrap calls in `try / catch` and log the HTTP status and raw error message—especially when diagnosing `400 INVALID_ARGUMENT` or `429 RESOURCE_EXHAUSTED`:

```javascript
try {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: "Hello!",
  });
  console.log(response.text);
} catch (err) {
  console.error("Status:", err.status);
  console.error("Message:", err.message);
  console.error("Details:", err.errorDetails ?? null);
}

```

---

## 11. Production & Security Checklist

* **Keep API keys server-side:** Never expose `GEMINI_API_KEY` in browser/client-side bundles. Proxy requests through Node.js, Express, Next.js API routes, or serverless functions.
* **Preserve full turn payloads:** In multi-turn tool-calling loops, push the exact `candidate.content` returned by the API back into `contents` so metadata fields (e.g., `thoughtSignature`) are never stripped.
* **Validate schemas before sending:** Ensure `responseSchema` and `tools[].functionDeclarations[].parameters` use supported OpenAPI/JSON Schema types via the SDK's `Type` enum.
* **Use current model IDs:** Verify model identifiers (such as `gemini-2.5-flash` or `gemini-2.5-pro`) against Google AI Studio for your project region.

```

```