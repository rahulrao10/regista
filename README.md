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
3. Build and start the single-origin Express + Remix server:
   ```sh
   npm run dev
   ```
4. Open `http://127.0.0.1:3000` and sign in (e.g., `maya@studio.example` / `Password123!`).

To run in **G1 in-memory fixture mode** without MongoDB, set `REGISTA_DATA_MODE=fixture` in `.env`.

## Validation commands

- `npm run check` — TypeScript type-check across `src/`, `shared/`, `server/`, and `tests/`
- `npm run lint` — ESLint (enforcing UI-to-API architectural boundaries)
- `npm run test:unit` — Vitest domain rules & fixture adapter tests
- `npm run test:integration` — Express + MongoDB replica-set integration tests (uses isolated `regista_integration_test` DB)
- `npm run build` — Build Tailwind CSS + Remix bundle
- `npm test` — Playwright end-to-end tests

See [docs/README.md](docs/README.md) for the full specifications, ADRs, and delivery gates.
