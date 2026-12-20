import { beforeEach, describe, expect, it } from "vitest";
import { createSeedFixtureDatabase, FixtureWorkspaceApi, FIXTURE_NOW_ISO } from "@adapters/index";
import { initialsOf } from "@shared/domain";

describe("People", () => {
  let db: ReturnType<typeof createSeedFixtureDatabase>;
  const as = (currentUserId: string) => new FixtureWorkspaceApi({ db, currentUserId, nowIso: FIXTURE_NOW_ISO });
  const names = async (viewer: string, filters = {}) => (await as(viewer).listPeople("studio", filters)).people.map(({ id }) => id).sort();
  const membership = (project: string, user: string) => db.projectMembers.find((item) => item.projectId === project && item.userId === user)!;

  beforeEach(() => {
    db = createSeedFixtureDatabase();
    // A private project only Maya and Noor are in, with a skill and an issue found nowhere else.
    db.projects.push({ ...db.projects[0], id: "proj_sec", key: "SEC", name: "Secret Launch" });
    for (const userId of ["u_maya", "u_noor"]) {
      db.projectMembers.push({ ...membership("proj_reg", userId), id: `pm_sec_${userId}`, projectId: "proj_sec", skillTags: ["cryptography"] });
    }
    db.issues.push({ ...db.issues[1], id: "i_sec", key: "SEC-1", projectId: "proj_sec", projectKey: "SEC", title: "Secret issue", assigneeId: "u_noor", status: "TODO", resolution: null, updatedAt: "2030-01-01T00:00:00.000Z" });
    db.activity.push({ ...db.activity[0], id: "a_sec", eventId: "e_sec", projectId: "proj_sec", projectKey: "SEC", issueId: "i_sec", issueKey: "SEC-1", actorId: "u_noor" });
  });

  it("shows admins everyone, and members only people they share a project with", async () => {
    expect(await names("u_maya")).toHaveLength(5);
    membership("proj_reg", "u_samira").active = false;
    expect(await names("u_maya")).toContain("u_samira");
    expect(await names("u_ana")).toEqual(["u_ana", "u_dev", "u_maya", "u_noor"]);
    expect(await names("u_samira")).toEqual(["u_samira"]);
  });

  it("finds a colleague by a visible skill, never by one from a hidden project", async () => {
    expect(await names("u_ana", { skill: "playwright" })).toEqual(["u_noor"]);
    expect(await names("u_ana", { q: "PLAYWRIGHT" })).toEqual(["u_noor"]);
    expect(await names("u_ana", { skill: "cryptography" })).toEqual([]);
    expect(await names("u_ana", { q: "crypto" })).toEqual([]);
    expect(await names("u_ana", { project: "SEC" })).toEqual([]);
    expect(await names("u_noor", { skill: "cryptography" })).toEqual(["u_maya", "u_noor"]);
  });

  it("leaves no trace of a hidden project in anything returned", async () => {
    const ana = as("u_ana");
    const everything = JSON.stringify([
      await ana.listPeople("studio"), await ana.getPerson("studio", "u_noor"), await ana.getPersonPreview("studio", "u_noor"),
      await ana.listPersonWork("studio", "u_noor"), await ana.listPersonActivity("studio", "u_noor"),
    ]);
    expect(everything).not.toMatch(/SEC|Secret|cryptography/);
    expect(JSON.stringify(await as("u_noor").getPerson("studio", "u_noor"))).toMatch(/SEC-1/);
  });

  it("never returns capacity, time off or availability notes", async () => {
    const maya = as("u_maya");
    const everything = JSON.stringify([await maya.listPeople("studio"), await maya.getPerson("studio", "u_dev")]);
    expect(everything).not.toMatch(/usablePoints|timeOff|availability|Out Jan 15|passwordHash/i);
  });

  it("gives the same answer for unknown and hidden people, on every read, once access is gone", async () => {
    membership("proj_reg", "u_samira").active = false;
    const ana = as("u_ana");
    const reads: Array<(id: string) => Promise<unknown>> = [
      (id) => ana.getPerson("studio", id), (id) => ana.getPersonPreview("studio", id), (id) => ana.listPersonWork("studio", id), (id) => ana.listPersonActivity("studio", id),
    ];
    for (const read of reads) {
      const answers = await Promise.all(["u_samira", "u_nobody"].map((id) => read(id).catch((error) => [error.status, error.message])));
      expect(answers[0]).toEqual([404, "This person isn't available."]);
      expect(answers[1]).toEqual(answers[0]);
    }
    db.workspaceMembers.find(({ userId }) => userId === "u_dev")!.active = false;
    await expect(as("u_maya").getPerson("studio", "u_dev")).rejects.toMatchObject({ status: 404 });
  });

  it("keeps bios out of every other response", async () => {
    const maya = as("u_maya");
    const others = JSON.stringify([await maya.getSession(), await maya.listMembers("studio", "REG"), await maya.getWorkspaceSettings("studio"), await maya.listFixtureUsers()]);
    expect(others).not.toMatch(/workingWithMe|"bio"|profileVersion/);
    expect(others).toMatch(/images\/people\/maya\.jpg/);
  });

  it("saves my own profile once per version and updates my name everywhere", async () => {
    const ana = as("u_ana");
    const { version, email: _email, ...mine } = await ana.getMyProfile("studio");
    const input = { ...mine, name: "  Ana Maria Costa ", jobTitle: "", timezone: "Asia/Tokyo", expectedVersion: version };
    expect(await ana.updateMyProfile("studio", input)).toMatchObject({ name: "Ana Maria Costa", jobTitle: null, timezone: "Asia/Tokyo", version: version + 1 });
    await expect(ana.updateMyProfile("studio", input)).rejects.toMatchObject({ status: 409, code: "VERSION_CONFLICT" });
    expect((await ana.getSession())!.user).toMatchObject({ name: "Ana Maria Costa", initials: "AC" });
    expect((await as("u_dev").getPerson("studio", "u_ana")).jobTitle).toBeNull();
    expect((await ana.getMyWork("studio")).timezone).toBe("Asia/Tokyo");
  });

  it("rejects other people's IDs, privileged fields and bad values", async () => {
    const samira = as("u_samira");
    const { version, email, ...mine } = await samira.getMyProfile("studio");
    const valid = { ...mine, expectedVersion: version };
    for (const extra of [{ id: "u_maya" }, { userId: "u_maya" }, { role: "ADMIN" }, { email }, { avatarUrl: "https://example.com/x.jpg" }, { usablePoints: 9 }]) {
      await expect(samira.updateMyProfile("studio", { ...valid, ...extra } as typeof valid)).rejects.toMatchObject({ status: 400 });
    }
    await expect(samira.updateMyProfile("studio", { ...valid, name: " ", timezone: "Mars/Base", jobTitle: "x".repeat(81) })).rejects.toMatchObject({
      fieldErrors: { name: expect.any(String), timezone: expect.any(String), jobTitle: expect.any(String) },
    });
    expect(await samira.getMyProfile("studio")).toEqual({ ...mine, email, version });
  });

  it("saves, replaces and removes only my own photo", async () => {
    const ana = as("u_ana");
    const photoOf = async (viewer: string) => (await as(viewer).getPerson("studio", "u_ana")).avatarUrl;
    for (const bad of ["", "iVBORw0KGgo=", "data:image/jpeg;base64,/9j/4AAQ", "/9j/<svg>", `/9j/${"A".repeat(270_000)}`]) {
      await expect(ana.updateMyPhoto("studio", bad)).rejects.toMatchObject({ status: 400 });
    }
    expect(await photoOf("u_dev")).toBe("/images/people/ana.jpg");
    await ana.updateMyPhoto("studio", "/9j/4AAQ");
    const first = (await photoOf("u_dev"))!.replace("/photos/", "");
    expect(await as("u_dev").getPhoto(first)).toEqual({ image: "/9j/4AAQ" });
    await ana.updateMyPhoto("studio", "/9j/4BBQ");
    await expect(as("u_dev").getPhoto(first)).rejects.toMatchObject({ status: 404 });
    await ana.updateMyPhoto("studio", null);
    expect(await photoOf("u_dev")).toBeUndefined();
    expect((await as("u_dev").getPerson("studio", "u_dev")).avatarUrl).toBe("/images/people/dev.jpg");
  });

  it("pages after filtering", async () => {
    for (let n = 0; n < 30; n++) {
      db.users.push({ ...db.users[1], id: `u_x${n}`, email: `x${n}@studio.example`, name: `Extra ${n}` });
      db.workspaceMembers.push({ ...db.workspaceMembers[1], userId: `u_x${n}` });
    }
    const last = await as("u_maya").listPeople("studio", { q: "extra", page: 99 });
    expect(last).toMatchObject({ total: 30, visibleTotal: 35, page: 2, pageCount: 2 });
    expect(last.people).toHaveLength(6);
    expect((await as("u_ana").listPeople("studio")).visibleTotal).toBe(5);
  });

  it("makes initials from the first and last name", () => {
    expect([initialsOf("Maya Chen"), initialsOf("Noor"), initialsOf("ana maria costa")]).toEqual(["MC", "N", "AC"]);
  });
});
