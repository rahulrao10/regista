import React, { useEffect, useState } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json } from "@remix-run/node";
import {
  Link,
  useFetcher,
  useLoaderData,
  useLocation,
  useNavigation,
  useOutletContext,
  useParams,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import cx from "classix";
import { FiPlus } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import { parseIssueFilterParams } from "@app/lib/filter-params";
import { ISSUE_STATUSES, ISSUE_STATUS_LABELS } from "@shared/contracts";
import type {
  EffectiveRole,
  Issue,
  IssueSummary,
  IssueStatus,
  Project,
  ProjectMemberDetail,
  SessionContext,
} from "@shared/contracts";
import { canPerform, getAllowedNextStatuses, getExecutableLeaves } from "@shared/domain";
import { MemberLink } from "@app/ui/regista/member-link";
import { FilterBar } from "@app/ui/regista/filter-bar";
import { useDelayedLoading } from "@app/ui/regista/skeleton";
import {
  BlockedBadge,
  EmptyState,
  ErrorBanner,
  PointsChip,
  PriorityBadge,
  ProvenanceBadge,
  TypeIcon,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista · Flow Board" }];

type LoaderData = {
  items: Issue[];
};

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const url = new URL(request.url);
  const filters = parseIssueFilterParams(url.searchParams, {
    includeEpics: false, // Board hides Epics by default (FR-014)
  });

  try {
    const filtered = await api.listIssues(params.workspaceKey, params.projectKey, {
      ...filters,
      pageSize: 100,
    });
    return json<LoaderData>({ items: filtered.items });
  } catch (err) {
    throwLoaderApiError(err);
  }
};

export const action: ActionFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const formData = await request.formData();
  const issueId = formData.get("issueId") as string;
  const toStatus = formData.get("toStatus") as IssueStatus;
  const expectedVersion = Number(formData.get("expectedVersion"));
  const reason = ((formData.get("reason") as string) || "").trim() || undefined;
  try {
    const moved = await api.moveIssue(
      params.workspaceKey,
      params.projectKey,
      issueId,
      { toStatus, expectedVersion, reason }
    );
    return json({ ok: true, issue: moved });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

const LANE_ACCENT: Record<IssueStatus, string> = {
  TODO: "border-t-status-todo",
  IN_PROGRESS: "border-t-status-progress",
  IN_REVIEW: "border-t-status-review",
  DONE: "border-t-status-done",
  CLOSED: "border-t-status-closed",
};

/** How far each lane was opened, by history entry, so Back shows the same cards. */
const openedLanes = new Map<string, Record<string, number>>();

export default function BoardRoute() {
  const { workspaceKey, projectKey } = useParams();
  const { items } = useLoaderData<LoaderData>();
  const { session, project, role, members, projectIssues: allProjectIssues, openCreateIssue } = useOutletContext<{
    session: SessionContext;
    project: Project;
    role: EffectiveRole;
    members: ProjectMemberDetail[];
    projectIssues: IssueSummary[];
    openCreateIssue: () => void;
  }>();

  const moveFetcher = useFetcher<{ ok?: boolean; error?: { message: string } }>();
  const location = useLocation();
  const navigation = useNavigation();
  const showFilterPending = useDelayedLoading(
    navigation.state === "loading" &&
      !navigation.formMethod &&
      navigation.location?.pathname === location.pathname &&
      navigation.location?.search !== location.search,
    120
  );
  const [dragIssueId, setDragIssueId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<IssueStatus | null>(null);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const [laneLimits, setLaneLimits] = useState<Record<string, number>>(() => openedLanes.get(location.key) ?? {});
  useEffect(() => { openedLanes.set(location.key, laneLimits); }, [location.key, laneLimits]);

  const isArchived = !project.active || Boolean(project.archivedAt);
  const canMove = !isArchived && canPerform(role, "ISSUE_EDIT_STATUS");
  const canCreate = !isArchived && canPerform(role, "ISSUE_CREATE");

  const byId = new Map(allProjectIssues.map((i) => [i.id, i]));
  const leafIds = new Set(getExecutableLeaves(allProjectIssues).map((i) => i.id));
  const membersById = new Map(members.map((m) => [m.userId, m.user]));

  const activeError =
    moveFetcher.data?.error?.message &&
    moveFetcher.data.error.message !== dismissedError
      ? moveFetcher.data.error.message
      : null;

  const triggerMove = (issue: Issue, toStatus: IssueStatus) => {
    if (issue.status === toStatus) return;
    let reason: string | undefined;
    if (issue.status === "CLOSED" && toStatus === "TODO") {
      const entered = window.prompt("Enter a reason to reopen this closed issue:");
      if (!entered || !entered.trim()) return;
      reason = entered.trim();
    }
    setDismissedError(null);
    moveFetcher.submit(
      {
        issueId: issue.id,
        toStatus,
        expectedVersion: String(issue.version),
        ...(reason ? { reason } : {}),
      },
      { method: "post" }
    );
  };

  return (
    <div className="flex min-h-full min-w-0 flex-col px-4 py-5 sm:px-6 lg:px-8">
      <FilterBar
        members={members}
        currentUserId={session.user.id}
        showStatusFilter={false}
        showEpicsToggle
      />

      {activeError ? (
        <div className="mt-4">
          <ErrorBanner
            message={activeError}
            onDismiss={() => setDismissedError(activeError)}
          />
        </div>
      ) : null}

      {allProjectIssues.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No issues in this project yet"
            description="Create your first work item or open Requirements to draft a validated plan."
            action={
              canCreate ? (
                <button
                  type="button"
                  onClick={openCreateIssue}
                  className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
                >
                  Create first issue
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div
          data-keep-scroll=""
          aria-busy={showFilterPending || undefined}
          className={cx(
            "mt-5 flex flex-1 gap-3 overflow-x-auto pb-4 transition-opacity",
            showFilterPending && "opacity-60"
          )}
        >
          {ISSUE_STATUSES.map((status) => {
            const laneItems = items
              .filter((i) => i.status === status)
              .sort((a, b) => a.rank - b.rank || a.number - b.number);
            const lanePoints = laneItems
              .filter((i) => leafIds.has(i.id))
              .reduce((sum, i) => sum + (i.storyPoints ?? 0), 0);
            const limit = laneLimits[status] ?? 20;
            const visible = laneItems.slice(0, limit);
            const isOver = dragOverStatus === status;

            return (
              <section
                key={status}
                aria-label={`${ISSUE_STATUS_LABELS[status]} column`}
                onDragOver={(e) => {
                  if (!canMove) return;
                  e.preventDefault();
                  setDragOverStatus(status);
                }}
                onDragLeave={() => {
                  if (dragOverStatus === status) setDragOverStatus(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStatus(null);
                  const droppedId = e.dataTransfer.getData("text/plain") || dragIssueId;
                  setDragIssueId(null);
                  if (!droppedId) return;
                  const issue = items.find((i) => i.id === droppedId);
                  if (issue) triggerMove(issue, status);
                }}
                className={cx(
                  "flex w-[296px] shrink-0 flex-col rounded-lg border border-t-4 border-line bg-surface-subtle transition-colors",
                  LANE_ACCENT[status],
                  isOver && "border-brand bg-brand-tint/40"
                )}
              >
                {/* Lane header */}
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-table font-semibold text-ink">
                      {ISSUE_STATUS_LABELS[status]}
                    </h2>
                    <span className="rounded bg-surface px-1.5 py-0.5 font-sans text-[11px] font-semibold text-muted tabular-nums">
                      {laneItems.length}
                    </span>
                  </div>
                  <span
                    className="font-sans text-[11px] text-muted tabular-nums"
                    title="Executable leaf story points in this column"
                  >
                    {lanePoints} pts
                  </span>
                </div>

                {/* Cards */}
                <div className="flex-1 space-y-2.5 px-2.5 pb-3">
                  {visible.length === 0 ? (
                    <div className="rounded border border-dashed border-line px-3 py-6 text-center text-meta text-muted">
                      No matching items
                    </div>
                  ) : (
                    visible.map((issue) => {
                      const parent = issue.parentId ? byId.get(issue.parentId) : null;
                      const owner = issue.assigneeId
                        ? membersById.get(issue.assigneeId)
                        : null;
                      const allowed = getAllowedNextStatuses(
                        issue,
                        role,
                        allProjectIssues
                      );

                      return (
                        <article
                          key={issue.id}
                          draggable={canMove}
                          onDragStart={(e) => {
                            setDragIssueId(issue.id);
                            e.dataTransfer.setData("text/plain", issue.id);
                          }}
                          onDragEnd={() => {
                            setDragIssueId(null);
                            setDragOverStatus(null);
                          }}
                          className={cx(
                            "rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-strong",
                            canMove && "cursor-grab active:cursor-grabbing",
                            dragIssueId === issue.id && "opacity-50"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <TypeIcon type={issue.type} />
                              <Link
                                to={`/w/${workspaceKey}/p/${projectKey}/issues/${issue.key}`}
                                className="font-sans text-meta font-semibold text-brand tabular-nums hover:underline"
                              >
                                {issue.key}
                              </Link>
                            </div>
                            <PriorityBadge priority={issue.priority} compact />
                          </div>

                          <Link
                            to={`/w/${workspaceKey}/p/${projectKey}/issues/${issue.key}`}
                            className="mt-1.5 block line-clamp-3 text-body font-medium text-ink hover:text-brand"
                          >
                            {issue.title}
                          </Link>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {parent ? (
                              <Link
                                to={`/w/${workspaceKey}/p/${projectKey}/issues/${parent.key}`}
                                className="max-w-[170px] truncate rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-muted hover:text-ink"
                                title={`${parent.key}: ${parent.title}`}
                              >
                                {parent.key} · {parent.title}
                              </Link>
                            ) : null}
                            {issue.isBlocked ? (
                              <BlockedBadge blockerKeys={issue.unresolvedBlockerKeys} />
                            ) : null}
                            <ProvenanceBadge runId={issue.provenance.runId} />
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2">
                            <div className="flex items-center gap-2">
                              <PointsChip points={issue.storyPoints} />
                              {issue.dueDate ? (
                                <span className="font-sans text-[11px] text-muted tabular-nums">
                                  {issue.dueDate}
                                </span>
                              ) : null}
                            </div>
                            {owner ? (
                              <MemberLink person={owner} label={owner.name.split(" ")[0]} nameClassName="text-[11px] text-muted" insideDraggable />
                            ) : (
                              <span className="text-[11px] text-muted">Unassigned</span>
                            )}
                          </div>

                          {/* Accessible keyboard status-move alternative to drag/drop */}
                          {canMove ? (
                            <div className="relative mt-2">
                              <label htmlFor={`move-${issue.id}`} className="sr-only">
                                Move {issue.key} to status
                              </label>
                              <select
                                id={`move-${issue.id}`}
                                value={issue.status}
                                onChange={(e) =>
                                  triggerMove(issue, e.target.value as IssueStatus)
                                }
                                className="w-full rounded border border-line bg-surface-subtle px-2 py-1 text-[11px] font-medium text-muted hover:border-line-strong hover:text-ink"
                              >
                                {ISSUE_STATUSES.map((st) => {
                                  const opt = allowed.find((a) => a.status === st);
                                  return (
                                    <option
                                      key={st}
                                      value={st}
                                      disabled={st !== issue.status && !opt?.allowed}
                                    >
                                      Move: {ISSUE_STATUS_LABELS[st]}
                                      {st !== issue.status && !opt?.allowed
                                        ? " (unavailable)"
                                        : ""}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          ) : null}
                        </article>
                      );
                    })
                  )}

                  {laneItems.length > limit ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLaneLimits((prev) => ({ ...prev, [status]: limit + 20 }))
                      }
                      className="w-full rounded border border-line bg-surface py-1.5 text-meta font-semibold text-brand hover:bg-brand-tint/40"
                    >
                      Load more ({laneItems.length - limit} remaining)
                    </button>
                  ) : null}
                </div>

                {/* Column footer create action (P0 allows TODO creation only per FR-014) */}
                <div className="border-t border-line px-2.5 py-2">
                  {status === "TODO" && canCreate ? (
                    <button
                      type="button"
                      onClick={openCreateIssue}
                      className="flex w-full items-center justify-center gap-1.5 rounded px-2 py-1.5 text-meta font-semibold text-brand hover:bg-brand-tint"
                    >
                      <FiPlus size={14} />
                      Add to To Do
                    </button>
                  ) : (
                    <p className="text-center text-[11px] text-muted">
                      {status === "TODO"
                        ? "Read-only role"
                        : "New items start in To Do"}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
