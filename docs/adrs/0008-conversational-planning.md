# ADR-0008 — Conversational planning with Reggie

- Status: Proposed
- Date: 2026-12-20
- Reviewer/approval: Pending
- Related specifications: [UI/UX](../specs/03_UI_UX_SPECIFICATION.md), [Orchestrator](../specs/04_ORCHESTRATOR_SPECIFICATION.md), [Technical architecture](../specs/05_TECHNICAL_ARCHITECTURE.md)
- Supersedes: None. Builds on [ADR-0005](0005-approval-first-orchestration.md), [ADR-0006](0006-capacity-aware-allocation.md) and [ADR-0007](0007-durable-jobs-and-events.md).

## Context

Project drafting looked like a chat, but typed messages were matched by fixed rules and never reached the model. History lived in the browser, the flow never created a project or team, and a reviewed plan could not become issues. The specifications described a step-by-step planner and excluded a generic chatbot.

## Decision

Planning happens in one saved conversation that starts on New project and continues in the project's Planner tab.

- **The model proposes; people decide.** Reggie can look things up and show cards. Creating a project, saving edits and publishing issues are user actions that the model has no tool for.
- **Regista owns the facts.** IDs, keys, assignees, capacity, totals and dependency checks are computed in code and rechecked when publishing.
- **MongoDB is the source of truth.** Messages, steps and cards are typed parts saved as they happen. Live events only show them sooner.
- **Turns run in the API process** with a lease, instead of in a separate worker. A lost turn expires and can be retried.
- **Nothing is faked.** Steps are real tool calls, and failures are shown as failures, never replaced with prepared text. Prompts, tool names and raw provider data are never sent to the browser.

## Alternatives considered

- **Planner worker and job queue (ADR-0003, ADR-0007):** better for long jobs, but more to operate than replies that take seconds need. The saved turn and lease make a later move possible.
- **Streaming text now:** deferred. The message format and event channel already allow it.
- **Storing raw provider messages:** rejected. They are needed only within a turn, and dropping them keeps provider data out of storage.
- **Dividing capacity by day for partly overlapping windows:** rejected, because spec 04 does not allow invented points per day.

## Consequences

Planning is simpler to start and easy to correct in plain language, and its history can be reviewed. Conversations are private to their owner, so teammates see the resulting issues but not the discussion.

Requirement-level coverage, findings with waivers, and replanning diffs from spec 04 are not part of this decision and remain open. Live events use an in-process bus, so several API servers would need a shared one; until then the browser falls back to polling.

## Validation / revisit trigger

Tests cover private access, duplicate and parallel messages, stop, expired leases, live steps, one-time publication and stale plans. Revisit when replies regularly exceed the lease, when the API runs on several servers, or when teams need shared conversations.
