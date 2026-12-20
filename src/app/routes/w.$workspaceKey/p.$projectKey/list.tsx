import React, { useState } from "react";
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
  useOutletContext,
  useParams,
  useSearchParams,
} from "@remix-run/react";
import invariant from "tiny-invariant";
import cx from "classix";
import { FiChevronDown, FiChevronRight, FiPlus } from "react-icons/fi";
import {
  apiErrorToResponse,
  requireAuthenticatedApi,
  throwLoaderApiError,
} from "@app/lib/regista-session.server";
import { parseIssueFilterParams } from "@app/lib/filter-params";
import {
  ISSUE_GROUP_BY,
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_LABELS,
  ISSUE_SORT_FIELDS,
  ISSUE_STATUSES,
  ISSUE_STATUS_LABELS,
  ISSUE_TYPE_LABELS,
  STORY_POINT_SCALE,
} from "@shared/contracts";
import type {
  EffectiveRole,
  Issue,
  IssuePriority,
  IssueStatus,
  PaginatedIssues,
  Project,
  ProjectMemberDetail,
  SessionContext,
  StoryPointValue,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { FilterBar } from "@app/ui/regista/filter-bar";
import {
  BlockedBadge,
  EmptyState,
  ErrorBanner,
  MemberAvatar,
  PointsChip,
  PriorityBadge,
  ProvenanceBadge,
  StatusBadge,
  TypeIcon,
} from "@app/ui/regista/primitives";

export const meta: V2_MetaFunction = () => [{ title: "Regista · Work List" }];

type LoaderData = {
  page: PaginatedIssues;
  groupBy: string;
  sort: string;
  sortDir: string;
};

export const loader: LoaderFunction = async ({ request, params }) => {
  invariant(params.workspaceKey, "workspaceKey is required");
  invariant(params.projectKey, "projectKey is required");
  const { api } = await requireAuthenticatedApi(request);
  const url = new URL(request.url);
  const filters = parseIssueFilterParams(url.searchParams, {
    includeEpics: true,
  });
  try {
    const page = await api.listIssues(
      params.workspaceKey,
      params.projectKey,
      filters
    );
    return json<LoaderData>({
      page,
      groupBy: filters.group ?? "none",
      sort: filters.sort ?? "rank",
      sortDir: filters.sortDir ?? "asc",
    });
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
  const field = formData.get("field") as string;
  const value = (formData.get("value") as string) ?? "";
  const expectedVersion = Number(formData.get("expectedVersion"));

  try {
    if (field === "status") {
      await api.moveIssue(params.workspaceKey, params.projectKey, issueId, {
        toStatus: value as IssueStatus,
        expectedVersion,
      });
    } else if (field === "priority") {
      await api.updateIssue(params.workspaceKey, params.projectKey, issueId, {
        expectedVersion,
        priority: value as IssuePriority,
      });
    } else if (field === "storyPoints") {
      await api.updateIssue(params.workspaceKey, params.projectKey, issueId, {
        expectedVersion,
        storyPoints: value ? (Number(value) as StoryPointValue) : null,
      });
    } else if (field === "assigneeId") {
      await api.updateIssue(params.workspaceKey, params.projectKey, issueId, {
        expectedVersion,
        assigneeId: value || null,
      });
    }
    return json({ ok: true });
  } catch (err) {
    return apiErrorToResponse(err);
  }
};

interface TreeRow {
  issue: Issue;
  depth: number;
  isContextualAncestor: boolean;
  hasChildren: boolean;
}

function buildHierarchyRows(
  items: Issue[],
  ancestors: Issue[],
  collapsedIds: Set<string>
): TreeRow[] {
  const matchedIds = new Set(items.map((i) => i.id));
  const combined = [...ancestors, ...items];
  const byId = new Map(combined.map((i) => [i.id, i]));
  const childrenByParent = new Map<string, Issue[]>();

  for (const item of combined) {
    if (item.parentId && byId.has(item.parentId)) {
      const list = childrenByParent.get(item.parentId) ?? [];
      list.push(item);
      childrenByParent.set(item.parentId, list);
    }
  }

  const roots = combined.filter((i) => !i.parentId || !byId.has(i.parentId));
  const rows: TreeRow[] = [];
  const visited = new Set<string>();

  const walk = (item: Issue, depth: number) => {
    if (visited.has(item.id)) return;
    visited.add(item.id);
    const kids = childrenByParent.get(item.id) ?? [];
    rows.push({
      issue: item,
      depth: Math.min(depth, 2),
      isContextualAncestor: !matchedIds.has(item.id),
      hasChildren: kids.length > 0,
    });
    if (!collapsedIds.has(item.id)) {
      for (const kid of kids) {
        walk(kid, depth + 1);
      }
    }
  };

  for (const r of roots) walk(r, 0);
  return rows;
}

export default function ListRoute() {
  const { workspaceKey, projectKey } = useParams();
  const { page, groupBy, sort, sortDir } = useLoaderData<LoaderData>();
  const { session, project, role, members, openCreateIssue } = useOutletContext<{
    session: SessionContext;
    project: Project;
    role: EffectiveRole;
    members: ProjectMemberDetail[];
    openCreateIssue: () => void;
  }>();

  const [searchParams, setSearchParams] = useSearchParams();
  const inlineFetcher = useFetcher<{ ok?: boolean; error?: { message: string } }>();
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    assignee: true,
    priority: true,
    storyPoints: true,
    status: true,
    dueDate: true,
    blocked: true,
    resolution: false,
    updatedAt: false,
  });

  const isArchived = !project.active || Boolean(project.archivedAt);
  const canEditStatus = !isArchived && canPerform(role, "ISSUE_EDIT_STATUS");
  const canEditPlanning = !isArchived && canPerform(role, "ISSUE_EDIT_PLANNING_FIELDS");
  const canCreate = !isArchived && canPerform(role, "ISSUE_CREATE");
  const eligibleMembers = members.filter((m) => m.active && m.role !== "VIEWER");
  const membersById = new Map(members.map((m) => [m.userId, m.user]));

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, val);
    setSearchParams(next, { replace: true });
  };

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submitInline = (issue: Issue, field: string, value: string) => {
    inlineFetcher.submit(
      {
        issueId: issue.id,
        field,
        value,
        expectedVersion: String(issue.version),
      },
      { method: "post" }
    );
  };

  // Grouping or tree rows
  const isGrouped = groupBy !== "none";
  const treeRows = isGrouped
    ? []
    : buildHierarchyRows(page.items, page.ancestorItems, collapsed);

  const groupedBuckets: Array<{ label: string; items: Issue[] }> = [];
  if (isGrouped) {
    const map = new Map<string, Issue[]>();
    for (const issue of page.items) {
      let key = "Other";
      if (groupBy === "status") key = ISSUE_STATUS_LABELS[issue.status];
      else if (groupBy === "priority") key = ISSUE_PRIORITY_LABELS[issue.priority];
      else if (groupBy === "type") key = ISSUE_TYPE_LABELS[issue.type];
      else if (groupBy === "assignee") {
        key = issue.assigneeId
          ? membersById.get(issue.assigneeId)?.name ?? "Unknown"
          : "Unassigned";
      }
      const list = map.get(key) ?? [];
      list.push(issue);
      map.set(key, list);
    }
    for (const [label, items] of map.entries()) {
      groupedBuckets.push({ label, items });
    }
  }

  const renderRow = (row: TreeRow) => {
    const { issue, depth, isContextualAncestor, hasChildren } = row;
    const owner = issue.assigneeId ? membersById.get(issue.assigneeId) : null;
    return (
      <tr
        key={issue.id}
        className={cx(
          "border-b border-line transition-colors hover:bg-surface-subtle/70",
          isContextualAncestor && "bg-surface-subtle/40 opacity-75"
        )}
      >
        {/* Sticky Work Key + Tree Title */}
        <td className="sticky left-0 z-10 min-w-[320px] max-w-[460px] bg-surface px-3 py-2.5">
          <div
            className="flex items-center gap-1.5"
            style={{ paddingLeft: `${depth * 20}px` }}
          >
            {hasChildren && !isGrouped ? (
              <button
                type="button"
                onClick={() => toggleCollapse(issue.id)}
                aria-label={collapsed.has(issue.id) ? "Expand children" : "Collapse children"}
                className="rounded p-0.5 text-muted hover:bg-surface-subtle hover:text-ink"
              >
                {collapsed.has(issue.id) ? (
                  <FiChevronRight size={14} />
                ) : (
                  <FiChevronDown size={14} />
                )}
              </button>
            ) : (
              <span className="inline-block w-4 shrink-0" />
            )}
            <TypeIcon type={issue.type} />
            <Link
              to={`/w/${workspaceKey}/p/${projectKey}/issues/${issue.key}`}
              className="shrink-0 font-sans text-meta font-semibold text-brand tabular-nums hover:underline"
            >
              {issue.key}
            </Link>
            <Link
              to={`/w/${workspaceKey}/p/${projectKey}/issues/${issue.key}`}
              className="truncate text-table font-medium text-ink hover:text-brand"
            >
              {issue.title}
            </Link>
            {isContextualAncestor ? (
              <span className="shrink-0 text-[11px] italic text-muted">(context)</span>
            ) : null}
            <ProvenanceBadge runId={issue.provenance.runId} />
          </div>
        </td>

        {visibleCols.assignee ? (
          <td className="whitespace-nowrap px-3 py-2">
            {canEditPlanning ? (
              <select
                aria-label={`Assignee for ${issue.key}`}
                value={issue.assigneeId ?? ""}
                onChange={(e) => submitInline(issue, "assigneeId", e.target.value)}
                className="rounded border border-transparent bg-transparent px-1.5 py-1 text-table text-ink hover:border-line-strong focus:border-brand"
              >
                <option value="">Unassigned</option>
                {eligibleMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            ) : owner ? (
              <span className="inline-flex items-center gap-1.5 text-table text-ink">
                <MemberAvatar
                  initials={owner.initials}
                  name={owner.name}
                  color={owner.avatarColor}
                  size="xs"
                />
                {owner.name}
              </span>
            ) : (
              <span className="text-meta text-muted">Unassigned</span>
            )}
          </td>
        ) : null}

        {visibleCols.priority ? (
          <td className="whitespace-nowrap px-3 py-2">
            {canEditPlanning ? (
              <select
                aria-label={`Priority for ${issue.key}`}
                value={issue.priority}
                onChange={(e) => submitInline(issue, "priority", e.target.value)}
                className="rounded border border-transparent bg-transparent px-1.5 py-1 text-table text-ink hover:border-line-strong focus:border-brand"
              >
                {ISSUE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {ISSUE_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            ) : (
              <PriorityBadge priority={issue.priority} />
            )}
          </td>
        ) : null}

        {visibleCols.storyPoints ? (
          <td className="whitespace-nowrap px-3 py-2">
            {canEditPlanning ? (
              <select
                aria-label={`Story points for ${issue.key}`}
                value={issue.storyPoints ?? ""}
                onChange={(e) => submitInline(issue, "storyPoints", e.target.value)}
                className="rounded border border-transparent bg-transparent px-1.5 py-1 font-sans text-meta text-ink tabular-nums hover:border-line-strong focus:border-brand"
              >
                <option value="">—</option>
                {STORY_POINT_SCALE.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt} pts
                  </option>
                ))}
              </select>
            ) : (
              <PointsChip points={issue.storyPoints} />
            )}
          </td>
        ) : null}

        {visibleCols.status ? (
          <td className="whitespace-nowrap px-3 py-2">
            {canEditStatus ? (
              <select
                aria-label={`Status for ${issue.key}`}
                value={issue.status}
                onChange={(e) => submitInline(issue, "status", e.target.value)}
                className="rounded border border-transparent bg-transparent px-1.5 py-1 text-meta font-medium text-ink hover:border-line-strong focus:border-brand"
              >
                {ISSUE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {ISSUE_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            ) : (
              <StatusBadge status={issue.status} />
            )}
          </td>
        ) : null}

        {visibleCols.dueDate ? (
          <td className="whitespace-nowrap px-3 py-2 font-sans text-meta text-muted tabular-nums">
            {issue.dueDate ?? "—"}
          </td>
        ) : null}

        {visibleCols.blocked ? (
          <td className="whitespace-nowrap px-3 py-2">
            {issue.isBlocked ? (
              <BlockedBadge blockerKeys={issue.unresolvedBlockerKeys} />
            ) : (
              <span className="text-meta text-muted">—</span>
            )}
          </td>
        ) : null}

        {visibleCols.resolution ? (
          <td className="whitespace-nowrap px-3 py-2 font-sans text-meta text-muted">
            {issue.resolution ?? "—"}
          </td>
        ) : null}

        {visibleCols.updatedAt ? (
          <td className="whitespace-nowrap px-3 py-2 font-sans text-meta text-muted tabular-nums">
            {issue.updatedAt.slice(0, 10)}
          </td>
        ) : null}
      </tr>
    );
  };

  return (
    <div className="px-4 py-5 sm:px-6 lg:px-8">
      <FilterBar
        members={members}
        currentUserId={session.user.id}
        extraControls={
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select
              aria-label="Group list by"
              value={groupBy}
              onChange={(e) => updateParam("group", e.target.value)}
              className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta text-ink"
            >
              {ISSUE_GROUP_BY.map((g) => (
                <option key={g} value={g}>
                  Group: {g === "none" ? "Tree (none)" : g}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort list by"
              value={sort}
              onChange={(e) => updateParam("sort", e.target.value)}
              className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta text-ink"
            >
              {ISSUE_SORT_FIELDS.map((sf) => (
                <option key={sf} value={sf}>
                  Sort: {sf}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => updateParam("sortDir", sortDir === "asc" ? "desc" : "asc")}
              className="rounded border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-meta text-ink hover:bg-surface-subtle"
              title="Toggle sort direction"
            >
              {sortDir.toUpperCase()}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColumnsMenu((v) => !v)}
                className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta font-medium text-ink hover:bg-surface-subtle"
              >
                Columns
              </button>
              {showColumnsMenu ? (
                <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-lg border border-line bg-surface p-2.5 shadow-popover">
                  {(Object.keys(visibleCols) as Array<keyof typeof visibleCols>).map(
                    (col) => (
                      <label
                        key={col}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-meta text-ink hover:bg-surface-subtle"
                      >
                        <input
                          type="checkbox"
                          checked={visibleCols[col]}
                          onChange={(e) =>
                            setVisibleCols((prev) => ({
                              ...prev,
                              [col]: e.target.checked,
                            }))
                          }
                          className="accent-brand"
                        />
                        <span className="capitalize">{col}</span>
                      </label>
                    )
                  )}
                </div>
              ) : null}
            </div>
          </div>
        }
      />

      {inlineFetcher.data?.error ? (
        <div className="mt-4">
          <ErrorBanner message={inlineFetcher.data.error.message} />
        </div>
      ) : null}

      {isGrouped ? (
        <p className="mt-3 text-meta text-muted">
          Flat grouped mode active ({groupBy}); switch Group to &ldquo;Tree (none)&rdquo; to inspect parent/child hierarchy.
        </p>
      ) : null}

      {page.items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No matching work items"
            description="Adjust or clear your active filters, or create a new issue in this project."
            action={
              canCreate ? (
                <button
                  type="button"
                  onClick={openCreateIssue}
                  className="rounded bg-brand px-4 py-2 text-body font-semibold text-brand-on hover:bg-brand-hover"
                >
                  New issue
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-lg border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-20 border-b border-line bg-surface-subtle text-meta font-semibold text-muted">
                <tr>
                  <th className="sticky left-0 z-20 bg-surface-subtle px-3 py-2.5">
                    Work item ({page.total})
                  </th>
                  {visibleCols.assignee ? <th className="px-3 py-2.5">Assignee</th> : null}
                  {visibleCols.priority ? <th className="px-3 py-2.5">Priority</th> : null}
                  {visibleCols.storyPoints ? <th className="px-3 py-2.5">Points</th> : null}
                  {visibleCols.status ? <th className="px-3 py-2.5">Status</th> : null}
                  {visibleCols.dueDate ? <th className="px-3 py-2.5">Due</th> : null}
                  {visibleCols.blocked ? <th className="px-3 py-2.5">Blocked</th> : null}
                  {visibleCols.resolution ? <th className="px-3 py-2.5">Resolution</th> : null}
                  {visibleCols.updatedAt ? <th className="px-3 py-2.5">Updated</th> : null}
                </tr>
              </thead>
              <tbody>
                {isGrouped
                  ? groupedBuckets.map((bucket) => (
                      <React.Fragment key={bucket.label}>
                        <tr className="border-b border-line bg-surface-subtle/70">
                          <td
                            colSpan={9}
                            className="px-3 py-2 text-meta font-semibold text-ink"
                          >
                            {bucket.label}{" "}
                            <span className="font-sans text-muted tabular-nums">
                              ({bucket.items.length})
                            </span>
                          </td>
                        </tr>
                        {bucket.items.map((item) =>
                          renderRow({
                            issue: item,
                            depth: 0,
                            isContextualAncestor: false,
                            hasChildren: false,
                          })
                        )}
                      </React.Fragment>
                    ))
                  : treeRows.map(renderRow)}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle px-4 py-2.5 text-meta text-muted">
            <span className="tabular-nums">
              Showing {page.items.length} of {page.total} matching work items
            </span>
            <div className="flex items-center gap-3">
              {canCreate ? (
                <button
                  type="button"
                  onClick={openCreateIssue}
                  className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                >
                  <FiPlus size={13} />
                  New issue
                </button>
              ) : null}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page.page <= 1}
                  onClick={() => updateParam("page", String(page.page - 1))}
                  className="rounded border border-line-strong bg-surface px-2 py-1 text-meta text-ink disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-sans tabular-nums">Page {page.page}</span>
                <button
                  type="button"
                  disabled={page.page * page.pageSize >= page.total}
                  onClick={() => updateParam("page", String(page.page + 1))}
                  className="rounded border border-line-strong bg-surface px-2 py-1 text-meta text-ink disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
