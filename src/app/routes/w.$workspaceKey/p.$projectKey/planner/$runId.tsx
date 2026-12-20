import React, { useState } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import {
  Form,
  Link,
  useActionData,
  useCatch,
  useLoaderData,
  useOutletContext,
  useParams,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import cx from "classix";
import {
  FiAlertTriangle,
  FiArrowLeft,
  FiCheckCircle,
  FiRefreshCw,
  FiShield,
} from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import {
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_LABELS,
  STORY_POINT_SCALE,
  UNASSIGNED_REASON_LABELS,
} from "@shared/contracts";
import type {
  DraftPlanItem,
  EffectiveRole,
  IssuePriority,
  PlanRun,
  ProjectMemberDetail,
  StoryPointValue,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import {
  ErrorBanner,
  MemberAvatar,
  PlanStatusBadge,
  PointsChip,
  TypeIcon,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction<typeof loader> = ({ data }) => [
  {
    title: data?.title ? `${data.title} · Planner · Regista` : "Regista · Planner Run",
  },
];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  invariant(params.runId, "runId is required");
  const { api } = await requireAuthenticatedApi(request);
  // Live issues link to the conversation that planned them.
  if (api.conversations) {
    return redirect(`/w/${params.workspaceKey}/p/${params.projectKey}/planner?c=${encodeURIComponent(params.runId)}`);
  }
  try {
    const run = await api.getPlanRun(
      params.workspaceKey,
      params.projectKey,
      params.runId
    );
    return json<PlanRun>(run);
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  invariant(params.runId, "runId is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const intent = formData.get("_intent") as string;

  try {
    if (intent === "answerFinding") {
      await api.submitPlanAnswers(
        params.workspaceKey,
        params.projectKey,
        params.runId,
        [
          {
            findingId: formData.get("findingId") as string,
            action: (formData.get("resolutionAction") as "ANSWER" | "WAIVE") || "ANSWER",
            resolutionText: (formData.get("resolutionText") as string) || "",
          },
        ]
      );
      return json({ ok: true, notice: "Finding resolution recorded and plan updated." });
    }

    if (intent === "saveRevision") {
      const itemsJson = formData.get("itemsJson") as string;
      const items = JSON.parse(itemsJson) as DraftPlanItem[];
      const nextRev = await api.savePlanRevision(
        params.workspaceKey,
        params.projectKey,
        params.runId,
        items
      );
      return json({
        ok: true,
        notice: `Created immutable proposal revision v${nextRev.revision} and revalidated allocation ledger.`,
      });
    }

    if (intent === "recheck") {
      await api.validatePlanRun(
        params.workspaceKey,
        params.projectKey,
        params.runId
      );
      return json({
        ok: true,
        notice: "Rechecked against latest requirements and project context.",
      });
    }

    if (intent === "publish") {
      const revision = Number(formData.get("revision"));
      const proposalHash = formData.get("proposalHash") as string;
      const snapshotId = formData.get("snapshotId") as string;
      const acknowledgedWarnings = formData
        .getAll("acknowledgedWarnings")
        .map(String)
        .filter(Boolean);
      const idempotencyKey =
        (formData.get("idempotencyKey") as string) ||
        `pub_${params.runId}_v${revision}`;

      const pub = await api.publishPlanRun(
        params.workspaceKey,
        params.projectKey,
        params.runId,
        { revision, proposalHash, snapshotId, acknowledgedWarnings },
        idempotencyKey
      );
      return json({
        ok: true,
        notice: `Published ${pub.issueMapping.length} canonical work items atomically!`,
      });
    }

    if (intent === "cancel") {
      await api.cancelPlanRun(
        params.workspaceKey,
        params.projectKey,
        params.runId
      );
      return json({ ok: true, notice: "Planner run canceled. No issues were created." });
    }

    return json({ ok: false }, { status: 400 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

export function CatchBoundary() {
  const caught = useCatch();
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <ErrorBanner
        message={
          caught.status === 403
            ? "Access restricted: Only Project Leads or Admins can view unapproved planner runs."
            : "Planner run not found."
        }
      />
    </div>
  );
}

const STEPS = [
  { id: 1, label: "1. Brief & scope" },
  { id: 2, label: "2. Requirement review" },
  { id: 3, label: "3. Plan review" },
  { id: 4, label: "4. Allocation" },
  { id: 5, label: "5. Approval" },
] as const;

export default function PlannerRunDetailRoute() {
  const { workspaceKey, projectKey } = useParams();
  const run = useLoaderData<PlanRun>();
  const { role, members } = useOutletContext<{
    role: EffectiveRole;
    members: ProjectMemberDetail[];
  }>();
  const actionData = useActionData<{
    ok?: boolean;
    notice?: string;
    error?: { message: string };
  }>();

  const latestRev = run.revisions[run.revisions.length - 1] ?? null;
  const defaultStep =
    run.status === "NEEDS_INPUT"
      ? 2
      : run.status === "PUBLISHED"
        ? 5
        : latestRev
          ? 3
          : 1;
  const [step, setStep] = useState<number>(defaultStep);
  const [draftItems, setDraftItems] = useState<DraftPlanItem[]>(
    latestRev?.items ?? []
  );
  const [draftDirty, setDraftDirty] = useState(false);

  // Sync draft editor when a new revision arrives from loader
  React.useEffect(() => {
    if (latestRev) {
      setDraftItems(latestRev.items);
      setDraftDirty(false);
    }
  }, [latestRev?.id]);

  const canAct =
    canPerform(role, "PLANNER_RUN_AND_PUBLISH") &&
    run.status !== "PUBLISHED" &&
    run.status !== "CANCELED";
  const eligibleMembers = members.filter((m) => m.active && m.role !== "VIEWER");
  const base = `/w/${workspaceKey}/p/${projectKey}`;

  const updateDraftItem = (tempId: string, patch: Partial<DraftPlanItem>) => {
    setDraftDirty(true);
    setDraftItems((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item))
    );
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to={`${base}/planner`}
            className="inline-flex items-center gap-1.5 text-meta font-medium text-muted hover:text-ink"
          >
            <FiArrowLeft size={14} />
            Back to Planner runs
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-page font-semibold text-ink">{run.title}</h1>
            <PlanStatusBadge status={run.status} />
            {latestRev ? (
              <span className="rounded border border-line bg-surface-subtle px-2 py-0.5 font-sans text-meta font-semibold text-ink tabular-nums">
                Revision v{latestRev.revision}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-meta text-muted tabular-nums">
            Run <span className="font-sans font-medium text-ink">{run.id}</span> · Window{" "}
            <span className="font-sans tabular-nums">
              {run.windowStart} → {run.windowEnd}
            </span>{" "}
            · Snapshot <span className="font-sans font-medium text-ink">{run.snapshotId}</span>
          </p>
        </div>

        {canAct ? (
          <div className="flex items-center gap-2">
            {run.snapshotStale ? (
              <Form method="post">
                <input type="hidden" name="_intent" value="recheck" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded bg-brand px-3.5 py-2 text-table font-semibold text-brand-on hover:bg-brand-hover"
                >
                  <FiRefreshCw size={14} />
                  Recheck snapshot
                </button>
              </Form>
            ) : null}
            <Form method="post">
              <input type="hidden" name="_intent" value="cancel" />
              <button
                type="submit"
                className="rounded border border-line-strong bg-surface px-3 py-2 text-table font-medium text-muted hover:bg-danger-bg hover:text-danger"
              >
                Cancel run
              </button>
            </Form>
          </div>
        ) : null}
      </div>

      {/* Banners */}
      {run.errorMessage ? <ErrorBanner message={run.errorMessage} /> : null}
      {run.snapshotStale ? (
        <div
          role="alert"
          className="rounded-lg border border-caution bg-caution-bg px-4 py-3 text-body text-caution"
        >
          <div className="font-semibold">Stale snapshot detected — publish blocked</div>
          <ul className="mt-1 list-disc pl-5 text-table">
            {run.staleReasons.map((r, idx) => (
              <li key={idx}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {actionData?.error ? <ErrorBanner message={actionData.error.message} /> : null}
      {actionData?.notice ? (
        <div className="rounded-lg border border-success bg-success-bg px-4 py-2.5 text-body text-success">
          {actionData.notice}
        </div>
      ) : null}

      {/* 5-step stepper */}
      <nav
        aria-label="Planner workflow steps"
        className="flex items-center gap-1.5 overflow-x-auto rounded-lg border border-line bg-surface p-2"
      >
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={cx(
              "shrink-0 rounded px-3.5 py-2 text-table font-medium transition-colors",
              step === s.id
                ? "bg-brand-tint font-semibold text-brand"
                : "text-muted hover:bg-surface-subtle hover:text-ink"
            )}
          >
            {s.label}
          </button>
        ))}
      </nav>

      {/* STEP 1: Brief & Scope */}
      {step === 1 ? (
        <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
          <h2 className="text-section font-semibold text-ink">
            Input snapshot & scope boundaries
          </h2>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-table">
            <div className="rounded border border-line bg-surface-subtle p-3">
              <dt className="text-meta text-muted">Source doc revisions</dt>
              <dd className="mt-1 font-sans font-semibold text-ink tabular-nums">
                {run.sourceDocRevisionIds.join(", ") || "Draft brief"}
              </dd>
            </div>
            <div className="rounded border border-line bg-surface-subtle p-3">
              <dt className="text-meta text-muted">Planning window</dt>
              <dd className="mt-1 font-sans font-semibold text-ink tabular-nums">
                {run.windowStart} to {run.windowEnd}
              </dd>
            </div>
            <div className="rounded border border-line bg-surface-subtle p-3">
              <dt className="text-meta text-muted">Immutable revisions created</dt>
              <dd className="mt-1 font-sans font-semibold text-ink tabular-nums">
                {run.revisions.length}
              </dd>
            </div>
          </dl>
          <p className="text-meta text-muted">
            Manual workspace issues remain fully usable during planning. Zero canonical work items are created until explicit Lead approval in Step 5.
          </p>
        </section>
      ) : null}

      {/* STEP 2: Requirement Review / Clarifications */}
      {step === 2 ? (
        <section className="space-y-4">
          <div className="rounded-lg border border-line bg-surface p-5">
            <h2 className="text-section font-semibold text-ink">
              Requirement completeness findings ({run.findings.length})
            </h2>
            {run.findings.length === 0 ? (
              <p className="mt-2 text-body text-muted">
                Zero ambiguities or contradictions flagged for this snapshot. Proceed to Plan review.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {run.findings.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-lg border border-line bg-surface-subtle p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cx(
                            "rounded px-2 py-0.5 font-sans text-[11px] font-semibold",
                            f.severity === "BLOCKER"
                              ? "bg-danger-bg text-danger"
                              : f.severity === "WARNING"
                                ? "bg-caution-bg text-caution"
                                : "bg-info-bg text-info"
                          )}
                        >
                          {f.severity}
                        </span>
                        <span className="font-sans text-meta font-semibold text-ink">
                          {f.category}
                        </span>
                        {f.requirementRefs.map((ref) => (
                          <span
                            key={ref}
                            className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px] text-brand tabular-nums"
                          >
                            {ref}
                          </span>
                        ))}
                      </div>
                      <span className="font-sans text-meta text-muted">
                        Status: {f.status}
                      </span>
                    </div>

                    <p className="mt-2 text-table text-muted">
                      <strong>Evidence:</strong> {f.evidence}
                    </p>
                    <p className="mt-1 text-body font-medium text-ink">
                      {f.question}
                    </p>

                    {f.status !== "OPEN" ? (
                      <div className="mt-3 rounded border border-success bg-success-bg px-3 py-2 text-meta text-success">
                        <strong>{f.status}</strong> by {f.resolvedByName}: {f.resolutionText}
                      </div>
                    ) : canAct ? (
                      <Form method="post" className="mt-3 space-y-2">
                        <input type="hidden" name="_intent" value="answerFinding" />
                        <input type="hidden" name="findingId" value={f.id} />
                        <textarea
                          name="resolutionText"
                          rows={2}
                          required
                          defaultValue={f.suggestedAssumption ?? ""}
                          placeholder="Provide a decision, clarification, or explicit assumption..."
                          className="w-full rounded border border-line-strong bg-surface p-2 text-table text-ink"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            name="resolutionAction"
                            value="ANSWER"
                            className="rounded bg-brand px-3 py-1.5 text-meta font-semibold text-brand-on hover:bg-brand-hover"
                          >
                            Submit clarification
                          </button>
                          {f.waivable ? (
                            <button
                              type="submit"
                              name="resolutionAction"
                              value="WAIVE"
                              className="rounded border border-line-strong bg-surface px-3 py-1.5 text-meta font-medium text-ink hover:bg-surface-hover"
                            >
                              Waive with reason
                            </button>
                          ) : (
                            <span className="text-[11px] text-danger">
                              Non-waivable security/structural blocker
                            </span>
                          )}
                        </div>
                      </Form>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* STEP 3: Editable Plan Review */}
      {step === 3 ? (
        <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
          {!latestRev ? (
            <p className="text-body text-muted">
              No draft plan revision available yet. Resolve blocking findings in Step 2 first.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-section font-semibold text-ink">
                    Draft work breakdown (Revision v{latestRev.revision})
                  </h2>
                  <p className="text-meta text-muted tabular-nums">
                    Requirement coverage: {latestRev.coverage.mapped}/{latestRev.coverage.inScope} in-scope mapped ·{" "}
                    {latestRev.validation.blockingErrors.length} blocking errors ·{" "}
                    {latestRev.validation.warnings.length} warnings
                  </p>
                </div>

                {canAct ? (
                  <Form method="post">
                    <input type="hidden" name="_intent" value="saveRevision" />
                    <input
                      type="hidden"
                      name="itemsJson"
                      value={JSON.stringify(draftItems)}
                    />
                    <button
                      type="submit"
                      disabled={!draftDirty}
                      className="rounded bg-brand px-4 py-2 text-table font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50"
                    >
                      {draftDirty
                        ? `Save as revision v${latestRev.revision + 1}`
                        : "Revision saved"}
                    </button>
                  </Form>
                ) : null}
              </div>

              {latestRev.validation.blockingErrors.length > 0 ? (
                <div className="rounded border border-danger bg-danger-bg p-3 text-table text-danger">
                  {latestRev.validation.blockingErrors.map((e, i) => (
                    <div key={i}>{e}</div>
                  ))}
                </div>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="border-b border-line bg-surface-subtle text-meta font-semibold text-muted">
                    <tr>
                      <th className="px-3 py-2">Draft item</th>
                      <th className="px-3 py-2">Reqs & Deps</th>
                      <th className="px-3 py-2">Priority</th>
                      <th className="px-3 py-2">Points</th>
                      <th className="px-3 py-2">Proposed owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {draftItems.map((item) => (
                      <tr key={item.tempId} className="align-top">
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <TypeIcon type={item.type} showLabel />
                            <span className="font-sans text-[11px] text-muted tabular-nums">
                              {item.tempId}
                            </span>
                          </div>
                          {canAct ? (
                            <input
                              aria-label={`Title for ${item.tempId}`}
                              value={item.title}
                              onChange={(e) =>
                                updateDraftItem(item.tempId, { title: e.target.value })
                              }
                              className="mt-1 w-full rounded border border-line-strong bg-surface px-2 py-1 text-table font-semibold text-ink"
                            />
                          ) : (
                            <div className="mt-1 text-table font-semibold text-ink">
                              {item.title}
                            </div>
                          )}
                          <p className="mt-1 text-meta text-muted">
                            {item.estimateReason}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-meta">
                          <div className="flex flex-wrap gap-1">
                            {item.requirementIds.map((req) => (
                              <span
                                key={req}
                                className="rounded bg-surface-subtle px-1.5 py-0.5 font-sans text-[11px] text-brand tabular-nums"
                              >
                                {req}
                              </span>
                            ))}
                          </div>
                          {item.dependsOnTempIds.length > 0 ? (
                            <div className="mt-1 font-sans text-[11px] text-muted tabular-nums">
                              Depends: {item.dependsOnTempIds.join(", ")}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <select
                            aria-label={`Priority for ${item.tempId}`}
                            disabled={!canAct}
                            value={item.priority}
                            onChange={(e) =>
                              updateDraftItem(item.tempId, {
                                priority: e.target.value as IssuePriority,
                              })
                            }
                            className="rounded border border-line-strong bg-surface px-2 py-1 text-meta text-ink disabled:bg-surface-subtle"
                          >
                            {ISSUE_PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {ISSUE_PRIORITY_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-3">
                          {item.type === "EPIC" ? (
                            <PointsChip points={null} />
                          ) : (
                            <select
                              aria-label={`Story points for ${item.tempId}`}
                              disabled={!canAct}
                              value={item.storyPoints ?? ""}
                              onChange={(e) =>
                                updateDraftItem(item.tempId, {
                                  storyPoints: e.target.value
                                    ? (Number(e.target.value) as StoryPointValue)
                                    : null,
                                })
                              }
                              className="rounded border border-line-strong bg-surface px-2 py-1 font-sans text-meta text-ink tabular-nums disabled:bg-surface-subtle"
                            >
                              <option value="">—</option>
                              {STORY_POINT_SCALE.map((pt) => (
                                <option key={pt} value={pt}>
                                  {pt} pts
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {item.type === "EPIC" ? (
                            <span className="text-meta text-muted">Container</span>
                          ) : (
                            <div>
                              <select
                                aria-label={`Assignee for ${item.tempId}`}
                                disabled={!canAct}
                                value={item.assigneeId ?? ""}
                                onChange={(e) =>
                                  updateDraftItem(item.tempId, {
                                    assigneeId: e.target.value || null,
                                    unassignedReason: e.target.value
                                      ? null
                                      : "NO_ELIGIBLE_MEMBER",
                                  })
                                }
                                className="rounded border border-line-strong bg-surface px-2 py-1 text-meta text-ink disabled:bg-surface-subtle"
                              >
                                <option value="">Unassigned</option>
                                {eligibleMembers.map((m) => (
                                  <option key={m.userId} value={m.userId}>
                                    {m.user.name}
                                  </option>
                                ))}
                              </select>
                              {item.unassignedReason ? (
                                <div className="mt-1 text-[11px] font-medium text-caution">
                                  {UNASSIGNED_REASON_LABELS[item.unassignedReason]}
                                </div>
                              ) : item.assignmentReason ? (
                                <div className="mt-1 text-[11px] text-muted">
                                  {item.assignmentReason}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : null}

      {/* STEP 4: Capacity Allocation Ledger */}
      {step === 4 ? (
        <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
          <div>
            <h2 className="text-section font-semibold text-ink">
              Capacity-aware allocation ledger
            </h2>
            <p className="mt-1 text-meta text-muted">
              Deterministic placement checks explicit skills and remaining window points; unknown capacities stay unassigned rather than guessed.
            </p>
          </div>
          {!latestRev || latestRev.allocationLedger.length === 0 ? (
            <p className="text-body text-muted">No allocation ledger generated for this run.</p>
          ) : (
            <div className="divide-y divide-line">
              {latestRev.allocationLedger.map((row) => (
                <div
                  key={row.userId}
                  className="flex flex-wrap items-center justify-between gap-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <MemberAvatar
                      initials={row.initials}
                      name={row.userName}
                      color={row.avatarColor}
                      src={row.avatarUrl}
                      size="sm"
                    />
                    <div>
                      <div className="text-body font-semibold text-ink">
                        {row.userName}
                      </div>
                      <div className="font-sans text-[11px] text-muted">
                        Skills: {row.skills.join(", ")}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-sans text-meta tabular-nums">
                    <span className="rounded border border-line bg-surface-subtle px-2.5 py-1">
                      Base: {row.baselineCommittedPoints} pts
                    </span>
                    <span className="rounded border border-brand bg-brand-tint px-2.5 py-1 text-brand font-semibold">
                      + Proposed: {row.proposedPoints} pts
                    </span>
                    {row.usableCapacity === null || row.residualPoints === null ? (
                      <span className="inline-flex items-center gap-1 rounded bg-caution-bg px-2.5 py-1 font-semibold text-caution">
                        <FiAlertTriangle size={12} />
                        Residual: Unknown
                      </span>
                    ) : (
                      <span
                        className={cx(
                          "rounded px-2.5 py-1 font-semibold",
                          row.overloaded
                            ? "bg-danger-bg text-danger"
                            : "bg-success-bg text-success"
                        )}
                      >
                        Residual: {row.residualPoints} / {row.usableCapacity} pts
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* STEP 5: Exact Revision Approval & Publish */}
      {step === 5 ? (
        <section className="rounded-lg border border-line bg-surface p-5 space-y-5">
          {run.publication ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-section font-semibold text-success">
                <FiCheckCircle size={20} />
                Published revision v{run.publication.revision} atomically
              </div>
              <p className="text-body text-muted">
                Approved by <strong>{run.publication.approvedByName}</strong> at{" "}
                <span className="font-sans tabular-nums">{run.publication.publishedAt}</span>. Created{" "}
                <strong className="font-sans tabular-nums">{run.publication.issueMapping.length}</strong>{" "}
                canonical issues with immutable provenance.
              </p>
              <div className="flex flex-wrap gap-2">
                {run.publication.issueMapping.map((m) => (
                  <Link
                    key={m.issueId}
                    to={`${base}/issues/${m.issueKey}`}
                    className="rounded border border-line bg-surface-subtle px-2.5 py-1 font-sans text-meta font-semibold text-brand tabular-nums hover:border-brand"
                  >
                    {m.issueKey}
                  </Link>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  to={`${base}/board?planRunId=${run.id}`}
                  className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
                >
                  View published items on Board
                </Link>
                <Link
                  to={`${base}/list?planRunId=${run.id}`}
                  className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-semibold text-ink hover:bg-surface-subtle"
                >
                  View in Work List
                </Link>
              </div>
            </div>
          ) : !latestRev ? (
            <p className="text-body text-muted">
              Complete requirement review before approving a proposal revision.
            </p>
          ) : (
            <Form method="post" className="space-y-4">
              <input type="hidden" name="_intent" value="publish" />
              <input type="hidden" name="revision" value={latestRev.revision} />
              <input
                type="hidden"
                name="proposalHash"
                value={latestRev.proposalHash}
              />
              <input type="hidden" name="snapshotId" value={run.snapshotId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={`pub_${run.id}_v${latestRev.revision}`}
              />

              <div className="flex items-center gap-2 text-section font-semibold text-ink">
                <FiShield size={18} className="text-brand" />
                Approve & publish immutable revision v{latestRev.revision}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-table tabular-nums">
                <div className="rounded border border-line bg-surface-subtle p-3">
                  <div className="text-meta text-muted">Work items to create</div>
                  <div className="mt-1 font-sans text-section font-semibold text-ink tabular-nums">
                    {latestRev.items.length}
                  </div>
                </div>
                <div className="rounded border border-line bg-surface-subtle p-3">
                  <div className="text-meta text-muted">Proposal hash</div>
                  <div className="mt-1 truncate font-mono text-meta font-semibold text-ink">
                    {latestRev.proposalHash}
                  </div>
                </div>
                <div className="rounded border border-line bg-surface-subtle p-3">
                  <div className="text-meta text-muted">Blocking errors</div>
                  <div
                    className={cx(
                      "mt-1 font-sans text-section font-semibold tabular-nums",
                      latestRev.validation.blockingErrors.length > 0
                        ? "text-danger"
                        : "text-success"
                    )}
                  >
                    {latestRev.validation.blockingErrors.length}
                  </div>
                </div>
              </div>

              {latestRev.validation.warnings.length > 0 ? (
                <div className="rounded-lg border border-caution bg-caution-bg p-4 space-y-2.5">
                  <div className="text-table font-semibold text-caution">
                    Acknowledge warnings before publishing ({latestRev.validation.warnings.length})
                  </div>
                  {latestRev.validation.warnings.map((w) => (
                    <label
                      key={w.id}
                      className="flex cursor-pointer items-start gap-2.5 text-table text-ink"
                    >
                      <input
                        type="checkbox"
                        name="acknowledgedWarnings"
                        value={w.id}
                        required
                        className="mt-1 h-4 w-4 accent-brand"
                      />
                      <span>{w.message}</span>
                    </label>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="text-meta text-muted">
                  Idempotent commit: repeated clicks with this revision return the exact same created issues.
                </p>
                <button
                  type="submit"
                  disabled={
                    !canAct ||
                    draftDirty ||
                    run.snapshotStale ||
                    latestRev.validation.blockingErrors.length > 0
                  }
                  className="rounded bg-brand px-5 py-2.5 text-body font-semibold text-brand-on hover:bg-brand-hover disabled:opacity-50"
                >
                  Approve & publish to workspace
                </button>
              </div>
              {draftDirty ? (
                <p className="text-meta text-caution">
                  Save your edits in Step 3 as a new revision before approving.
                </p>
              ) : null}
            </Form>
          )}
        </section>
      ) : null}
    </div>
  );
}
