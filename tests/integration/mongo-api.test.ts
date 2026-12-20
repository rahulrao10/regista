import "dotenv/config";
import http from "http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpWorkspaceApi } from "@adapters/http/http-api";
import { createSeedFixtureDatabase, FixtureWorkspaceApi, FIXTURE_NOW_ISO } from "@adapters/index";
import { createApiApp } from "@server/app";
import { closeDb, getDb } from "@server/db/client";
import { DEV_SEED_PASSWORD, seedMongoDatabase } from "@server/db/seed";

const hasMongoUri = Boolean(process.env.MONGODB_URI?.trim());

describe.skipIf(!hasMongoUri)(
  "Gate G2 Express + MongoDB Replica-Set Integration (BE-201..BE-208)",
  () => {
    let server: http.Server;
    let baseUrl: string;
    const originalDbName = process.env.MONGODB_DB_NAME;

    beforeAll(async () => {
      // Use a dedicated isolated test database so we never clobber user's main DB
      process.env.MONGODB_DB_NAME = "regista_integration_test";
      await seedMongoDatabase({ reset: true });

      const app = createApiApp();
      server = app.listen(0, "127.0.0.1");
      await new Promise<void>((resolve) => server.once("listening", () => resolve()));
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        throw new Error("Failed to bind ephemeral integration test port.");
      }
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }, 30000);

    afterAll(async () => {
      if (server) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
      try {
        const db = await getDb();
        await db.dropDatabase();
      } catch {
        // ignore cleanup errors
      }
      await closeDb();
      process.env.MONGODB_DB_NAME = originalDbName;
    });

    async function signInAs(email: string): Promise<HttpWorkspaceApi> {
      const loginClient = new HttpWorkspaceApi({ baseUrl });
      await loginClient.signIn({ email, password: DEV_SEED_PASSWORD });
      const cookie = loginClient.lastSetCookieHeader?.split(";")[0] ?? null;
      expect(cookie).toBeTruthy();
      return new HttpWorkspaceApi({ baseUrl, cookieHeader: cookie });
    }

    it("AT-10: My Work matches the demo adapter and loses a project with its membership", async () => {
      const fixture = new FixtureWorkspaceApi({ db: createSeedFixtureDatabase(), currentUserId: "u_ana", nowIso: FIXTURE_NOW_ISO });
      const ana = await signInAs("ana@studio.example");
      const [live, demo] = await Promise.all([ana.getMyWork("studio"), fixture.getMyWork("studio")]);
      const keys = (work: typeof live) => ({
        counts: { ...work.counts, dueSoon: 0 },
        groups: [work.inProgress, work.readyToStart, work.blocked].map((items) => items.map(({ key }) => key)),
        nextStatuses: work.nextStatuses,
        waiting: work.waiting,
      });
      expect(keys(live)).toEqual(keys(demo));
      expect((await ana.getMyRecentChanges("studio")).map(({ eventId }) => eventId))
        .toEqual((await fixture.getMyRecentChanges("studio")).map(({ eventId }) => eventId));

      const db = await getDb();
      const project = live.inProgress[0].projectId;
      await db.collection("projectMembers").updateOne({ projectId: project, userId: "u_ana" }, { $set: { active: false } });
      try {
        const after = await ana.getMyWork("studio");
        expect([...after.inProgress, ...after.readyToStart, ...after.blocked].filter(({ projectId }) => projectId === project)).toEqual([]);
        expect(after.waiting).toEqual([]);
        expect(await ana.getMyRecentChanges("studio")).toEqual([]);
      } finally {
        await db.collection("projectMembers").updateOne({ projectId: project, userId: "u_ana" }, { $set: { active: true } });
      }
    });

    it("AT-17: people pages match the demo adapter, hide other projects and lose access with membership", async () => {
      const fixture = new FixtureWorkspaceApi({ db: createSeedFixtureDatabase(), currentUserId: "u_ana", nowIso: FIXTURE_NOW_ISO });
      const ana = await signInAs("ana@studio.example");
      const read = async (api: typeof ana | typeof fixture) => ({
        everyone: await api.listPeople("studio"),
        filtered: await api.listPeople("studio", { q: "noor", skill: "playwright", project: "REG" }),
        profile: await api.getPerson("studio", "u_noor"),
        preview: await api.getPersonPreview("studio", "u_noor"),
        work: await api.listPersonWork("studio", "u_noor"),
        activity: (await api.listPersonActivity("studio", "u_dev")).map(({ eventId }) => eventId),
        mine: await api.getMyProfile("studio"),
      });
      const live = await read(ana);
      expect(live).toEqual(await read(fixture));
      expect(JSON.stringify(live)).not.toMatch(/passwordHash|usablePoints|timeOff|availability/i);

      const { email: _email, version, ...mine } = live.mine;
      const input = { ...mine, jobTitle: "Design engineer", expectedVersion: version };
      expect(await ana.updateMyProfile("studio", input)).toMatchObject({ jobTitle: "Design engineer", version: version + 1 });
      await expect(ana.updateMyProfile("studio", input)).rejects.toMatchObject({ status: 409 });
      await expect(ana.updateMyProfile("studio", { ...input, userId: "u_maya", role: "ADMIN" } as typeof input)).rejects.toMatchObject({ status: 400 });

      const db = await getDb();
      await db.collection("projectMembers").updateMany({ userId: "u_noor" }, { $set: { active: false } });
      try {
        expect((await ana.listPeople("studio")).people.map(({ id }) => id)).not.toContain("u_noor");
        for (const read of [() => ana.getPerson("studio", "u_noor"), () => ana.getPersonPreview("studio", "u_noor"), () => ana.listPersonWork("studio", "u_noor"), () => ana.listPersonActivity("studio", "u_noor")]) {
          await expect(read()).rejects.toMatchObject({ status: 404 });
        }
      } finally {
        await db.collection("projectMembers").updateMany({ userId: "u_noor" }, { $set: { active: true } });
      }
    });

    it("AT-17: photos are stored once, belong to the session and are only for people in the same workspace", async () => {
      const dev = await signInAs("dev@studio.example");
      const samira = await signInAs("samira@studio.example");
      const db = await getDb();
      const link = async () => (await samira.getPerson("studio", "u_dev")).avatarUrl ?? "";
      await expect(dev.updateMyPhoto("studio", "iVBORw0KGgo=")).rejects.toMatchObject({ status: 400 });
      // The largest photo allowed must also fit within the server's request limit.
      const largest = `/9j/${"A".repeat(270_000 - 4)}`;
      await dev.updateMyPhoto("studio", largest);
      const first = (await link()).replace("/photos/", "");
      await dev.updateMyPhoto("studio", "/9j/4BBQ");
      const id = (await link()).replace("/photos/", "");
      expect(await samira.getPhoto(id)).toEqual({ image: "/9j/4BBQ" });
      await expect(samira.getPhoto(first)).rejects.toMatchObject({ status: 404 });
      expect(await db.collection("profilePhotos").countDocuments({ userId: "u_dev" })).toBe(1);
      await expect(new HttpWorkspaceApi({ baseUrl }).getPhoto(id)).rejects.toMatchObject({ status: 401 });

      await db.collection("workspaceMembers").updateOne({ userId: "u_samira" }, { $set: { active: false } });
      try {
        await expect(samira.getPhoto(id)).rejects.toMatchObject({ status: 404 });
      } finally {
        await db.collection("workspaceMembers").updateOne({ userId: "u_samira" }, { $set: { active: true } });
      }
      await dev.updateMyPhoto("studio", null);
      expect(await link()).toBe("");
      expect(await db.collection("profilePhotos").countDocuments({})).toBe(0);
    });

    it("AT-01 & AT-17: authenticates via Mongo sessions, enforces project isolation & Viewer RBAC", async () => {
      const anon = new HttpWorkspaceApi({ baseUrl });
      expect(await anon.getSession()).toBeNull();
      await expect(anon.listProjects("studio")).rejects.toMatchObject({
        status: 401,
        code: "UNAUTHORIZED",
      });

      const viewer = await signInAs("samira@studio.example");
      // Samira is not a member of DEM -> 403
      await expect(viewer.getProject("studio", "DEM")).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
      // Samira cannot create issues -> 403
      await expect(
        viewer.createIssue("studio", "REG", {
          title: "Blocked by RBAC",
          description: "",
          type: "TASK",
          priority: "MEDIUM",
          storyPoints: 3,
          assigneeId: null,
          parentId: null,
          dependsOn: [],
          acceptanceCriteria: [],
          labels: [],
          requiredSkills: [],
          startDate: null,
          dueDate: null,
        })
      ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

      // Viewer overview does NOT leak individual capacity windows
      const ov = await viewer.getOverview("studio", "REG");
      const anaRow = ov.workload.find((w) => w.userId === "u_ana");
      expect(anaRow?.usableCapacity).toBeUndefined();
    });

    it("AT-02, AT-03, AT-06: atomic issue create with idempotency, 409 conflict, dependency cycle rollback, and outbox write", async () => {
      const lead = await signInAs("maya@studio.example");

      const created = await lead.createIssue(
        "studio",
        "REG",
        {
          title: "Persist canonical issue in MongoDB",
          description: "Verified via multi-doc transaction",
          type: "STORY",
          priority: "HIGH",
          storyPoints: 5,
          assigneeId: "u_dev",
          parentId: "iss_reg_1",
          dependsOn: [],
          acceptanceCriteria: ["Survives restart."],
          labels: ["mongodb"],
          requiredSkills: ["backend"],
          startDate: "2027-01-12",
          dueDate: "2027-01-20",
        },
        "idem-mongo-1"
      );
      expect(created.key).toBe("REG-17");

      // Idempotent retry returns exact same issue
      const retried = await lead.createIssue(
        "studio",
        "REG",
        {
          title: "Persist canonical issue in MongoDB",
          description: "",
          type: "STORY",
          priority: "HIGH",
          storyPoints: 5,
          assigneeId: "u_dev",
          parentId: null,
          dependsOn: [],
          acceptanceCriteria: [],
          labels: [],
          requiredSkills: [],
          startDate: null,
          dueDate: null,
        },
        "idem-mongo-1"
      );
      expect(retried.id).toBe(created.id);

      // Update priority without changing storyPoints
      const updated = await lead.updateIssue("studio", "REG", created.id, {
        expectedVersion: 1,
        priority: "HIGHEST",
      });
      expect(updated.version).toBe(2);
      expect(updated.storyPoints).toBe(5);

      // Stale version returns 409
      await expect(
        lead.updateIssue("studio", "REG", created.id, {
          expectedVersion: 1,
          title: "Stale write",
        })
      ).rejects.toMatchObject({ status: 409, code: "VERSION_CONFLICT" });

      // Dependency cycle rejected (REG-5 already depends on REG-4)
      await expect(
        lead.setDependencies("studio", "REG", "iss_reg_4", {
          dependsOn: ["iss_reg_5"],
          expectedVersion: 2,
        })
      ).rejects.toMatchObject({ status: 422, code: "CYCLE_DETECTED" });

      // Outbox recorded the committed events
      const db = await getDb();
      const outboxCount = await db
        .collection("outbox")
        .countDocuments({ entityId: created.id });
      expect(outboxCount).toBeGreaterThanOrEqual(2);
    });

    it("AT-09: persists immutable document revisions with optimistic version check", async () => {
      const lead = await signInAs("maya@studio.example");
      const docs = await lead.listDocuments("studio", "REG");
      expect(docs.length).toBeGreaterThanOrEqual(1);

      const rev4 = await lead.saveDocumentRevision("studio", "REG", {
        documentId: docs[0].id,
        expectedVersion: docs[0].version,
        title: docs[0].title,
        markdown: `${docs[0].currentRevision.markdown}\n\n## 5. Mongo Persistence (REQ-7)`,
        changeSummary: "Added REQ-7 Mongo persistence verification",
        goal: docs[0].currentRevision.goal,
        scopeSummary: docs[0].currentRevision.scopeSummary,
        exclusions: docs[0].currentRevision.exclusions,
        constraints: docs[0].currentRevision.constraints,
        openQuestions: [],
        targetDate: "2027-02-28",
      });
      expect(rev4.revision).toBe(4);

      await expect(
        lead.saveDocumentRevision("studio", "REG", {
          documentId: docs[0].id,
          expectedVersion: 3, // stale!
          title: docs[0].title,
          markdown: "stale",
          changeSummary: "stale",
          goal: "",
          scopeSummary: "",
          exclusions: "",
          constraints: "",
          openQuestions: [],
          targetDate: null,
        })
      ).rejects.toMatchObject({ status: 409, code: "VERSION_CONFLICT" });
    });
  }
);
