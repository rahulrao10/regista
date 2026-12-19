# Regista — product and engineering specification
**Version:** 0.1 · 19 December 2026 · Draft for approval

Regista is the working name, taken from the supplied workspace examples. This is a proposed specification, not a claim that the software has already been built. These documents live under `docs/specs/` in the Regista repository. The application may incorporate permission-cleared upstream modules only after the reuse gate is satisfied. See [architecture decisions](../adrs/README.md).

## Reading order and ownership

| Layer | Document | Purpose | Primary audience |
|---|---|---|---|
| 0 | [00_README.md](00_README.md) | Navigation, decisions, source-of-truth rules | Everyone |
| 1 | [01_PRODUCT_REQUIREMENTS.md](01_PRODUCT_REQUIREMENTS.md) | What the product is, scope, milestones | Product, engineering |
| 2 | [02_FUNCTIONAL_REQUIREMENTS.md](02_FUNCTIONAL_REQUIREMENTS.md) | Behaviors, business rules, permissions, acceptance criteria | Engineering, QA |
| 3 | [03_UI_UX_SPECIFICATION.md](03_UI_UX_SPECIFICATION.md) | Routes, screen layouts, states, components and frontend handoff | Frontend, design |
| 4 | [04_ORCHESTRATOR_SPECIFICATION.md](04_ORCHESTRATOR_SPECIFICATION.md) | Requirement analysis, planning, validation, allocation and controls | AI/backend |
| 5 | [05_TECHNICAL_ARCHITECTURE.md](05_TECHNICAL_ARCHITECTURE.md) | MERN migration, APIs, data, reliability and security | Full stack |
| 6 | [06_IMPLEMENTATION_PLAN.md](06_IMPLEMENTATION_PLAN.md) | UI-first sequence, upstream inventory, tasks and test gates | Engineering, QA |

Read Layers 1–3 before implementing screens. Layer 2 owns business semantics; Layer 3 owns presentation. Layer 4 specializes orchestrator behavior; Layer 5 owns service contracts. Layer 6 sequences delivery, not scope. If a document conflicts with another, resolve the inconsistency in a tracked decision before implementing it. Every story should cite a functional requirement ID, UI screen (if any), and an acceptance test.

## Confirmed brief vs proposed decisions

**Confirmed:** build on the existing checkout of daniserrano7/jira-clone; UI foundation first; MERN stack; conventional project/issue management with priority and story points; orchestrator that examines project requirements, plans work and assigns employees. Screenshots show overview metrics, a hierarchical list, Kanban workflow and a Docs entry, with Forms and Timeline navigation.

**Proposed defaults to confirm:**
- Product identity: Regista, a visually distinct project-management workspace; retain workflow familiarity, not another vendor's branding, artwork, fonts, exact layout or visual treatment.
- Keep React, TypeScript, Radix and Tailwind and preserve useful compatible modules; use Remix for the initial UI boundary rather than immediately rewrite the frontend. Express and MongoDB become the authoritative backend. Node.js + TypeScript for both API and worker.
- Single workspace per tenant, multiple projects, project roles Admin/Lead/Member/Viewer; no public tenant data.
- Initial default Kanban workflow is To Do → In Progress → In Review → Done → Closed. Backlog is an explicit filtered view of actionable To Do work, not a second status store.
- Planning is approval-first; an authorized lead approves a versioned proposal and the orchestrator applies it. Optional pre-authorized automatic mode is later, not implicit in the beta.
- Story points use a configurable team-relative scale; defaults 1, 2, 3, 5, 8, 13, 21 or unestimated. Priority is independent of story points.
- Allocation uses explicit skills, eligibility, workload and availability, not personal or sensitive employee traits or a performance-ranking model.

## Scope gates

| Gate | Exit condition |
|---|---|
| G0 Foundation permission + baseline | Confirm rights to reuse source and assets; inspect actual local commit, run baseline and record inventory. |
| G1 UI ready | All foundation P0 routes on fixture API; interactions, shared state, responsive and accessibility checks pass; design review accepted. |
| G2 Core usable | Node/Express/Mongo persistence, real auth and authorization; manual workflows pass end-to-end. |
| G3 Orchestrator beta | Requirement traceability, planning, validation, allocation preview, lead approval, atomic commit/retry and audit pass end-to-end. |
| G4 Extension | Optional timeline/forms, replanning and operational refinements; no blocker to G3. |

## Evidence and constraints
- User-provided five screenshots dated 19 Dec 2026: Summary upper/lower, List, Board and Docs. Treat as workflow references, not a design reproduction brief.
- Public upstream README and directory listing: https://github.com/daniserrano7/jira-clone (reviewed 19 Dec 2026).
- Public upstream package manifest: https://github.com/daniserrano7/jira-clone/blob/master/package.json (reviewed 19 Dec 2026).
- The upstream README describes a learning project with server-rendered React/Remix, Radix, Tailwind, SQLite/Prisma, a demo user selector and real-time issue changes. Its analytics and backlog are described as unimplemented. The root directory listing reviewed does not show a license file. This is not an authorization finding; inspect LICENSE/NOTICE, dependency and asset rights locally and obtain permission if needed before incorporating the code. If reuse is unavailable, implement this specification with original components and approved dependencies.
- The actual local clone was not mounted here; the GitHub connector required reconnection. No source code, tests or local commit were verified, and no repository changes were made. All module/path references beyond the public manifest/README are proposed until G0.

## Open decisions (do not block fixture UI unless marked)
| ID | Question | Default for now |
|---|---|---|
| D1 | Source and visual asset reuse authorization? | Blocking G0; confirm before reusing code/assets. |
| D2 | Keep Remix for production or migrate to React SPA? | Keep until UI accepted; revisit only with measured need. |
| D3 | Auth provider and onboarding? | Email/invite + secure sessions; provider TBD before G2. |
| D4 | Assignment policy and planning horizon? | Human approval, capacity in team points per explicit planning window. |
| D5 | AI provider/model and document storage? | Provider adapter; Mongo text documents; attachment storage deferred. |
| D6 | Scrum/sprints vs Kanban? | Kanban first; sprint management later. |
| D7 | What is required to close an issue? | Lead can close after Done, with reopen reason. |
| D8 | Real-time delivery requirement? | SSE after durable commits; polling fallback. |
| D9 | Product name and palette? | Regista working name; design tokens in Layer 3 are proposals. |
