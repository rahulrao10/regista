import React, { useState } from "react";
import type { LoaderFunction, V2_MetaFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Link, useLoaderData, useOutletContext, useParams } from "@remix-run/react";
import invariant from "tiny-invariant";
import { FiAlertTriangle, FiArrowRight, FiCpu, FiPlus } from "react-icons/fi";
import {
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import {
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUS_LABELS,
} from "@shared/contracts";
import type {
  EffectiveRole,
  IssuePriority,
  IssueStatus,
  OverviewMetrics,
  Project,
  ProjectMemberDetail,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { MemberLink } from "@app/ui/regista/member-link";
import {
  EmptyState,
  MemberAvatar,
  PlanStatusBadge,
  StatusBadge,
  TypeIcon,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista · Project Overview" }];

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  try {
    const metrics = await api.getOverview(params.workspaceKey, params.projectKey);
    return json<OverviewMetrics>(metrics);
  } catch (err) {
    throwLoaderApiError(err);
  }
};

const STATUS_BAR_COLORS: Record<IssueStatus, string> = {
  TODO: "bg-line-strong",
  IN_PROGRESS: "bg-accent-teal",
  IN_REVIEW: "bg-accent-coral",
  DONE: "bg-status-done",
  CLOSED: "bg-status-closed",
};

const STATUS_TILE_COLORS: Record<IssueStatus, string> = {
  TODO: "border-line bg-status-todo-bg hover:border-status-todo",
  IN_PROGRESS: "border-status-progress/30 bg-status-progress-bg hover:border-status-progress",
  IN_REVIEW: "border-status-review/30 bg-status-review-bg hover:border-status-review",
  DONE: "border-status-done/30 bg-status-done-bg hover:border-status-done",
  CLOSED: "border-line bg-status-closed-bg hover:border-status-closed",
};

const PRIORITY_BAR_COLORS: Record<IssuePriority, string> = {
  HIGHEST: "bg-danger",
  HIGH: "bg-accent-coral",
  MEDIUM: "bg-[var(--regista-prio-medium-border)]",
  LOW: "bg-brand",
  LOWEST: "bg-line-strong",
};

const TONES = {
  blue: { box: "border-brand/30 bg-brand-tint", hover: "hover:border-brand", text: "text-brand" },
  red: { box: "border-danger/30 bg-danger-bg", hover: "hover:border-danger", text: "text-danger" },
  amber: { box: "border-caution/30 bg-caution-bg", hover: "hover:border-caution", text: "text-caution" },
  violet: { box: "border-reggie/30 bg-reggie-tint", hover: "hover:border-reggie", text: "text-reggie" },
  neutral: { box: "border-line bg-surface-subtle", hover: "hover:border-brand", text: "text-ink" },
};
type Tone = keyof typeof TONES;

export default function OverviewRoute() {
  const { workspaceKey, projectKey } = useParams();
  const metrics = useLoaderData<OverviewMetrics>();
  const { project, role, members, openCreateIssue } = useOutletContext<{
    project: Project;
    role: EffectiveRole;
    members: ProjectMemberDetail[];
    openCreateIssue: () => void;
  }>();

  const [workloadMode, setWorkloadMode] = useState<"points" | "count">("points");
  const canLeadPlan = canPerform(role, "PLANNER_RUN_AND_PUBLISH");
  const canSeeCapacity = canPerform(role, "CAPACITY_VIEW_DETAILED");
  const base = `/w/${workspaceKey}/p/${projectKey}`;
  const workloadOf = (row: OverviewMetrics["workload"][number]) =>
    workloadMode === "points" ? row.estimatedPoints : row.openLeafCount;
  // Former members stay as plain names, because their profile may not be available.
  const current = new Map(members.filter(({ active }) => active).map(({ userId, user }) => [userId, user]));
  const maxWorkload = Math.max(1, ...metrics.workload.map(workloadOf));

  if (metrics.totalInScope === 0) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <EmptyState
          title={`No work in ${project.name} yet`}
          description="Create your first manual issue or author project requirements to generate a reviewable plan."
          action={
            <>
              {canPerform(role, "ISSUE_CREATE") && project.active ? (
                <button
                  type="button"
                  onClick={openCreateIssue}
                  className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
                >
                  Create first issue
                </button>
              ) : null}
              {canLeadPlan && project.active ? (
                <Link
                  to={`${base}/requirements`}
                  className="rounded border border-line-strong bg-surface px-4 py-2 text-body font-semibold text-ink hover:bg-surface-subtle"
                >
                  Add requirements
                </Link>
              ) : null}
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      {/* 4 Rolling 7d Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Completed (last 7d)"
          icon="completed"
          value={metrics.counters.completedLast7d}
          subtitle={`Ref date ${metrics.windowReferenceDate}`}
          to={`${base}/list?status=DONE`}
          accent="text-success"
        />
        <KpiCard
          label="Updated (last 7d)"
          icon="updated"
          value={metrics.counters.updatedLast7d}
          subtitle="Unique edited items"
          to={`${base}/list?sort=updatedAt&sortDir=desc`}
        />
        <KpiCard
          label="Created (last 7d)"
          icon="created"
          value={metrics.counters.createdLast7d}
          subtitle="All in-scope types"
          to={`${base}/list?sort=createdAt&sortDir=desc`}
        />
        <KpiCard
          label="Due next 7d"
          icon="due-next-7d"
          value={metrics.counters.dueNext7d}
          subtitle={
            metrics.counters.overdueCount > 0
              ? `${metrics.counters.overdueCount} overdue separately`
              : "Zero overdue"
          }
          to={
            metrics.counters.overdueCount > 0
              ? `${base}/list?overdue=true`
              : `${base}/list?sort=dueDate`
          }
          accent={metrics.counters.overdueCount > 0 ? "text-danger" : undefined}
        />
      </div>

      {/* Row 2: Delivery Status (7 cols) + Planning Attention (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="flex flex-col rounded-lg border border-line bg-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-section font-semibold text-ink">Delivery status</h2>
            <span className="font-sans text-meta text-muted tabular-nums">
              {metrics.totalInScope} total items (incl. Epics)
            </span>
          </div>

          <div
            className="mt-4 flex h-10 gap-0.5 overflow-hidden rounded"
            role="group"
            aria-label="Status distribution bar"
          >
            {metrics.statusDistribution.map((seg) =>
              seg.count > 0 ? (
                <Link
                  key={seg.status}
                  to={`${base}/list?status=${seg.status}`}
                  style={{ flexGrow: seg.count }}
                  aria-label={`${ISSUE_STATUS_LABELS[seg.status]}: ${seg.count} (${seg.percent}%)`}
                  className={`basis-0 ${STATUS_BAR_COLORS[seg.status]} transition-opacity hover:opacity-80`}
                  title={`${ISSUE_STATUS_LABELS[seg.status]}: ${seg.count} (${seg.percent}%)`}
                />
              ) : null
            )}
          </div>

          <div className="mt-3 grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5">
            {metrics.statusDistribution.map((seg) => (
              <Link
                key={seg.status}
                to={`${base}/list?status=${seg.status}`}
                className={`flex flex-col justify-between gap-3 rounded border p-3 transition-colors last:col-span-2 sm:last:col-span-1 ${
                  STATUS_TILE_COLORS[seg.status]
                }`}
              >
                <StatusBadge status={seg.status} className="!bg-transparent !px-0" />
                <div className="tabular-nums">
                  <div className="text-page font-semibold text-ink">{seg.count}</div>
                  <div className="text-meta text-muted">{seg.percent}% of work</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Planning Attention */}
        <section className="flex flex-col justify-between rounded-lg border border-line bg-surface p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-section font-semibold text-ink">
                <FiCpu size={17} className="text-reggie" aria-hidden="true" />
                Planning attention
              </h2>
              {metrics.planningAttention.latestRunStatus ? (
                <PlanStatusBadge status={metrics.planningAttention.latestRunStatus} />
              ) : null}
            </div>

            {metrics.planningAttention.latestRunTitle ? (
              <p className="mt-2 text-table text-muted">
                Latest run:{" "}
                <span className="font-semibold text-ink">
                  {metrics.planningAttention.latestRunTitle}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-table text-muted">
                No planner run executed yet for this project.
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <AttentionTile
                label="Blocked leaves"
                value={metrics.planningAttention.blockedLeafCount}
                tone="red"
                to={`${base}/list?blocked=true`}
              />
              <AttentionTile
                label="Unassigned leaves"
                value={metrics.planningAttention.unassignedLeafCount}
                tone="amber"
                to={`${base}/list?assignee=__UNASSIGNED__`}
              />
              <AttentionTile
                label="Unestimated leaves"
                value={metrics.planningAttention.unestimatedLeafCount}
                tone="blue"
              />
              <AttentionTile
                label="Blocking gaps"
                value={metrics.planningAttention.pendingBlockersCount}
                tone="violet"
              />
            </div>
          </div>

          <div className="mt-4 border-t border-line pt-3">
            {canLeadPlan ? (
              <Link
                to={
                  metrics.planningAttention.latestRunId
                    ? `${base}/planner/${metrics.planningAttention.latestRunId}`
                    : `${base}/planner`
                }
                className="inline-flex items-center gap-1.5 text-table font-semibold text-brand hover:underline"
              >
                <span>
                  {metrics.planningAttention.latestRunId
                    ? "Open latest planner run"
                    : "Check project requirements"}
                </span>
                <FiArrowRight size={14} />
              </Link>
            ) : (
              <span className="text-meta text-muted">
                Project Leads review and approve planner drafts before publication.
              </span>
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Priority + Type Distribution (6 cols) + Recent Activity (6 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-5 lg:col-span-6">
          <div>
            <h2 className="text-section font-semibold text-ink">Priority distribution</h2>
            <div className="mt-3 space-y-2">
              {metrics.priorityDistribution.map((row) => (
                <Link
                  key={row.priority}
                  to={`${base}/list?priority=${row.priority}`}
                  className="group flex items-center gap-3 text-table"
                >
                  <span className="w-20 shrink-0 text-meta font-medium text-ink group-hover:text-brand">
                    {ISSUE_PRIORITY_LABELS[row.priority]}
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className={`h-full rounded-full ${PRIORITY_BAR_COLORS[row.priority]}`}
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-sans text-meta text-muted tabular-nums">
                    {row.count} ({row.percent}%)
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div className="flex flex-1 flex-col border-t border-line pt-4">
            <h2 className="text-section font-semibold text-ink">Work item types</h2>
            <div className="mt-3 grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
              {metrics.typeDistribution.map((row) => (
                <Link
                  key={row.type}
                  to={`${base}/list?type=${row.type}`}
                  className="flex items-center justify-between rounded border border-line bg-surface-subtle px-3 py-2 text-meta hover:border-brand"
                >
                  <TypeIcon type={row.type} showLabel />
                  <span className="font-sans text-muted tabular-nums">
                    {row.count} ({row.percent}%)
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-line bg-surface p-5 lg:col-span-6">
          <h2 className="text-section font-semibold text-ink">Recent activity</h2>
          <div className="mt-3 max-h-80 divide-y divide-line overflow-y-auto">
            {metrics.recentActivity.length === 0 ? (
              <p className="py-6 text-center text-meta text-muted">No activity recorded yet.</p>
            ) : (
              metrics.recentActivity.map((ev) => (
                <div key={ev.id} className="py-2.5 text-table">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate">
                      <ActorName id={ev.actorId} name={ev.actorName} people={current} />{" "}
                      {ev.action === "ISSUE_CREATED" ? (
                        <span className="mx-0.5 inline-flex items-center gap-1 rounded bg-brand-tint px-2 py-0.5 text-meta font-semibold text-brand">
                          <FiPlus size={11} aria-hidden="true" />
                          Created
                        </span>
                      ) : (
                        <span className="text-muted">
                          {ev.action.toLowerCase().replace(/_/g, " ")}
                        </span>
                      )}{" "}
                      {ev.issueKey ? (
                        <Link
                          to={`${base}/issues/${ev.issueKey}`}
                          className="font-sans font-semibold text-brand tabular-nums hover:underline"
                        >
                          {ev.issueKey}
                        </Link>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-sans text-[11px] text-muted tabular-nums">
                      {ev.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  {ev.action === "ISSUE_CREATED" ? null : ev.diffs[0]?.field === "status" ? (
                    <div className="mt-1 flex items-center gap-1.5 text-muted">
                      <StatusValue value={ev.diffs[0].before} />
                      <FiArrowRight size={12} aria-label="to" />
                      <StatusValue value={ev.diffs[0].after} />
                    </div>
                  ) : ev.diffs[0] ? (
                    <p className="mt-0.5 truncate text-meta text-muted">
                      {ev.diffs[0].field}: {ev.diffs[0].before ?? "none"} →{" "}
                      {ev.diffs[0].after ?? "none"}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Row 4: Team Workload (7 cols) + Epic Progress (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-lg border border-line bg-surface p-5 lg:col-span-7">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
            <div className="min-w-0">
              <h2 className="text-section font-semibold text-ink">Team workload</h2>
              <p className="text-meta text-muted">
                Open executable leaves only (Epics & parent stories with subtasks excluded from double-counting).
              </p>
            </div>
            <div className="inline-flex shrink-0 rounded border border-line bg-surface-subtle p-0.5 text-meta">
              <button
                type="button"
                onClick={() => setWorkloadMode("points")}
                className={`rounded px-2.5 py-1 font-medium ${
                  workloadMode === "points"
                    ? "bg-surface text-brand"
                    : "text-muted hover:text-ink"
                }`}
              >
                Points
              </button>
              <button
                type="button"
                onClick={() => setWorkloadMode("count")}
                className={`rounded px-2.5 py-1 font-medium ${
                  workloadMode === "count"
                    ? "bg-surface text-brand"
                    : "text-muted hover:text-ink"
                }`}
              >
                Item count
              </button>
            </div>
          </div>

          <div className="mt-4 divide-y divide-line">
            {metrics.workload.map((row) => (
              <div
                key={row.userId ?? "unassigned"}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-table"
              >
                {row.userId && current.has(row.userId) ? (
                  <MemberLink person={{ ...row, id: row.userId }} className="gap-2.5 sm:w-44" />
                ) : (
                  <span className="flex min-w-0 items-center gap-2.5 sm:w-44">
                    <MemberAvatar initials={row.initials} name={row.name} color={row.avatarColor} src={row.avatarUrl} size="xs" />
                    <span className="truncate font-medium text-ink">{row.name}</span>
                  </span>
                )}

                {/* Same number as the text beside it, drawn relative to the largest row */}
                <div
                  className="hidden h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-subtle sm:block"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full ${
                      canSeeCapacity && row.capacityStatus === "OVERLOADED"
                        ? "bg-danger"
                        : row.userId === null
                        ? "bg-line-strong"
                        : "bg-accent-teal"
                    }`}
                    style={{ width: `${(workloadOf(row) / maxWorkload) * 100}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 font-sans text-meta tabular-nums sm:w-48 sm:justify-end">
                  <Link
                    to={`${base}/list?assignee=${row.userId ?? "__UNASSIGNED__"}`}
                    aria-label={`${workloadMode === "points" ? `${row.estimatedPoints} pts` : `${row.openLeafCount} items`}, show work for ${row.name}`}
                    className="font-semibold text-ink underline decoration-line-strong underline-offset-2 hover:text-brand"
                  >
                    {workloadMode === "points" ? `${row.estimatedPoints} pts` : `${row.openLeafCount} items`}
                  </Link>

                  {row.unestimatedCount > 0 ? (
                    <span className="rounded bg-caution-bg px-1.5 py-0.5 text-[11px] font-medium text-caution">
                      +{row.unestimatedCount} unest.
                    </span>
                  ) : null}

                  {canSeeCapacity && row.userId !== null ? (
                    row.capacityStatus === "UNKNOWN" ? (
                      <span className="inline-flex items-center gap-1 rounded bg-caution-bg px-2 py-0.5 text-[11px] text-caution">
                        <FiAlertTriangle size={11} />
                        Cap: Unknown
                      </span>
                    ) : (
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] ${
                          row.capacityStatus === "OVERLOADED"
                            ? "bg-danger-bg text-danger"
                            : "bg-success-bg text-success"
                        }`}
                      >
                        Rem: {row.remainingCapacity} / {row.usableCapacity} pts
                      </span>
                    )
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-line bg-surface p-5 lg:col-span-5">
          <h2 className="text-section font-semibold text-ink">Epic progress</h2>
          <p className="text-meta text-muted">
            Completed executable leaves / active descendants (cancelled shown separately).
          </p>

          <div className="mt-4 space-y-3">
            {metrics.epicProgress.length === 0 ? (
              <p className="py-6 text-center text-meta text-muted">No epics defined yet.</p>
            ) : (
              metrics.epicProgress.map((ep) => (
                <div key={ep.epicId} className="space-y-2 rounded border border-line p-3">
                  <div className="flex items-center justify-between gap-2 text-table">
                    <Link
                      to={`${base}/issues/${ep.epicKey}`}
                      className="truncate font-semibold text-ink hover:text-brand"
                    >
                      <span className="mr-1.5 font-sans text-meta text-brand tabular-nums">
                        {ep.epicKey}
                      </span>
                      {ep.epicTitle}
                    </Link>
                    <span className="shrink-0 font-sans text-meta font-semibold text-ink tabular-nums">
                      {ep.activeLeaves === 0
                        ? "No work planned"
                        : `${ep.completedLeaves}/${ep.activeLeaves} (${ep.percentComplete}%)`}
                    </span>
                  </div>
                  <div
                    className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-subtle"
                    aria-hidden="true"
                  >
                    {ep.completedLeaves > 0 ? (
                      <div className="basis-0 bg-status-done" style={{ flexGrow: ep.completedLeaves }} />
                    ) : null}
                    {ep.inProgressLeaves > 0 ? (
                      <div className="basis-0 bg-accent-teal" style={{ flexGrow: ep.inProgressLeaves }} />
                    ) : null}
                    {ep.todoLeaves > 0 ? (
                      <div className="basis-0" style={{ flexGrow: ep.todoLeaves }} />
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
                    <span className="flex flex-wrap gap-x-3">
                      <LegendItem color="bg-status-done" text={`${ep.completedLeaves} done`} />
                      <LegendItem color="bg-accent-teal" text={`${ep.inProgressLeaves} active`} />
                      <LegendItem color="bg-line" text={`${ep.todoLeaves} to do`} />
                    </span>
                    {ep.cancelledLeaves > 0 ? (
                      <span>{ep.cancelledLeaves} cancelled (excl.)</span>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function ActorName({ id, name, people }: { id: string; name: string; people: Map<string, ProjectMemberDetail["user"]> }) {
  const person = people.get(id);
  return person ? <MemberLink person={person} nameClassName="font-semibold text-ink" /> : <span className="font-semibold text-ink">{name}</span>;
}

function StatusValue({ value }: { value: string | null | undefined }) {
  return value && value in ISSUE_STATUS_LABELS ? (
    <StatusBadge status={value as IssueStatus} />
  ) : (
    <span className="text-meta">{value ?? "none"}</span>
  );
}

function LegendItem({ color, text }: { color: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`h-2 w-2 rounded-full ${color}`} aria-hidden="true" />
      {text}
    </span>
  );
}

/** Coloured only when there is something to act on. */
function AttentionTile({
  label,
  value,
  tone,
  to,
}: {
  label: string;
  value: number;
  tone: Tone;
  to?: string;
}) {
  const colors = TONES[value > 0 ? tone : "neutral"];
  const className = `block rounded border px-3 py-2 transition-colors ${colors.box}`;
  const content = (
    <>
      <div className="text-meta text-muted">{label}</div>
      <div className={`text-section font-semibold tabular-nums ${colors.text}`}>{value}</div>
    </>
  );
  return to ? (
    <Link to={to} className={`${className} ${colors.hover}`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

function KpiCard({
  label,
  icon,
  value,
  subtitle,
  to,
  accent,
}: {
  label: string;
  icon: "completed" | "updated" | "created" | "due-next-7d";
  value: number;
  subtitle: string;
  to: string;
  accent?: string;
}) {
  return (
    <Link
      to={to}
      className="flex items-start justify-between gap-2 rounded-lg border border-line bg-surface p-4 transition-colors hover:border-brand"
    >
      <div>
        <div className="text-meta font-medium text-muted">{label}</div>
        <div className={`mt-1 text-page font-semibold tabular-nums ${accent ?? "text-ink"}`}>
          {value}
        </div>
        <div className="mt-1 text-meta text-muted">{subtitle}</div>
      </div>
      <div className="h-12 w-12 shrink-0" aria-hidden="true">
        <img src={`/images/overview/black/${icon}.svg`} alt="" width={48} height={48} className="dark:hidden" />
        <img src={`/images/overview/white/${icon}.svg`} alt="" width={48} height={48} className="hidden dark:block" />
      </div>
    </Link>
  );
}
