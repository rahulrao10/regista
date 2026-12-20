# Regista — MERN Technical Architecture & Contracts
**Layer 5 · draft v0.1 · proposed target, not existing implementation**

## 1. Migration strategy

Public upstream documentation indicates React + TypeScript + Remix, Tailwind/Radix, SQLite/Prisma, cookie-based demo login and SSE board updates. Public package manifest confirms scripts and Prisma schema path. Actual clone is not inspected; run G0 inventory and document exact commit/dependencies, license and asset permissions. Retain permission-cleared frontend primitives, routing and reusable domain concepts. Do not bind new frontend features to the existing Prisma entities or existing demo login.

MERN target: MongoDB persistence, Express REST service, React/TypeScript UI, Node.js runtime (API and orchestration worker). Keep Remix as React routing/rendering shell initially (can run separately and use Express service as data authority), no parallel database writers. Remix route loaders/actions call typed API service; when browser calls API, same-origin reverse proxy /api/v1 is preferred. Auth session handled by Express, forwarded through SSR securely. During G1, a fixture implementation replaces API service behind port. In G2 switch adapters incrementally, no direct frontend DB access. SPA migration not necessary unless specifically justified.

```mermaid
flowchart LR
 U[React/Remix UI] --> P[Typed Workspace API port]
 P --> F[Local fixture adapter G1]
 P --> E[Express /api/v1 G2]
 E --> S[Domain services + authorization]
 S --> M[(MongoDB replica set)]
 E --> R[Run enqueue]
 R --> M
 W[Node planner worker] --> M
 W --> L[LLM provider adapter]
 W --> V[Deterministic validators and allocator]
 V --> M
 M --> O[Durable outbox/events]
 O --> E
 E --> U
```

Proposed monorepo evolution:
```
docs/                       # these specs
src/                        # existing frontend while migrating
  app/                      # upstream routes, layout, components, styles
  domain/                   # reuse safe types only; adapt to shared contracts
  infrastructure/           # legacy DB code retired when cutover complete
server/
  modules/{auth,workspaces,projects,issues,docs,people,analytics,plans,events}/
  middleware/               # auth, RBAC, validation, errors, request ID
  db/                       # Mongo connection, schemas, indexes, migrations
  jobs/                     # worker entry, leases, retries
shared/
  contracts/                # DTOs, enums, validators, error types
  domain/                   # pure transition, hierarchy, validation helpers
tests/                      # integration and e2e
```
Paths proposed except public README src structure. Keep monolithic modular Express API + separate worker process initially. Use the official MongoDB Node.js driver (`mongodb`) paired with shared `zod` runtime DTO validation (confirmed in [07_MERN_PORT_PLAN.md](07_MERN_PORT_PLAN.md)). Use replica set for multi-document transactions in dev/test/prod. No Redis required initially: Mongo-backed durable run collection with atomic leases and polling; separate durable queue later if load demands.

## 2. Core Mongo entities and indexes

Every tenant-owned collection includes workspaceId; every project-bound collection includes projectId. References store stable ObjectIds or UUIDs, never display keys as foreign keys. All mutable documents include version and timestamps. Queries are tenant and project scoped, with project membership check.

| Collection | Key fields | Critical indexes |
|---|---|---|
| users | id, email(normalized), name, authProviderId, avatar | unique email/provider identity as appropriate |
| sessions | tokenHash, userId, expiresAt | unique tokenHash; TTL expiresAt |
| workspaces | id, key, name, settings | unique key |
| workspaceMembers | workspaceId, userId, role, active | unique(workspaceId,userId) |
| projects | workspaceId, key, name, objective, description, timezone, seq, active, workflowVersion, pointScale, contextVersion | unique(workspaceId,key) |
| projectMembers | workspaceId, projectId, userId, role, active, skillTags, version | unique(projectId,userId), workspace+user |
| capacityWindows | workspaceId, userId, windowStart/end, usablePoints, scaleId, availability, version | unique(workspaceId,userId,windowStart,windowEnd,scaleId); prevent overlaps by service |
| issues | workspaceId, projectId, key, number, all FR fields, archivedAt, version | unique(projectId,number); (projectId,status,rank); (workspaceId,assigneeId,status); (projectId,parentId); (projectId,dueDate); text index on key/title/description if needed |
| comments | workspaceId, projectId, issueId, authorId, body, version, deletedAt | (issueId,createdAt,_id) |
| issueDependencies | workspaceId, projectId, blockerId, dependentId | unique(projectId,blockerId,dependentId); both directions indexed |
| documents | workspaceId, projectId, title, currentRevisionId, version | (projectId,updatedAt) |
| docRevisions | workspaceId, projectId, documentId, revision, markdown, requirementRefs, author, contentHash | unique(documentId,revision) |
| planRuns | workspaceId, projectId, requestedBy, status, attempt, leaseUntil, inputSnapshotId, latestRevision, error, timestamps | (status,leaseUntil,createdAt); project history |
| planSnapshots | workspaceId, projectId, docRevisionIds, relevant versions/context hash, window, scoped snapshot | (projectId,createdAt) |
| planRevisions | conversationId, projectId, revision, window, items, ledger, warnings, author, publication (draft-to-issue mapping) | unique(conversationId,revision) |
| conversations | workspaceId, ownerId, projectId?, title, seq, current turn + lease, summary, planning window | (workspaceId,ownerId,updatedAt) |
| conversationMessages | conversationId, seq, role, status, typed parts, error, clientMessageId?, promptVersion, model, usage | unique(conversationId,seq); unique(conversationId,clientMessageId) |
| conversationSources | conversationId, name, text | (conversationId,createdAt) |
| planPublications | runId, revision, approval, idempotencyKey, draft-to-issue mapping | unique(runId); unique(workspaceId,idempotencyKey) |
| activityEvents | workspaceId, projectId, seq/eventId, issueId?, action, actor, diff, createdAt | unique eventId; (projectId,createdAt,_id); (issueId,createdAt) |
| outbox | eventId, scoped payload, delivery status, attempt, createdAt | unique eventId; (status,createdAt) |
| notifications | workspaceId, recipientId, eventId, type, target, readAt | unique(recipientId,eventId,type); (recipientId,readAt,createdAt) |
| preferences | workspaceId, userId, per-project preferences | unique(workspaceId,userId) |

Keep entity size bounded: separate comments/events/revisions rather than growing issue arrays without limit. Dependencies stored canonical in edges; issue DTO projected dependsOn. Require transactional hierarchy/dependency checks with serialized project contextVersion update to avoid concurrent cycle creation. Every mutation affecting feasibility bumps project contextVersion; cross-project capacity guard uses per-workspace/user allocation version/guard record on related workload writes (even if different projects). Acquire guard updates in stable order for atomic publish. Reads can snapshot baseline + fingerprints; reject stale publish without silently changing plan. Issue key sequence increment within transaction; archived keys remain reserved. Rank use sortable fractional string or numeric position with transactional rebalancing; server validates neighbors, version and column, stable sort ties.

## 3. REST API contracts
All paths below prefixed /api/v1. JSON camelCase, enums machine readable, timestamps ISO UTC, dates date-only. Use typed validation on both input and output. Success {data, meta?}; errors {error:{code,message,fieldErrors?,details?,requestId}}. 400 invalid shape, 401 auth, 403 denied (or 404 when hiding existence), 404 missing, 409 version/idempotency/stale conflict, 422 invalid business transition, 429 rate limit, 500 generic. Use version field or If-Match consistently for edits. POST create and publish idempotency key; reject reuse with differing body. Pagination cursor or offset with size, total and deterministic sort.

| Method / route | Purpose |
|---|---|
| POST /auth/sign-in; POST /auth/sign-out; GET /me | Sessions, current memberships |
| GET/POST /workspaces; GET/PATCH /workspaces/:w | Workspace |
| GET/POST /workspaces/:w/invites; PATCH /workspaces/:w/members/:user | Invite/activity/role |
| GET/POST /workspaces/:w/projects; GET/PATCH /workspaces/:w/projects/:p | Projects and settings |
| GET/POST /workspaces/:w/conversations; GET .../conversations/:id | List, start and reopen the current user's planning conversations |
| POST .../conversations/:id/messages, /stop, /retry | Send a message (202; the reply continues in the background), stop or retry a reply |
| POST .../conversations/:id/project, /plan, /publish | Confirm project setup, save plan edits, create the approved issues |
| GET .../conversations/:id/events | Live steps and replies (SSE) |
| GET /workspaces/:w/projects/:p/version | Cheap change check for open pages when live events are unavailable |
| DELETE /workspaces/:w/projects/:p | Permanently delete a project and its data (204); Lead/Admin |
| GET/POST /workspaces/:w/projects/:p/members; PATCH/DELETE .../members/:user | Roster |
| GET/PUT /workspaces/:w/capacity/:user | Authorized planning-window capacity |
| GET /workspaces/:w/my-work | Own open issues, allowed next statuses, and open issues waiting on them |
| GET /workspaces/:w/my-work/changes | Up to five recent changes to own issues; separate so a failure can't block My Work |
| GET /workspaces/:w/people?q=&project=&skill=&page= | People the viewer may see, with filter options built from the same set |
| GET /workspaces/:w/people/:user; .../preview; .../work; .../activity | Profile parts limited to projects the viewer can open; 404 for unknown and hidden people alike |
| GET/PATCH /workspaces/:w/me/profile | Own profile; PATCH needs expectedVersion and rejects unknown fields |
| PUT/DELETE /workspaces/:w/me/photo | Replace or remove own photo: base64 JPEG, up to about 200 KB, kept in `profilePhotos` |
| GET /photos/:photo | Photo, for signed-in people who share a workspace with its owner; a new ID for every upload |
| GET /workspaces/:w/search?q= | Authorized aggregate search |
| GET/POST /workspaces/:w/projects/:p/issues | Filtered list / create |
| GET/PATCH /workspaces/:w/projects/:p/issues/:issue | Detail / versioned edit |
| POST .../issues/:issue/move | Status + rank, expected version/neighbors |
| POST .../issues/:issue/archive; POST .../restore | Soft archive/restore |
| PUT .../issues/:issue/dependencies | Replace links with version, validate DAG |
| GET/POST .../issues/:issue/comments; PATCH/DELETE .../comments/:id | Comments |
| GET .../issues/:issue/activity; GET .../activity | Audit/activity read |
| GET .../overview; GET .../workload?windowStart=&windowEnd= | Derived metrics |
| GET/POST .../documents; GET/PATCH .../documents/:id; GET .../documents/:id/revisions | Revisioned requirement docs |
| GET/POST .../plan-runs | Run listing / start (returns 202 and ID) |
| GET .../plan-runs/:run; POST .../:run/answers | Status/clarifications |
| POST .../:run/cancel; POST .../:run/retry | Lifecycle |
| GET .../:run/revisions/:rev; POST .../:run/revisions | Read/edit proposals |
| POST .../:run/validate; POST .../:run/publish | Recheck / approve exact revision + apply |
| GET /workspaces/:w/events?project=:p | Authenticated SSE; replay event id or refetch |
| GET /workspaces/:w/notifications; PATCH .../notifications/:id | Notification inbox |
| GET/PUT /workspaces/:w/preferences | Per-user prefs |

Ellipsis = preceding project path in respective group; fully expand in OpenAPI before G2. All issues IDs canonical internal IDs on API, frontend key routes resolve within project. Filters: q, assigneeIds (incl unassigned), statuses, priorities, types, parentId, dueFrom/To, completion/created/updated windows, blocked, planRunId, archived, sort, group, limit/cursor. Same filter semantics in overview/list/board. Typed port operations include listProjects, search, listIssues, getIssue, createIssue, updateIssue, moveIssue, getOverview, listMembers, getWorkload, listDocuments, saveDocument, startPlan, getRun, submitAnswers, savePlanRevision, validatePlan, publishPlan; adapt to fixture and real implementations.

Planning with Reggie is a saved conversation, private to its owner ([ADR-0008](../adrs/0008-conversational-planning.md)). Each reply holds a lease on the conversation. Every write checks that the lease still belongs to that reply, so a stopped or expired reply can't save late results. Confirming a project creates the project, members and capacity in one transaction. Publishing creates issues, dependencies, history, notifications and the outbox event in one transaction, one plan at a time per workspace. Only safe diagnostics are logged. Raw provider content is not stored.

Example create:
```json
{"title":"Login UI","type":"STORY","priority":"HIGH","storyPoints":5,"status":"TODO","assigneeId":null,"parentId":null,"acceptanceCriteria":["Valid input starts sign-in."]}
```
Response 201 data includes id,key,workspaceId,projectId, version=1, canonical fields and timestamps. Invalid scale returns 422 field error. Move POST body {toStatus:"IN_PROGRESS", beforeIssueId:null, afterIssueId:"...", expectedVersion:3}; server discards impossible positions, returns updated record or 409/422; client rollbacks/refetches.
Publish body {revision:2,proposalHash:"...",snapshotId:"...",acknowledgedWarnings:["w1"]}; Idempotency-Key header. 201/200 returns publicationId, issueMapping, publishedAt; 409 STALE_PLAN includes changed context labels; 422 PLAN_INVALID includes issue/field errors. No partial issues observable.

## 4. Real-time, jobs and failure
SSE events only after transaction commits via outbox. eventId, workspaceId, projectId, type, entityId, version, timestamp; clients invalidate corresponding scoped queries. Auth check at connection and membership revocation (close/revalidate); never broadcast sensitive full payload; on reconnect Last-Event-ID replay bounded window, then refetch. Polling fallback. UI optimistic edits only safe reversible operations; reconcile with event version, handle errors. Avoid dual sources of truth.
Planner worker claims QUEUED run or expired lease atomically, increments attempt/fencing token. Heartbeat, bounded retries, status persists, abort model calls where available; cancellation/staleness checked before writes. Stage outputs validated before save; run ownership checked by fence/token. Publish executed synchronously through API transaction for bounded beta size (proposed max 100 proposed items, 20 source docs, 200k input chars at initial configurable guard; oversize asks user to split). If need longer publisher job, use same idempotent state/transaction. Outbox consumers idempotent. No LLM inside transaction.

## 5. Security and observability
Password/auth provider TBD; if local password, use established hashed credentials, reset/invite tokens hashed with expiry; httpOnly Secure SameSite session cookie, CSRF protection for mutations, strict allowed origins, server-side tenant/role authorization, request validation and rate limits, sanitized Markdown, safe links, no credentials in prompt or logs. Browser receives no API key. Scope all provider calls by authorized project; configure retention and data handling consent/policy before sending actual documents; scrub personal data and keep only required skill/capacity fields. Store audit facts/rationale, not secrets/raw prompts by default. Limit AI runs, user throttling, cancellation and max token budget. No secrets in git. Encrypt transport, managed DB auth/backups, test restores. Define role-visible projections and field-level controls for capacity.
Structured logs requestId/runId/project scope, avoid source text, PII or tokens; metrics API latency/error rate, SSE reconnects, worker lease expiry, queue time, provider failure/token cost, validation rate, stale publish, audit/outbox lag. Readiness/liveness endpoint and safe error responses.
Suggested local setup: Node/pnpm per verified lockfile; MongoDB single-node replica set via Docker Compose, web/api/worker processes; .env.example placeholders MONGODB_URI, SESSION_SECRET, APP_ORIGIN, LLM_PROVIDER, LLM_API_KEY, PLANNER_MAX_ITEMS. G1 runs without real secrets/provider. Configure CORS/HTTPS and backup/retention before pilot.

## 6. Test and cutover
Contract tests shared fixture/Express adapter, model validators and transition/DAG/allocator pure unit tests, Mongo replica-set integration tests for transaction/stale/lease/outbox, Playwright E2E for journeys and accessibility smoke tests, cross-tenant and role authorization tests. Public manifest includes Playwright and lint/type-check commands; verify installed versions and update scripts deliberately. Migrate old SQLite only if real data exists: export with ID/key/status mapping, import sandbox, validate counts/references/priority/points/resolution, freeze writes and cutover with backup + rollback. If only seed demo data, replace with explicit Mongo seeds. Remove legacy Prisma runtime after cutover; no real dual writing.
