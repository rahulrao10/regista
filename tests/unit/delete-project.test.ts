import { expect, it } from "vitest";
import { FixtureWorkspaceApi } from "@adapters/fixture/fixture-api";
import { createSeedFixtureDatabase } from "@adapters/fixture/seed";

it("deletes a project with everything in it, and only for Leads and Admins", async () => {
  const db = createSeedFixtureDatabase();
  const as = (currentUserId: string) => new FixtureWorkspaceApi({ db, currentUserId });
  const project = db.projects.find(({ key }) => key === "REG")!;
  const [others, capacity] = [db.projects.length - 1, db.capacityWindows.length];

  for (const id of ["u_samira", "u_ana"]) {
    await expect(as(id).deleteProject("studio", "REG")).rejects.toMatchObject({ status: 403 });
  }
  await as("u_maya").deleteProject("studio", "REG");

  for (const items of [db.projectMembers, db.issues, db.comments, db.activity, db.documents, db.planRuns]) {
    expect(items.some(({ projectId }) => projectId === project.id)).toBe(false);
  }
  expect(db.notifications.some(({ targetUrl }) => targetUrl.includes("/p/REG/"))).toBe(false);
  expect([db.projects.length, db.capacityWindows.length]).toEqual([others, capacity]);
  await expect(as("u_maya").getProject("studio", "REG")).rejects.toMatchObject({ status: 404 });
});
