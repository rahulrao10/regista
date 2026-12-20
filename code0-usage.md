# Regista | CodeZero usage and engineering review

[Regista repository](https://github.com/rahulrao10/regista) · Developer tooling · VS Code on Windows

CodeZero supported repository discovery, business-rule review and test planning. Three requests returned responses. Two ended in provider errors. The test-generation attempt produced draft snippets, but no new passing tests or coverage increase were established.

| Activity | Outcome | Engineering decision |
| --- | --- | --- |
| 01 · Directory mapping | Request rejected | No architecture conclusions drawn |
| 02 · Workspace inspection | Completed | Corrected the description of plan generation |
| 03 · Task hierarchy and workload | Response received | Treat the review as guidance, not proof of correctness |
| 04 · Workflow coverage | Response received | Require a distinct missing assertion before adding a test |
| 05 · Vitest generation | Write rejected | Do not adopt the unverified snippets |

Activities are grouped by engineering topic. The directory request occurred after the test-generation failure. Prompts are reproduced below with line wrapping normalized.

## Environment and controls

The Frigga CodeZero extension ran in **Asks First** mode with OpenRouter’s free tier. The initial selection, Google Gemma 4 26B A4B, was busy; the session fell back to LiquidAI LFM3-1.7B. The directory error screenshot also shows LFM3-1.7B. The model for every individual request was not recorded.

Initial setup included a Copilot HTTP 403 response and repeated tool-selection attempts under automatic routing. The review proceeded through OpenRouter. Requests limited the agent to inspection or proposed code, leaving edits and validation to the developer.

## 01 · Directory structure and architecture

The goal was to map ownership across the frontend, backend, shared logic and tests. OpenRouter rejected `messages[44].tool_calls[0].function.arguments` with `backend_invalid_argument`: the JSON object ended unexpectedly at line 1, column 48.

**Impact:** No directory map was returned. A malformed call retained in conversation history could explain the rejection, but the screenshot does not establish its origin. A fresh conversation was recommended to isolate the issue. No successful retry was recorded.

<details>
<summary>View prompt</summary>

```text
Inspect the directory structure of the current Regista repository.

Read AGENTS.md if available.

Focus specifically on the organisation of the codebase and separation of responsibilities.

1. Identify the major directories and their respective responsibilities.
2. Explain how frontend, backend, shared business logic and testing code are separated.
3. Identify where API communication, database operations, reusable components and validation logic are located.
4. Explain how the directory structure supports maintainability and scalability.
5. Suggest a maximum of two directory organisation improvements, only if genuinely necessary.

Reference actual directory paths and filenames.

Do not inspect node_modules, build folders, generated files or environment secrets.

Use read-only repository inspection tools.

STRICTLY DO NOT:
- Create or modify files.
- Invoke file-writing tools.
- Execute shell commands.
- Install dependencies.
- Generate implementation code.

Return a concise directory tree followed by a structured explanation within 300 words.

Only report information verified from the repository.
```

</details>

## 02 · Application and repository inspection

CodeZero inspected the early project scaffold and README. It identified empty `client/` and `server/` directories and documentation under `docs/`. This was a planning-stage snapshot, not a description of the final implementation. The initial tree omitted `.gitignore`, which appeared in Git output.

**Developer review:** The summary described task and milestone generation as deterministic. The intended design uses AI to propose a plan for human approval. Deterministic logic applies to progress calculations and risk checks. The distinction matters because generated plans require review, whereas calculation rules can be tested against fixed inputs.

<details>
<summary>View prompt</summary>

```text
Inspect the current workspace.

1. Identify the project name.
2. List the existing files and directories.
3. Read README.md and summarise the application's purpose.
4. Identify the intended technology stack.

Use read-only repository inspection tools.
Do not create or modify files.
Do not install dependencies.

Return a concise, structured response.
Only report information verified from the workspace.
```

</details>

## 03 · Task hierarchy and workload

The developer reported a successful response. The review focused on circular dependencies and double counting. The later generation transcript references `validateDependencies`, `validateParentAssignment` and `getExecutableLeaves`. These are review targets, not independently verified findings from this activity.

**Verification criterion:** For a parent estimated at 10 points with executable children estimated at 3, 4 and 3, leaf-only workload should total **10**, not 20. This is an expected result, not a recorded test run. The original review response was unavailable for a finding-by-finding comparison.

<details>
<summary>View prompt</summary>

```text
Read AGENTS.md and inspect the relevant files under the shared/ directory of the Regista repository.

Review the implementation of task hierarchy, dependency validation and workload calculations.

Specifically:

1. Identify the files and functions responsible for these operations.
2. Explain how circular task dependencies are handled.
3. Explain how workload is calculated when a parent task contains multiple subtasks.
4. Determine whether parent tasks and subtasks can cause double counting of workload.
5. Identify up to three potential business logic edge cases or improvements.

Reference actual file paths and function names.

Clearly distinguish confirmed implementation behaviour from potential concerns.

Do not modify files.
Do not install dependencies.
Do not make external API calls.

Return a concise structured response within 350 words.
```

</details>

## 04 · Workflow coverage analysis

The developer reported receiving the requested analysis. The original response was unavailable, so no specific gap or priority is attributed to it. The subsequent generation transcript discussed unresolved dependencies, open descendants and reopening closed issues.

**Review decision:** A rejected transition does not, by itself, prove the intended rule was exercised. A test for dependency blocking needs an otherwise valid transition and the specific expected rejection. Existing assertions must be checked before treating a scenario as new.

<details>
<summary>View prompt</summary>

```text
Read AGENTS.md and inspect the existing unit tests under tests/unit/ and their corresponding domain logic under shared/.

Focus specifically on task workflow state transitions.

1. Identify the existing workflow states and permitted transitions.
2. Identify which workflow behaviours are already covered by existing unit tests.
3. Identify up to three meaningful edge cases that are not currently tested.
4. Explain the potential impact of each missing test case.
5. Prioritise the identified cases based on importance.

Reference actual file paths, function names and existing test descriptions.

Do not generate test code yet.
Do not modify files.
Do not install dependencies.
Do not make external API calls.

Only report verified findings.
If no meaningful gaps exist, explicitly state that.

Return a concise structured response within 300 words.
```

</details>

## 05 · Vitest generation and failed write

CodeZero targeted `tests/unit/domain-and-fixture.test.ts`. It moved away from workflow transitions and drafted tests for self-parent assignment and parent exclusion from executable leaves. It acknowledged uncertainty about fixture IDs and possible overlap with AT-08.

**Developer assessment:** Neither draft established a new workflow assertion. The leaf test assumed fixed parent–child relationships without first checking them. The proposed setup also referenced `db` without declaring it locally. The snippets should not be merged as written.

Despite the explicit proposal-only instruction, CodeZero attempted a file write. The interface reported **Writing a file — not applied**.

```text
HTTP 400 · BadRequest
Assistant tool call function.arguments must be valid JSON.
```

**Cause and impact:** OpenRouter rejected malformed tool arguments. Incorrect escaping or incomplete serialization of multiline code are possible explanations, not confirmed causes. The failure occurred at the tool interface, not during Vitest execution. The rejected operation does not establish the state of the entire working tree.

<details>
<summary>View prompt</summary>

```text
Based on the previous test coverage analysis,
generate two additional Vitest unit tests for
the verified missing workflow edge cases.

Requirements:

1. Inspect the existing test file and corresponding
   production implementation.
2. Follow existing test structure, imports,
   naming conventions and assertion patterns.
3. Use actual functions and TypeScript data types
   available in the repository.
4. Ensure each test verifies a distinct business
   rule and is not a duplicate.
5. Explain the expected behaviour and purpose
   of each test.
6. Specify the exact target file and insertion location.

If fewer than two genuine gaps exist, do not
fabricate additional scenarios.

Do not modify production code.
Do not introduce dependencies.
Do not change existing assertions.
Do not make external API calls.
Do not modify files automatically.

Return the proposed test code, target file path
and a short explanation for each test.
```

</details>

## Independent checks and remaining work

The PowerShell log shows `main` aligned with `origin/main` and a clean working tree **before** `npm ci`. Installation added 1,732 packages and audited 1,733. npm reported deprecation warnings and 81 vulnerabilities (2 low, 50 moderate, 19 high, 10 critical). These are dependency findings, separate from the CodeZero errors. The log does not establish a post-failure Git state or a test result.

Run the following from the repository root to check for unintended edits and establish a validation baseline:

```powershell
git status --short
git diff HEAD -- tests/unit/domain-and-fixture.test.ts
npm run test:unit
npm run type-check
npm run lint
```

Record the branch, commit and results before reporting any coverage change. For a retry, request one proposed test at a time in a fresh session, verify the fixture and expected error, then review the diff before accepting any edit.
