# Repository Guidelines

## Project Structure

Regista is an AI-assisted project planning and assignment workspace. The current checkout contains planning documents under `docs/`. Start at [the documentation index](docs/README.md). The numbered files in `docs/specs/` define product scope, functional requirements, UI behavior, orchestration, technical contracts, and delivery gates. `docs/adrs/` records proposed architecture decisions and their review status.

The proposed layout puts the React UI in `src/`, Express and the planner worker in `server/`, shared TypeScript contracts and domain logic in `shared/`, and integration and end-to-end tests in `tests/`. Application code, tests, and assets have yet to land.

## Local Development and Validation

Run `git ls-files` to inventory the checkout and `git diff --check` to check edits for whitespace errors. Regista has no package manifest or runnable build, lint, or test commands yet. Follow [the G0 baseline checklist](docs/specs/06_IMPLEMENTATION_PLAN.md) before reusing starter code or assets. Record the starter commit and verify permissions and lockfile before running its documented setup and validation commands.

## Style and Naming

Match the surrounding Markdown headings, lists, and tables. Keep specification filenames in the `NN_TOPIC.md` pattern and ADR filenames in the `NNNN-short-title.md` pattern. Use [the ADR template](docs/adrs/TEMPLATE.md) for new decisions and link any accepted ADR it supersedes. Once implementation begins, use shared TypeScript contracts for fixture and live adapters and follow the formatter and lint configuration when added.

## Testing

Use the implementation plan’s `AT-*` acceptance cases to identify required coverage. The plan calls for adapter contract tests, MongoDB replica-set integration tests, and Playwright end-to-end tests. Record fixtures, expected and actual outcomes, and pass, fail, or not-run status. Include logs or screenshots where they help verify results.

## Commits and Pull Requests

Use a short imperative subject. Both existing commits use the `docs:` prefix, as in `docs: initialize Regista documentation index`. Summarize the change and validation in the PR. Link applicable tickets, functional requirements, UI screens, and acceptance cases. Update the owning spec when behavior changes and attach screenshots for visible changes where useful.
