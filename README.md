# Regista

AI-assisted project planning and assignment workspace combining manual canonical work tracking with an approval-first planning orchestrator.

Currently at **Gate G1 (UI-First Interactive Workspace)** backed by a deterministic canonical fixture store (`shared/` + `src/adapters/fixture/`). Legacy starter Prisma/SQLite files remain in `src/infrastructure/db/` as baseline reference only until **Gate G2 (Express + MongoDB cutover)**.

## Run locally

From the Regista repository root:

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. You will land on `/sign-in`, where you can sign in with a seeded workspace email (e.g. `maya@studio.example`) or use the development-only fixture role picker (Workspace Admin/Lead, Frontend Member, Backend Member, QA Member with unknown capacity, or Read-only Viewer).

## Validation commands

- `npm run check` — TypeScript type-check across `src/`, `shared/`, and `tests/`
- `npm run lint` — ESLint (including UI architectural boundary enforcement)
- `npm run test:unit` — Vitest domain rules & `WorkspaceApi` adapter contract tests
- `npm run build` — Build Tailwind CSS + Remix bundle
- `npm test` — Playwright end-to-end tests

See [docs/README.md](docs/README.md) for the full specifications, ADRs, and delivery gates.
