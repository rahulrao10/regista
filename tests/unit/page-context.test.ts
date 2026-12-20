import { expect, it } from "vitest";
import { createWorkspaceApi } from "@adapters/index";
import { pageInfo } from "@app/lib/page-info";
import { loadPageContext } from "@app/lib/page-context.server";
import { buildContents, repairLinks } from "../../server/modules/conversations/context";

process.env.REGISTA_DATA_MODE = "fixture";
const load = async (path: string, userId = "u_maya") => {
  const context = await loadPageContext(createWorkspaceApi({ currentUserId: userId }), "studio", path);
  return { ...context, shows: JSON.parse(context.data) };
};

it("names each page", () => {
  expect(pageInfo("/w/studio/my-work")).toMatchObject({ section: "my-work", label: "My Work" });
  expect(pageInfo("/w/studio/p/reg/board")).toMatchObject({ section: "board", label: "REG Board", projectKey: "REG" });
  expect(pageInfo("/w/studio/p/REG/issues/REG-4")).toMatchObject({ section: "issue", issueKey: "REG-4" });
  expect(pageInfo("/w/studio/people")).toMatchObject({ section: "directory", label: "People" });
  expect(pageInfo("/w/studio/people/u_ana")).toMatchObject({ section: "person", personId: "u_ana" });
  expect(pageInfo("/w/studio/p/REG/people").section).toBe("people");
  expect(pageInfo("/w/studio/p/REG/issues/new").section).toBe("overview");
});

it("loads what each page shows, without emails", async () => {
  const issue = await load("/w/studio/p/REG/issues/REG-4");
  expect(issue.shows.open_issue.key).toBe("REG-4");
  const work = await load("/w/studio/my-work");
  expect(work.shows.totals.totalOpen).toBeGreaterThanOrEqual(0);
  for (const page of ["overview", "list", "board", "people", "requirements", "planner", "settings"]) {
    const { shows, data } = await load(`/w/studio/p/REG/${page}`);
    expect(shows.project.key).toBe("REG");
    expect(shows.issues.length).toBeGreaterThan(0);
    expect(data).not.toContain("@studio.example");
  }
});

it("shares people pages without emails or IDs, and never the settings form", async () => {
  const directory = await load("/w/studio/people?skill=playwright");
  expect(directory.shows.people.map(({ name }: { name: string }) => name)).toEqual(["Noor Al-Mansoor"]);
  const profile = await load("/w/studio/people/u_ana");
  expect(profile.shows).toMatchObject({ name: "Ana Silva", is_the_user: false });
  for (const { data } of [directory, profile]) expect(data).not.toMatch(/@studio\.example|u_[a-z]+/);
  expect(Object.keys((await load("/w/studio/preferences")).shows)).toEqual(["note"]);
  expect((await load("/w/studio/people/u_nobody")).shows).toEqual({ note: expect.stringContaining("no access") });
});

it("follows the filters on the page", async () => {
  const all = await load("/w/studio/p/REG/list");
  const { shows } = await load("/w/studio/p/REG/list?status=TODO");
  expect(shows.active_filters.status).toEqual(["TODO"]);
  expect(shows.matching_issues).toBeLessThan(all.shows.matching_issues);
});

it("uses the person's own access", async () => {
  const viewer = await load("/w/studio/p/REG/people", "u_samira");
  expect(viewer.shows.people.every((person: object) => !("free_points" in person))).toBe(true);
  const hidden = await load("/w/studio/p/DEM/board", "u_samira");
  expect(hidden.shows).toEqual({ note: expect.stringContaining("no access") });
});

it("puts the latest page beside the question", async () => {
  const { label, path, data } = await load("/w/studio/p/REG/board");
  const contents = buildContents({
    conversation: { summary: null }, stage: "page", today: "2026-12-20", userName: "Maya", workspaceName: "Studio", page: { label, path, data },
    project: null, window: null, team: null, plan: null, sources: [],
    history: [{ _id: "m", conversationId: "c", seq: 1, role: "user", status: "COMPLETE", error: null, createdAt: "", endedAt: "", page: label, parts: [{ type: "text", text: "What's blocked here?" }] }],
  });
  const [facts, question] = contents[0].parts;
  expect(JSON.parse((facts.text ?? "").split("\n")[1]).current_page.name).toBe("REG Board");
  expect(question.text).toBe("(Sent from page: REG Board)\nWhat's blocked here?");
});

it("repairs links in replies and drops ones outside the workspace", () => {
  const good = "[REG-5 Sign-in](/w/studio/p/REG/issues/REG-5)";
  expect(repairLinks(good, "studio")).toBe(good);
  expect(repairLinks("[REG-5 Sign-in](%2Fw%2Fstudio%2Fp%2FREG%2Fissues%2FREG-5)", "studio")).toBe(good);
  expect(repairLinks("[REG-5 Sign-in](https://www.regista.app/w/studio/p/REG/issues/REG-5)", "studio")).toBe(good);
  expect(repairLinks("See [this](https://evil.example/x) and [that](/w/other/my-work).", "studio")).toBe("See this and that.");
});
