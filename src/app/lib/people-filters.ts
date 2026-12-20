import type { PeopleFilters } from "@shared/contracts";

export function parsePeopleFilters(searchParams: URLSearchParams): PeopleFilters {
  const page = Math.floor(Number(searchParams.get("page")));
  return {
    q: searchParams.get("q")?.trim() || undefined,
    project: searchParams.get("project")?.toUpperCase() || undefined,
    skill: searchParams.get("skill")?.trim().toLowerCase() || undefined,
    page: page > 1 ? page : undefined,
  };
}
