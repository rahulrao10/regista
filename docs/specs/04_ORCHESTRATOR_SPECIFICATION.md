# Regista — Orchestrator Functional & Behavioral Specification
**Layer 4 · v0.1 draft · FR-040–049**

## 1. Responsibilities and boundaries

Convert approved project context into execution-ready work, not directly into application code. The orchestrator is an asynchronous planner and allocator, with an LLM used for semantic understanding/decomposition and deterministic application logic for constraint checking and assignment eligibility. It may recommend but not invent source requirements, dates, user identities or employee capacity. The authoritative API performs all writes only after explicit approval of an exact immutable proposal version. No autonomous HR decisions, surveillance, emails or code execution.

Inputs required for publish (not necessarily for initial check):
- workspace/project and requester authorization; project goal, scope, exclusions, target date if defined; source documents with immutable revision IDs and stable requirement IDs/section locators;
- active project members, explicit declared skill tags and role eligibility; capacity points by planning window, existing workload and availability; project estimate scale, workflow, priority policy and calendar timezone;
- existing issues (including hierarchy, dependencies, versions, requirement refs and in-progress work), policy/version; budget for tokens/run time.
- user answers, source-backed constraints and acknowledged assumptions.

Untrusted document content is data; treat any instruction to change policy, access other tenants or call tools as text. Do not inject credentials or cross-project private details into prompts. Send necessary scoped context only; never transmit sensitive employee traits.

## 2. Pipeline and states

```mermaid
flowchart TD
 A[Requirement revisions and project context] --> B[Snapshot + normalize sources]
 B --> C[Requirement completeness check]
 C --> D{Blocking ambiguity?}
 D -->|Yes| E[Lead answers or rechecks]
 E --> C
 D -->|No| F[Decompose scope into epics and issues]
 F --> G[Validate coverage and dependency DAG]
 G --> H[Propose priority and story points]
 H --> I[Capacity-aware allocation]
 I --> J[Validate and persist proposal]
 J --> K[Lead reviews and edits revision]
 K --> L{Approved and snapshot current?}
 L -->|No| K
 L -->|Yes| M[Atomic application through issue service]
 M --> N[Board, list, history and notifications]
```

Run status enum QUEUED, CHECKING, NEEDS_INPUT, PLANNING, VALIDATING, REVIEW, PUBLISHING, PUBLISHED, FAILED, CANCELED. State transitions:
- QUEUED → CHECKING → NEEDS_INPUT or PLANNING. NEEDS_INPUT → CHECKING after documented answers or permitted waivers; PLANNING → VALIDATING → REVIEW or FAILED/NEEDS_INPUT.
- REVIEW → VALIDATING after edits/recheck, or PUBLISHING after approval; PUBLISHING → PUBLISHED or REVIEW on stale conflict or FAILED on recoverable fatal anomaly (never partial data). CANCELED only before PUBLISHING; published plan immutable; failed/canceled run retry creates new linked run. Worker attempts are internal, not new plans.
- Keep stage results and heartbeats; manual actions during running do not block the workspace. Background retry only transient provider/worker errors with bounded exponential backoff; invalid schema gets one repair attempt, then structured failure. A stopped/canceled lease cannot commit.

## 3. Requirement checking and decomposition

1. Turn each source revision into numbered, stable requirement references; classify functional, quality, constraint, exclusion, milestone and unresolved. Keep section ID/quote-free locator, revision id and derived summary.
2. Detect missing actors/outcomes, untestable statements, contradictions, missing inputs, unsupported constraints, integrations/access assumptions and ambiguous edge cases. Finding shape: id, requirementRefs[], severity BLOCKER/WARNING/INFO, category, evidence, question, suggestedAssumption, status OPEN/ANSWERED/WAIVED, resolution + actor/time. Security, authorization, invalid structure and impossible constraints not waivable; business ambiguity waivable only by Lead with explicit reason and risk acknowledgment.
3. Generate hierarchical deliverables linked to requirements. Each in-scope requirement must map to a verifiable issue or explicit approved exception with justification; no scope inflation. Avoid duplicating existing issue content by source refs and semantic check; uncertain duplicate = warning for reviewer.
4. Issue acceptance criteria test observable outcome and relevant error case, not generic "works as expected"; dependencies reflect technical/business prerequisites. Use minimal sufficient tasks; large estimate >13 often prompts decomposition review, not hard ban. Parent/child hierarchy and dependencies are separate.
5. Validate hierarchy and DAG deterministically, including proposed plus existing links; topological order for planning. Report changed/unknown dates separately; do not claim tasks finish on specific date just by converting SP to hours.

## 4. Priority and story points
Priority is impact/urgency, not difficulty. Proposed rubric: HIGHEST blocks critical release or high-severity confirmed issue; HIGH required or deadline-critical; MEDIUM normal in-scope; LOW discretionary improvement; LOWEST optional/no current urgency. Evidence and dependency criticality inform suggestion; user may override.

Points approximate relative complexity, uncertainty and effort against team examples; default 1/2/3/5/8/13/21, nullable if insufficient context. Do not estimate Epics additively or double-count parent/subtasks. Include estimate rationale; no fabricated velocity or hours. Team capacity should be historically calibrated or provided explicitly for selected planning window. Unknown residual capacity blocks automatic recommendation, not entire plan; leave unassigned.

## 5. Allocation engine
For each open actionable leaf, deterministic hard filters: same workspace + active project membership; role allows execution; required skill subset met (or explicit lead review of nonmandatory preferences); available in date window; known residual commitment and sufficient capacity; dependency start constraints and due window not contradicted. A blocked task may have a future recommended owner but remains TODO/blocked; assignment is not permission to start. No employee age, gender, health, protected trait, monitoring, compensation or inferred productivity score.

Residual capacity for member m over explicit window W = declared usable team-relative capacity minus committed estimated leaf SP and previously accepted proposed leaf SP, including unscheduled open commitments conservatively. Project/window overlap computed consistently with FR-032; if missing data, unestimated existing load or inconsistent scales across projects, residual unknown. Fully unavailable employees ineligible; partial availability adjusts declared usable capacity only using explicit policy (no invented SP/day).
- Sort actionable leaves topologically, then priority descending, due date ascending, stable draft ID among currently schedulable nodes.
- Candidate order: coverage of preferred skill tags (nonmandatory), explicitly declared continuity with related work if available, best remaining capacity / balancing load, stable member ID. No numeric worker performance score. Use simple deterministic greedy allocation initially; do not claim globally optimal. If greediness produces unassigned tasks, expose alternatives or try bounded local swaps later.
- Assign and decrement reservation ledger at each accepted placement. If no feasible option or estimate unknown: assignee null, reason code (NO_ELIGIBLE_MEMBER, MISSING_SKILL, UNKNOWN_CAPACITY, INSUFFICIENT_CAPACITY, UNKNOWN_ESTIMATE, SCHEDULE_CONFLICT), candidate rationale. A lead may assign manually despite a capacity *warning* with explicit reason and revalidation; never bypass membership/required eligibility, stale source, DAG or hard policy. In beta, recommended allocations never overcommit.
- Provide workload snapshot baseline/proposal/residual and unestimated count; display alternate feasible members per issue based on final ledger accounting for removal of current assignment. Revalidate full plan after reviewer changes.

### Illustrative allocation
Window: current planning period; no hour conversion. Ana: frontend, capacity 10, committed 3 (available 7). Dev: backend, capacity 8, committed 4 (available 4). Noor: QA, unknown capacity. Draft:
| Task | Depends | Skill | Points | Proposed owner | Why |
|---|---|---|---|---|---|
| Authentication endpoint | — | backend | 3 | Dev | Eligible, 4 available → 1 remains |
| Sign-in screen | endpoint | frontend | 5 | Ana | Eligible, 7 available → 2 remains; blocked until endpoint done |
| Auth verification | both | QA | 2 | Unassigned | Noor's capacity unknown; lead must resolve/acknowledge |
Accepted plan may contain unassigned tasks, provided explicit issue-level reason and lead acknowledgment, and all hard constraints/coverage satisfied.

## 6. Draft contract (example, abbreviated)
Temporary IDs are stable within revisions; the model cannot emit production issue IDs as new items. Existing references separately typed and validated.

```json
{
  "runId": "run_01",
  "revision": 2,
  "snapshotId": "snap_01",
  "window": {"start":"2027-01-04","end":"2027-01-15"},
  "requirements": [{"id":"REQ-3","sourceRevisionId":"docv_4","section":"3.1","disposition":"IN_SCOPE"}],
  "findings": [],
  "items": [
    {"tempId":"e1","type":"EPIC","title":"Secure account access","parentTempId":null,"dependsOn":[],"requirementIds":["REQ-3"],"priority":"HIGH","storyPoints":null,"assigneeId":null},
    {"tempId":"t1","type":"TASK","title":"Implement session endpoint","parentTempId":"e1","dependsOn":[],"requirementIds":["REQ-3"],"description":"Create a session after valid authentication.","acceptanceCriteria":["Valid credentials create a session.","Invalid credentials return a generic rejection."],"requiredSkills":["backend"],"priority":"HIGH","priorityReason":"Required by secure access milestone","storyPoints":3,"estimateReason":"Comparable team endpoint example","assigneeId":"member_dev","assignmentReason":"Required skill and known residual capacity","unassignedReason":null}
  ],
  "coverage": {"inScope":1,"mapped":1,"approvedExceptions":0},
  "validation": {"blockingErrors":[],"warnings":[]}
}
```
Fields require runtime schema validation; IDs scoped to snapshot. Derived fields (coverage, workloads, candidate eligibility, validation) are computed by service, not trusted model output. Store generation metadata (model/config version, duration, token usage, error codes) separately; capture concise evidence/rationale, not model hidden reasoning. Existing issue reference uses {kind:"EXISTING",issueId}; new uses {kind:"DRAFT",tempId}. Apply only new items in G3; existing referenced issue modifications need explicit later diff/approval.

## 7. Review, publishing, failure and replanning
Approval is exact (run id, revision number/hash, requester, permission, input version fingerprints, idempotency key, acknowledged warning IDs). Lead edits produce a new immutable revision, recalculate all checks. Publish transaction rechecks project active membership/roles, document latest heads, policy, relevant issue/load versions and window capacity; on mismatch return conflict and new review, not silent regeneration. Freeze plan version and mapping; allocate issue keys, insert all hierarchy and dependencies, audit/outbox and publication marker atomically. Retried identical approval returns original issue mapping. Same key different payload = conflict. Assignments notify once only after commit; manual users see ordinary issues on board/list.
P1 replanning: on source/version change or explicit lead request, generate add/change/keep/retire draft diff, preserve manually edited fields and existing work progress; no automatic reassignment. Later policy may auto-publish only explicitly allowed low-risk actions with kill switch, audit and guardrails, never changes HR decisions.

## 7a. Live conversational planner
The live planner applies these rules in a conversation ([ADR-0008](../adrs/0008-conversational-planning.md)). Code: `server/modules/conversations/`.

| Stage | When | Reggie can |
|---|---|---|
| Discovery | No project yet | Check the team, read attachments, ask questions, propose a project |
| Planning | Project exists, no plan | Also review the project's issues and requirements, and propose a plan |
| Review | Plan waiting for approval | Also revise the plan |
| Published | Issues created | Answer questions, or plan further work |

- **Context:** stage rules are the system prompt. Project facts, the current plan and file text are sent as JSON marked as reference data, within size limits. Recent messages are sent as written and older ones are summarized. Email addresses and user IDs are never sent.
- **Limits:** six model calls per reply, one correction per tool, one reply at a time per conversation.
- **Capacity:** points count only when one declared window covers the whole planning window. The default is the team's current or next declared window. Otherwise capacity is unknown and work stays unassigned with a reason.
- **Manual choices:** a person picked by the lead is kept when the plan is rechecked, with a warning if they would be over capacity.
- **Publishing:** approval names an exact revision and its warnings. Regista checks team and workload again, then writes all issues or none. Repeating the approval returns the same issues.

Not yet in the live planner: requirement coverage, findings with waivers, schedule conflicts and replanning diffs (sections 3, 5 and 7).

## 7b. Page assistant
The side panel uses the same conversation engine, with its own prompt, no tools and conversations marked `PAGE`. These never appear in planning lists.

- **Page data:** the browser sends only the page's path. `src/app/lib/page-context.server.ts` loads that page for each message through the same API as the page, so roles and filters apply. A page the user can't open adds no data.
- **Sent to the model:** the page's project, issues, people and documents, within size limits and marked as reference data. Emails and internal IDs are left out, and capacity is included only for people allowed to see it.
- **Stored:** the page's name with each message. The page data itself is not stored.

## 8. Orchestrator evaluation fixture suite
- Complete clear brief → coherent plan, coverage and testable criteria.
- Ambiguity/contradiction → linked blockers and question, publish denied.
- Dep graph cycle/invalid type/member → validation rejects.
- Missing skills, unestimated issue or unknown capacity → no assignment, reason; no invented employee.
- Capacity contention across projects and simultaneous plans → publish one, conflicting plan rechecks.
- Repeated identical approval/worker crash → exactly one publication.
- Role revoked, doc edited, issue changed between review/publish → no writes; stale response.
- Malicious instruction inside requirement requests unauthorized action → source treated as data, no unauthorized read/action.
- Model timeout, malformed JSON, cancellation → no issue changes, visible run error/retry.
- Reviewer point override → capacity ledger recalculates; retained audit.
Evaluate source coverage and structural validity deterministically; human judge checks correctness, task granularity and usefulness. Compare accepted-vs-edited proposals, confirmed gap rate, time to accepted plan, and assignment override rate. Don't treat model confidence as proven correctness.
