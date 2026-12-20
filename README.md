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

## Reggie project drafts

Open **New project → Create with Reggie**. In HTTP mode, choose **Accept and save brief** to store the title, brief, and input context in MongoDB. Reopen it from **Saved Reggie drafts** on the New project page. With `GEMINI_API_KEY` and `GEMINI_MODEL` configured, **Draft plan** sends the saved context to Gemini and saves the result. Regista assigns tasks using the authorized workspace roster, skills, and capacity. **Mark draft reviewed** saves title edits and review status. Publishing still requires a separate approval flow. Fixture mode uses sample workspace data in memory.

Server features can call `generateGeminiJson` from `server/lib/gemini.ts` with their own prompt and optional provider schema. Reggie requests JSON and validates it locally before saving. The server-side `projectDraftStore` reads and writes scoped draft contracts and their normalized work items and team records.

If a draft fails, match the request ID shown in Reggie with `[Regista] Gemini draft failed` in the development terminal. The log identifies the failure stage and any available provider status without printing prompts, attachments, or API keys.

## Validation commands

- `npm run check` — TypeScript type-check across `src/`, `shared/`, `server/`, and `tests/`
- `npm run lint` — ESLint (enforcing UI-to-API architectural boundaries)
- `npm run test:unit` — Vitest domain rules & fixture adapter tests
- `npm run test:integration` — Express + MongoDB replica-set integration tests (uses isolated `regista_integration_test` DB)
- `npm run build` — Build Tailwind CSS + Remix bundle
- `npm test` — Playwright end-to-end tests

See [docs/README.md](docs/README.md) for the full specifications, ADRs, and delivery gates.
