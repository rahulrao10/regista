import type {
  IssueFilterParams,
  IssueGroupBy,
  IssuePriority,
  IssueSortField,
  IssueStatus,
  IssueType,
} from "@shared/contracts";

export function parseIssueFilterParams(
  searchParams: URLSearchParams,
  defaults?: { includeEpics?: boolean }
): IssueFilterParams {
  const q = searchParams.get("q") || undefined;
  const assigneeIds = searchParams.getAll("assignee").filter(Boolean);
  const statuses = searchParams.getAll("status").filter(Boolean) as IssueStatus[];
  const priorities = searchParams.getAll("priority").filter(Boolean) as IssuePriority[];
  const types = searchParams.getAll("type").filter(Boolean) as IssueType[];
  const parentId = searchParams.get("parentId") || undefined;
  const blocked = searchParams.get("blocked") === "true" ? true : undefined;
  const overdue = searchParams.get("overdue") === "true" ? true : undefined;
  const planRunId = searchParams.get("planRunId") || undefined;
  const includeArchived = searchParams.get("archived") === "true" ? true : undefined;
  const includeEpicsRaw = searchParams.get("epics");
  const includeEpics =
    includeEpicsRaw !== null
      ? includeEpicsRaw === "true"
      : defaults?.includeEpics ?? true;
  const sort = (searchParams.get("sort") as IssueSortField) || "rank";
  const sortDir =
    searchParams.get("sortDir") === "desc" ? ("desc" as const) : ("asc" as const);
  const group = (searchParams.get("group") as IssueGroupBy) || "none";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || 50)));

  return {
    q,
    assigneeIds: assigneeIds.length ? assigneeIds : undefined,
    statuses: statuses.length ? statuses : undefined,
    priorities: priorities.length ? priorities : undefined,
    types: types.length ? types : undefined,
    parentId,
    blocked,
    overdue,
    planRunId,
    includeArchived,
    includeEpics,
    sort,
    sortDir,
    group,
    page,
    pageSize,
  };
}
