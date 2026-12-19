import React from "react";
import { useSearchParams } from "@remix-run/react";
import { FiSearch, FiX } from "react-icons/fi";
import {
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_LABELS,
  ISSUE_STATUSES,
  ISSUE_STATUS_LABELS,
  ISSUE_TYPES,
  ISSUE_TYPE_LABELS,
} from "@shared/contracts";
import type { ProjectMemberDetail } from "@shared/contracts";

export function FilterBar({
  members,
  currentUserId,
  showStatusFilter = true,
  showEpicsToggle = false,
  extraControls,
}: {
  members: ProjectMemberDetail[];
  currentUserId: string;
  showStatusFilter?: boolean;
  showEpicsToggle?: boolean;
  extraControls?: React.ReactNode;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get("q") || "";
  const activeAssignees = searchParams.getAll("assignee");
  const activeStatuses = searchParams.getAll("status");
  const activePriorities = searchParams.getAll("priority");
  const activeTypes = searchParams.getAll("type");
  const blockedOnly = searchParams.get("blocked") === "true";
  const showEpics = searchParams.get("epics") === "true";
  const planRunId = searchParams.get("planRunId") || "";

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    next.delete("page");
    if (!value) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const toggleMulti = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete("page");
    const existing = next.getAll(key);
    next.delete(key);
    if (existing.includes(value)) {
      for (const v of existing) if (v !== value) next.append(key, v);
    } else {
      for (const v of existing) next.append(key, v);
      next.append(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const hasFilters = Boolean(
    q ||
      activeAssignees.length ||
      activeStatuses.length ||
      activePriorities.length ||
      activeTypes.length ||
      blockedOnly ||
      planRunId ||
      searchParams.get("parentId") ||
      searchParams.get("overdue")
  );

  const clearAll = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* Search */}
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <FiSearch
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            aria-label="Filter issues by keyword"
            value={q}
            onChange={(e) => setParam("q", e.target.value || null)}
            placeholder="Search key or title..."
            className="w-full rounded border border-line-strong bg-surface py-1.5 pl-8 pr-2.5 text-table text-ink placeholder:text-muted"
          />
        </div>

        {/* Quick "Mine" button */}
        <button
          type="button"
          onClick={() => toggleMulti("assignee", currentUserId)}
          className={`rounded border px-2.5 py-1.5 text-meta font-medium ${
            activeAssignees.includes(currentUserId)
              ? "border-brand bg-brand-tint text-brand"
              : "border-line-strong bg-surface text-ink hover:bg-surface-subtle"
          }`}
        >
          Mine
        </button>

        {/* Assignee selector */}
        <select
          aria-label="Filter by assignee"
          value={activeAssignees[0] || ""}
          onChange={(e) => setParam("assignee", e.target.value || null)}
          className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta text-ink"
        >
          <option value="">All assignees</option>
          <option value="__UNASSIGNED__">Unassigned</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.user.name}
            </option>
          ))}
        </select>

        {/* Priority selector */}
        <select
          aria-label="Filter by priority"
          value={activePriorities[0] || ""}
          onChange={(e) => setParam("priority", e.target.value || null)}
          className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta text-ink"
        >
          <option value="">All priorities</option>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {ISSUE_PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>

        {/* Status selector */}
        {showStatusFilter ? (
          <select
            aria-label="Filter by status"
            value={activeStatuses[0] || ""}
            onChange={(e) => setParam("status", e.target.value || null)}
            className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta text-ink"
          >
            <option value="">All statuses</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ISSUE_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        ) : null}

        {/* Type selector */}
        <select
          aria-label="Filter by type"
          value={activeTypes[0] || ""}
          onChange={(e) => setParam("type", e.target.value || null)}
          className="rounded border border-line-strong bg-surface px-2.5 py-1.5 text-meta text-ink"
        >
          <option value="">All types</option>
          {ISSUE_TYPES.map((t) => (
            <option key={t} value={t}>
              {ISSUE_TYPE_LABELS[t]}
            </option>
          ))}
        </select>

        {/* Blocked toggle */}
        <button
          type="button"
          onClick={() => setParam("blocked", blockedOnly ? null : "true")}
          className={`rounded border px-2.5 py-1.5 text-meta font-medium ${
            blockedOnly
              ? "border-danger bg-danger-bg text-danger"
              : "border-line-strong bg-surface text-ink hover:bg-surface-subtle"
          }`}
        >
          Blocked only
        </button>

        {showEpicsToggle ? (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1.5 text-meta text-muted">
            <input
              type="checkbox"
              checked={showEpics}
              onChange={(e) => setParam("epics", e.target.checked ? "true" : null)}
              className="h-3.5 w-3.5 accent-brand"
            />
            Show Epics
          </label>
        ) : null}

        {extraControls}
      </div>

      {/* Active filter chips */}
      {hasFilters ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {q ? (
            <FilterChip label={`Search: "${q}"`} onRemove={() => setParam("q", null)} />
          ) : null}
          {activeAssignees.map((id) => {
            const label =
              id === "__UNASSIGNED__"
                ? "Unassigned"
                : members.find((m) => m.userId === id)?.user.name ?? id;
            return (
              <FilterChip
                key={`a_${id}`}
                label={`Assignee: ${label}`}
                onRemove={() => toggleMulti("assignee", id)}
              />
            );
          })}
          {activeStatuses.map((s) => (
            <FilterChip
              key={`s_${s}`}
              label={`Status: ${ISSUE_STATUS_LABELS[s as keyof typeof ISSUE_STATUS_LABELS] ?? s}`}
              onRemove={() => toggleMulti("status", s)}
            />
          ))}
          {activePriorities.map((p) => (
            <FilterChip
              key={`p_${p}`}
              label={`Priority: ${ISSUE_PRIORITY_LABELS[p as keyof typeof ISSUE_PRIORITY_LABELS] ?? p}`}
              onRemove={() => toggleMulti("priority", p)}
            />
          ))}
          {activeTypes.map((t) => (
            <FilterChip
              key={`t_${t}`}
              label={`Type: ${ISSUE_TYPE_LABELS[t as keyof typeof ISSUE_TYPE_LABELS] ?? t}`}
              onRemove={() => toggleMulti("type", t)}
            />
          ))}
          {blockedOnly ? (
            <FilterChip label="Blocked" onRemove={() => setParam("blocked", null)} />
          ) : null}
          {planRunId ? (
            <FilterChip
              label={`Plan run: ${planRunId}`}
              onRemove={() => setParam("planRunId", null)}
            />
          ) : null}
          <button
            type="button"
            onClick={clearAll}
            className="ml-1 text-meta font-semibold text-brand hover:underline"
          >
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}

function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded bg-brand-tint px-2 py-0.5 text-meta font-medium text-brand">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} filter`}
        className="rounded hover:bg-surface/60"
      >
        <FiX size={12} />
      </button>
    </span>
  );
}
