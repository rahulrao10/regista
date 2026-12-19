# ADR-0007 — Durable planner runs, idempotent publication and event outbox

- Status: Accepted
- Date: 2026-12-19 (Accepted 2026-12-20)
- Reviewer/approval: Project Owner
- Related: [Technical architecture](../specs/05_TECHNICAL_ARCHITECTURE.md), [Orchestrator](../specs/04_ORCHESTRATOR_SPECIFICATION.md)

## Context

Planning can take longer than interactive requests. Workers may crash, users can retry, and concurrent changes can make a plan invalid. UI updates and notifications must reflect committed facts.

## Decision

Maintain durable Mongo run records with state transitions, leased worker claims, fencing token and bounded retry/repair. API responds with run ID; clients poll or use authenticated SSE. Store revisions and snapshots separately. Publish a bounded approved plan through an idempotent multi-document transaction: validate current source/roles/versions/capacity, generate keys, insert issues/edges/history and publication mapping, write outbox records. Deduplicate retries by run and idempotency key. Emit events only after commit, with replay or refetch on reconnect. LLM calls outside the transaction.

## Alternatives considered

- Synchronous LLM endpoint: fragile long requests and bad cancellation behavior.
- Add Redis/BullMQ/Kafka immediately: unnecessary infrastructure for proposed pilot; reassess throughput.
- Direct partial issue creates followed by notifications: hard to recover; duplicates possible.

## Consequences

Mongo replica set, indexes, guard records, lease expiry and outbox processing need integration tests. Transaction workload must be bounded. SSE reconnect/fallback and idempotent notifications require explicit handling. A more specialized queue can be introduced when workload warrants it.

## Validation / revisit trigger

Exercise worker crash/cancel/retry, repeated publish, conflicting versions and capacity, partial failure, outbox replay and revoked access. Measure queue latency and throughput after pilot; migrate queue only with evidence.
