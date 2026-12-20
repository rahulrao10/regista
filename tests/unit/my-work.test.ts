import { beforeEach, describe, expect, it } from "vitest";
import { createSeedFixtureDatabase, FixtureWorkspaceApi, FIXTURE_NOW_ISO } from "@adapters/index";
import type { ActivityEvent, Issue } from "@shared/contracts";
import { buildMyWork, dateIn, recentChanges, splitAttention, waitingTotals, workGroup } from "@shared/domain";

const seed = createSeedFixtureDatabase();
const template = seed.issues.find(({ type }) => type === "TASK")!;
const make = (key: string, patch: Partial<Issue> = {}): Issue => ({
  ...template, id: key, key, title: key, status: "TODO", resolution: null, assigneeId: "me", dependsOn: [], dueDate: null,
  priority: "MEDIUM", archivedAt: null, parentId: null, projectId: "p1", projectKey: "REG", ...patch,
});
const people = new Map(["me", "ana", "dev"].map((id) => [id, { id, name: id, initials: "X", avatarColor: "" }]));
const build = (issues: Issue[], extra: Partial<Parameters<typeof buildMyWork>[0]> = {}) =>
  buildMyWork({ userId: "me", issues, roleFor: () => "MEMBER", people, nowIso: "2027-01-12T10:00:00.000Z", ...extra });
const all = (work: ReturnType<typeof build>) => [...work.inProgress, ...work.readyToStart, ...work.blocked];

describe("My Work", () => {
  it("shows the worked example: due today, two dependents, one teammate", () => {
    const issues = [
      make("A", { dueDate: "2027-01-12" }),
      make("B", { assigneeId: "ana", dependsOn: ["A"] }),
      make("C", { assigneeId: "ana", dependsOn: ["A", "A"] }),
    ];
    const work = build(issues);
    expect(work.counts.totalOpen).toBe(1);
    expect(splitAttention(all(work), "2027-01-12").attention.map(({ key }) => key)).toEqual(["A"]);
    expect(waitingTotals(work.waiting, "me")).toEqual({ issues: 2, people: 1 });
    // A dependent that is no longer readable leaves both the count and the list.
    const fewer = build(issues.slice(0, 2));
    expect(waitingTotals(fewer.waiting, "me")).toEqual({ issues: 1, people: 1 });
    expect(fewer.waiting[0].dependents.map(({ key }) => key)).toEqual(["B"]);
  });

  it("counts unassigned dependents as issues only, and shared dependents once", () => {
    const work = build([
      make("A"), make("B"),
      make("C", { assigneeId: null, dependsOn: ["A", "B"] }),
      make("D", { assigneeId: "dev", dependsOn: ["A"], status: "DONE", resolution: "COMPLETED" }),
    ]);
    expect(waitingTotals(work.waiting, "me")).toEqual({ issues: 1, people: 0 });
  });

  it("sorts by deadline, undated last, then priority, then key", () => {
    const work = build([
      make("REG-10"), make("REG-9"), make("REG-1", { priority: "HIGHEST" }),
      make("REG-3", { dueDate: "2027-02-01" }), make("REG-2", { dueDate: "2027-01-20", priority: "LOWEST" }),
    ]);
    expect(work.readyToStart.map(({ key }) => key)).toEqual(["REG-2", "REG-3", "REG-1", "REG-9", "REG-10"]);
  });

  it("keeps a blocked issue blocked in Needs attention and puts overdue before today", () => {
    const work = build([make("A", { dueDate: "2027-01-12" }), make("B", { dueDate: "2027-01-10", dependsOn: ["X"] }), make("X", { assigneeId: "ana" }), make("C")]);
    const { attention, rest } = splitAttention(all(work), "2027-01-12");
    expect(attention.map(({ key }) => key)).toEqual(["B", "A"]);
    expect(workGroup(attention[0])).toBe("blocked");
    expect(rest.map(({ key }) => key)).toEqual(["C"]);
    expect(work.nextStatuses.B).toEqual([]);
    expect(work.nextStatuses.A).toEqual(["IN_PROGRESS"]);
  });

  it("offers no status changes to viewers", () => {
    expect(build([make("A")], { roleFor: () => "VIEWER" }).nextStatuses.A).toEqual([]);
  });

  it("uses the member's calendar date on both sides of midnight", () => {
    const at = "2027-01-12T20:00:00.000Z";
    expect(dateIn("Asia/Kolkata", at)).toBe("2027-01-13");
    expect(dateIn("America/Los_Angeles", "2027-01-12T05:00:00.000Z")).toBe("2027-01-11");
    expect(dateIn("not/a-zone", at)).toBe("2027-01-12");
    const due = [make("A", { dueDate: "2027-01-13" })];
    expect(splitAttention(due, dateIn("Asia/Kolkata", at)).attention).toHaveLength(1);
    expect(splitAttention(due, dateIn("UTC", at)).attention).toHaveLength(0);
  });

  it("lists each recent event once, newest first, up to five", () => {
    const events = [1, 2, 2, 3, 4, 5, 6].map((n) => ({ ...seed.activity[0], id: `a${n}`, eventId: `e${n}`, createdAt: `2027-01-0${n}T00:00:00.000Z` }) as ActivityEvent);
    expect(recentChanges(events).map(({ eventId }) => eventId)).toEqual(["e6", "e5", "e4", "e3", "e2"]);
  });
});

describe("My Work through the demo adapter", () => {
  let db: ReturnType<typeof createSeedFixtureDatabase>;
  const as = (currentUserId: string) => new FixtureWorkspaceApi({ db, currentUserId, nowIso: FIXTURE_NOW_ISO });
  beforeEach(() => { db = createSeedFixtureDatabase(); });

  it("follows reassignment and completion, and only shows my own changes", async () => {
    const before = await as("u_dev").getMyWork("studio");
    const issue = all(before)[0];
    await as("u_maya").updateIssue("studio", issue.projectKey, issue.id, { assigneeId: "u_ana", expectedVersion: issue.version });
    expect(all(await as("u_dev").getMyWork("studio")).map(({ id }) => id)).not.toContain(issue.id);
    expect(all(await as("u_ana").getMyWork("studio")).map(({ id }) => id)).toContain(issue.id);
    const mine = new Set(db.issues.filter(({ assigneeId }) => assigneeId === "u_ana").map(({ id }) => id));
    const changes = await as("u_ana").getMyRecentChanges("studio");
    expect(changes.length).toBeGreaterThan(0);
    expect(changes.every(({ issueId }) => mine.has(issueId!))).toBe(true);
  });

  it("drops everything from a project once access is gone or it is archived", async () => {
    const work = await as("u_ana").getMyWork("studio");
    const key = all(work)[0].projectKey;
    const project = db.projects.find((item) => item.key === key)!;
    db.projectMembers.find((item) => item.projectId === project.id && item.userId === "u_ana")!.active = false;
    const after = await as("u_ana").getMyWork("studio");
    expect(all(after).filter(({ projectKey }) => projectKey === key)).toEqual([]);
    expect(after.waiting.filter(({ projectKey }) => projectKey === key)).toEqual([]);
    db.projectMembers.find((item) => item.projectId === project.id && item.userId === "u_ana")!.active = true;
    project.active = false;
    expect(all(await as("u_ana").getMyWork("studio")).filter(({ projectKey }) => projectKey === key)).toEqual([]);
  });
});
