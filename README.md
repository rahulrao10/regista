# Regista

AI-assisted project planning and assignment workspace combining manual canonical work tracking with an approval-first planning orchestrator.

Built on a single-origin **MERN + Remix** architecture:
- **Frontend:** React + Remix UI (`src/app/`) talking exclusively through the typed `WorkspaceApi` port (`src/adapters/`).
- **Shared Contracts & Pure Domain Rules:** Zod schemas, enums, error envelope, workflow state machine, hierarchy/DAG validation, leaf-only workload math, and RBAC matrix (`shared/`).
- **Backend API (Gate G2):** Express `/api/v1` modular API, official MongoDB Node.js driver with replica-set multi-document transactions, invite-only scrypt auth & Mongo-backed sessions, durable outbox, and authenticated scoped SSE (`server/`).

## Run locally (MongoDB — Gate G2)

1. Configure `.env` from `.env.example` with a MongoDB replica set URI (`MONGODB_URI`, e.g., MongoDB Atlas or `docker compose up -d` using `docker-compose.yml`).
2. Seed fresh Regista data:
   ```sh
   npm run seed:mongo
   ```
3. Start the Express + Remix development server with automatic rebuilds and browser updates:
   ```sh
   npm run dev
   ```
4. Open `http://127.0.0.1:3000` and sign in (e.g., `maya@studio.example` / `Password123!`).

To run in **G1 in-memory fixture mode** without MongoDB, set `REGISTA_DATA_MODE=fixture` in `.env`.
In-memory fixture edits can reset when a rebuild restarts the server.

## Plan with Reggie

Reggie needs MongoDB, `GEMINI_API_KEY` and `GEMINI_MODEL`. Admins and Project Leads can use it.

1. Open **New project** and describe the idea, or attach text files.
2. Check the project setup card and choose **Create project**.
3. Review the work plan. Edit it directly, or tell Reggie what to change.
4. Choose **Create issues**. Nothing reaches the board before this.

The conversation is saved and continues in the project's **Planner** tab. The code is in `server/modules/conversations/`, with the prompts in `prompts/planner.ts`. Change `PROMPT_VERSION` whenever you edit them. Server features that need a single JSON answer can call `generateGeminiJson` from `server/lib/gemini.ts`.

The **Reggie** button in the header opens a side panel for everyone. It answers questions about the page you have open, using only what you can see there, and can't change anything. Page names, suggestions and data live in `src/app/lib/page-info.ts` and `page-context.server.ts`.

If a reply fails, look for `[Regista] Reggie turn failed` in the server output. It shows the request ID, the failed stage and any provider status, without prompts, attachments or API keys. Fixture mode has no model, so New project shows the manual form and Planner shows the sample run.

## Validation commands

- `npm run check` — TypeScript type-check across `src/`, `shared/`, `server/`, and `tests/`
- `npm run lint` — ESLint (enforcing UI-to-API architectural boundaries)
- `npm run test:unit` — Vitest domain rules & fixture adapter tests
- `npm run test:integration` — Express + MongoDB replica-set integration tests (uses isolated `regista_integration_test` DB)
- `npm run build` — Build Tailwind CSS + Remix bundle
- `npm test` — Playwright end-to-end tests

See [docs/README.md](docs/README.md) for the full specifications, ADRs, and delivery gates.
