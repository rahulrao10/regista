import "dotenv/config";
import http from "http";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HttpWorkspaceApi } from "@adapters/http/http-api";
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

    it("saves an accepted Reggie draft, persists the normalized plan, and rejects stale writes", async () => {
      const lead = await signInAs("maya@studio.example");
      const viewer = await signInAs("samira@studio.example");
      const id = randomUUID();
      const brief = { title: "Trail Explorer", brief: "Build a public trail search.", description: "", attachments: [], conversation: "" };
      const accepted = await lead.saveProjectBrief("studio", { id, revision: 0, brief });
      expect(accepted).toMatchObject({ id, revision: 1, brief, result: null });
      expect(await lead.listProjectDrafts("studio")).toEqual([expect.objectContaining({ id, title: brief.title })]);
      await expect(viewer.getProjectDraft("studio", id)).rejects.toMatchObject({ status: 403 });
      await expect(lead.saveProjectBrief("studio", { id, revision: 0, brief: { ...brief, title: "Stale title" } }))
        .rejects.toMatchObject({ status: 409 });

      const nativeFetch = globalThis.fetch;
      const previousKey = process.env.GEMINI_API_KEY;
      const previousModel = process.env.GEMINI_MODEL;
      process.env.GEMINI_API_KEY = "test-key";
      process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
      const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
        if (!String(url).startsWith("https://generativelanguage.googleapis.com/")) return nativeFetch(url, options);
        const request = JSON.parse(String(options?.body));
        expect(JSON.parse(request.contents[0].parts[0].text).sources[0].content).toBe(brief.brief);
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
          questions: [], epics: [{ title: "Discovery", stories: [{ title: "Find trails", sourceIndex: 0,
            tasks: [{ title: "Build search", skill: "frontend", points: 2 }],
          }] }],
        }) }] } }] }));
      });
      try {
        const generated = await lead.draftProjectPlan("studio", { id, revision: accepted.revision });
        expect(generated.revision).toBe(2);
        expect(await (await getDb()).collection("projectDraftItems").countDocuments({ draftId: id })).toBe(3);
        expect(await lead.getProjectDraft("studio", id)).toEqual(generated);
        const reviewed = await lead.reviewProjectDraft("studio", { id, revision: 2,
          titles: { "epic-0": "Discovery", "story-0-0": "Find trails", "task-0-0-0": "Implement trail search" },
        });
        expect(reviewed.reviewed).toBe(true);
        expect((await lead.getProjectDraft("studio", id)).result?.plan[0].stories[0].tasks[0].title).toBe("Implement trail search");
      } finally {
        mock.mockRestore();
        if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = previousKey;
        if (previousModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = previousModel;
      }
    }, 20000);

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
    }, 20000);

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
    }, 20000);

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
    }, 20000);
  }
);
