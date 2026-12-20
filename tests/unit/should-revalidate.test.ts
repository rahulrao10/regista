import { expect, it } from "vitest";
import { createSeedFixtureDatabase } from "@adapters/fixture/seed";
import { getAllowedNextStatuses, getExecutableLeaves, toIssueSummary } from "@shared/domain";
import { ignoreFilterChanges } from "@app/lib/should-revalidate";

const check = (from: string, to: string, formMethod?: string) => ignoreFilterChanges({
  currentUrl: new URL(from, "http://x"), nextUrl: new URL(to, "http://x"), formMethod, defaultShouldRevalidate: true,
} as Parameters<typeof ignoreFilterChanges>[0]);

it("skips reloads for filter changes only", () => {
  expect(check("/board", "/board?blocked=true")).toBe(false);
  expect(check("/board?q=a", "/board?q=b", "get")).toBe(false);
  // An explicit refresh keeps the same address.
  expect(check("/board?q=a", "/board?q=a")).toBe(true);
  expect(check("/p/REG/board", "/p/DEM/board")).toBe(true);
  expect(check("/board", "/board?x=1", "POST")).toBe(true);
});

it("gives the same status rules and leaves from the lighter issue list", () => {
  const { issues } = createSeedFixtureDatabase();
  for (const projectId of new Set(issues.map((issue) => issue.projectId))) {
    const full = issues.filter((issue) => issue.projectId === projectId);
    const light = full.map(toIssueSummary);
    expect(getExecutableLeaves(light).map(({ id }) => id)).toEqual(getExecutableLeaves(full).map(({ id }) => id));
    for (const issue of full) {
      expect(getAllowedNextStatuses(issue, "LEAD", light)).toEqual(getAllowedNextStatuses(issue, "LEAD", full));
    }
  }
});
