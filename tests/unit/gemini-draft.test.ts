import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateGeminiJson } from "../../server/lib/gemini";
import { generateGeminiDraft } from "../../server/modules/project-drafts/generate-plan";
import { AcceptedProjectBriefSchema, projectDraftPrompt } from "../../shared/contracts/project-draft";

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

it("requests JSON without a provider schema and validates draft limits in Regista", async () => {
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ questions: ["a", "b", "c", "d", "e"], epics: [] }) }] } }],
  })));
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

  await expect(generateGeminiDraft({ title: "Example", sources: [{ source: "Brief", text: "Example project" }] }, [], "req_test"))
    .rejects.toMatchObject({ status: 502 });

  const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
  expect(body.generationConfig.responseMimeType).toBe("application/json");
  expect(body.generationConfig).not.toHaveProperty("responseJsonSchema");
  expect(log).toHaveBeenCalledWith("[Regista] Gemini draft failed", expect.objectContaining({
    requestId: "req_test", stage: "draft_schema",
  }));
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

it("grounds the generated hierarchy in the accepted brief and its saved sources", async () => {
  const brief = AcceptedProjectBriefSchema.parse({
    title: "Trail Explorer", brief: "Find trails.", description: "",
    attachments: [{ source: "requirements.md", text: "Let visitors filter trails by distance." }],
    conversation: "",
  });
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({
      questions: [], epics: [{ title: "Discovery", stories: [{ title: "Filter trails", sourceIndex: 1,
        tasks: [{ title: "Add a filter", skill: "Frontend", points: 3 }],
      }] }],
    }) }] } }],
  })));

  const result = await generateGeminiDraft(projectDraftPrompt(brief), ["frontend"]);
  expect(result.plan[0].stories[0]).toMatchObject({
    source: "requirements.md", tasks: [{ title: "Add a filter", skill: "frontend", points: 3, assigneeId: null }],
  });
  const request = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
  expect(JSON.parse(request.contents[0].parts[0].text).sources[0]).toEqual({ sourceIndex: 0, content: brief.brief });
});
