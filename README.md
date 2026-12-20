# Regista

Regista is an AI-assisted project planning and assignment workspace. Teams track work in a canonical issue model and can use Reggie to draft plans for human review. Planner output requires explicit approval before issues are created.

## Live demo

[Open the Regista live demo](https://regista-xi.vercel.app/w/studio/p/TAXAI/overview)

## Product overview

- **Work tracking:** Projects, issues, workflow state, dependencies, hierarchy, and workload views use one canonical issue model.
- **Planning:** Reggie helps draft and refine project plans. A plan is reviewed and edited before the user chooses to create issues.
- **Access control:** Workspace roles govern access to projects and planning features.
- **Live application:** The Express API and Remix application are served from one origin. The HTTP adapter uses MongoDB; an in-memory fixture adapter supports deterministic development and UI work.

## User-access

Use the following account on the configured Regista demo deployment:

| Field | Value |
| --- | --- |
| Username | `test@regista.dev` |
| Password | `TestPass123!` |

## Technology and repository layout

- `src/app/` — Remix routes, application shell, and feature UI.
- `src/adapters/` — typed `WorkspaceApi` implementations for HTTP and fixture modes.
- `src/domain/` — UI-facing domain helpers and view models.
- `shared/contracts/` — shared Zod schemas, DTOs, enums, and API contracts.
- `shared/domain/` — pure business rules for workflows, dependencies, hierarchy, workload, and permissions.
- `server/modules/` — Express API modules and planner/conversation services.
- `server/db/` — MongoDB connection, persistence, and development seed logic.
- `server/lib/` and `server/middleware/` — shared server utilities and request middleware.
- `tests/unit/` — domain, contract, adapter, conversation, and UI-supporting unit tests.
- `tests/integration/` — API and MongoDB integration tests.
- `src/app/**/*.spec.ts` — Playwright browser tests (configured for Chromium, Firefox, and WebKit).
- `docs/` — product specifications, architecture decisions, and delivery guidance.

UI routes and components must access workspace data through `WorkspaceApi`. Shared business rules belong in `shared/domain/` so fixture and HTTP-backed behavior follow the same invariants.

## Local development

### Prerequisites

- Node.js compatible with the project toolchain and npm.
- MongoDB replica set for HTTP mode. Use a local deployment or MongoDB Atlas.

Install the locked dependencies:

```sh
npm ci
```

Copy `.env.example` to `.env` and configure `MONGODB_URI`, `MONGODB_DB_NAME`, and a strong `SESSION_SECRET`. The default `REGISTA_DATA_MODE=http` uses the Express API and MongoDB.

Seed development data and start the app:

```sh
npm run seed:mongo
npm run dev
```

Open <http://127.0.0.1:3000>. The local seed script creates `maya@studio.example` with password `Password123!`; these are development-only credentials.

For UI and fixture work without MongoDB, set `REGISTA_DATA_MODE=fixture` in `.env`, then run `npm run dev`. Fixture data is in memory and may reset when the development server restarts. Reggie’s live generation requires `GEMINI_API_KEY` and `GEMINI_MODEL`; fixture mode does not provide live model generation.

## Testing and verification

Run the checks appropriate to the change. `npm run test-all` runs type-checking, lint, unit tests, and Playwright tests in sequence; it does not include MongoDB integration tests or the production build.

```sh
npm run type-check
npm run lint
npm run test:unit
npm run test:integration
npm test
npm run build
```

- `npm run type-check` (also available as `npm run check`) runs TypeScript with no output emitted.
- `npm run lint` checks `src/`, `shared/`, and `server/` with ESLint.
- `npm run test:unit` runs Vitest tests under `tests/unit/`.
- `npm run test:integration` runs Vitest API/database integration tests. Configure a disposable MongoDB replica set and test database first; do not point integration tests at production or personal data.
- `npm test` runs Playwright tests under `src/app/` against `http://127.0.0.1:3000`. Start `npm run dev` in another terminal first; the Playwright web server is not started by the current config. Install the project’s Playwright browsers if they are not already available.
- `npm run build` builds the CSS, Remix application, and bundled server.

When adding tests, first confirm the behavior and fixture relationships in the implementation, then inspect existing assertions for overlap. Each new test should prove a distinct business rule with valid setup and a specific expected result. Treat AI-generated reviews or test snippets as proposals until checked against the repository and executed. A generated snippet is not evidence of test success or increased coverage. Report the exact commands and outcomes, and do not claim live AI behavior from fixture-mode checks.

The test tooling and prior test-generation review are documented in [`code0-usage.md`](code0-usage.md). See [`docs/README.md`](docs/README.md) for specifications, architecture decisions, and delivery gates.

## Reggie planning flow

Reggie is available to Admins and Project Leads when MongoDB and the Gemini server settings are configured. Start a project plan, review and edit the proposed work breakdown, then explicitly create the issues. Planner conversations are handled in `server/modules/conversations/`; prompt changes should update the associated prompt version.

The header Reggie assistant answers questions using the current page context and does not modify issues. Server-side generation failures are logged with a request ID and stage information; secrets and prompt contents are not included in those logs.

## Deployment notes

The app is deployed as a single Express application. `npm run build` creates the server bundle consumed by the root `index.js` entry point. Configure the MongoDB connection, database name, session secret, and Gemini settings in the deployment environment. Use separate databases for preview and production, and configure MongoDB network access for the deployment platform.

Do not use seeded development accounts on a public deployment. Rotate or disable demo credentials when the evaluation window ends, and never commit real environment secrets. Check `/healthz` and `/readyz` after deployment.
