import { describe, expect, it, beforeEach } from "vitest";
import {
  createSeedFixtureDatabase,
  FixtureWorkspaceApi,
  FIXTURE_NOW_ISO,
} from "@adapters/index";
import type { FixtureDatabase } from "@adapters/fixture/seed";
import {
  canPerform,
  computeOverviewMetrics,
  getExecutableLeaves,
  validateDependencies,
  validateParentAssignment,
  validateStatusTransition,
} from "@shared/domain";
import { WorkspaceApiError } from "@shared/contracts";

describe("Regista G1 Domain Rules & FixtureWorkspaceApi Contract (AT-01..AT-15)", () => {
  let db: FixtureDatabase;
  let leadApi: FixtureWorkspaceApi;
  let memberApi: FixtureWorkspaceApi;
  let viewerApi: FixtureWorkspaceApi;
  let anonApi: FixtureWorkspaceApi;

  beforeEach(() => {
    db = createSeedFixtureDatabase();
    leadApi = new FixtureWorkspaceApi({
      db,
      currentUserId: "u_maya",
      nowIso: FIXTURE_NOW_ISO,
    });
    memberApi = new FixtureWorkspaceApi({
      db,
      currentUserId: "u_ana",
      nowIso: FIXTURE_NOW_ISO,
    });
    viewerApi = new FixtureWorkspaceApi({
      db,
      currentUserId: "u_samira",
      nowIso: FIXTURE_NOW_ISO,
    });
    anonApi = new FixtureWorkspaceApi({
      db,
      currentUserId: null,
      nowIso: FIXTURE_NOW_ISO,
    });
  });

  it("AT-01: enforces authentication, project isolation, and role restrictions", async () => {
    await expect(anonApi.listProjects("studio")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    // Unknown workspace rejected
    await expect(leadApi.listProjects("other-tenant")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });

    // Samira (Viewer in REG/ARC, not a member of DEM) cannot read DEM
    await expect(viewerApi.getProject("studio", "DEM")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });

    // Viewer cannot create issues
    await expect(
      viewerApi.createIssue("studio", "REG", {
        title: "Unauthorized task",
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

    // Member cannot edit planning fields (priority/SP/assignee)
    await expect(
      memberApi.updateIssue("studio", "REG", "iss_reg_8", {
        expectedVersion: 2,
        priority: "HIGHEST",
      })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    expect(canPerform("VIEWER", "ISSUE_CREATE")).toBe(false);
    expect(canPerform("MEMBER", "ISSUE_EDIT_CONTENT")).toBe(true);
    expect(canPerform("MEMBER", "ISSUE_EDIT_PLANNING_FIELDS")).toBe(false);
    expect(canPerform("LEAD", "PLANNER_RUN_AND_PUBLISH")).toBe(true);
  });

  it("AT-02 & AT-03: creates canonical issue once across all views, edits independently of priority/SP, and enforces 409 stale version conflict", async () => {
    const created = await leadApi.createIssue(
      "studio",
      "REG",
      {
        title: "Implement idempotent webhook handler",
        description: "Ensure retries do not duplicate events",
        type: "STORY",
        priority: "HIGH",
        storyPoints: 5,
        assigneeId: "u_dev",
        parentId: "iss_reg_1",
        dependsOn: [],
        acceptanceCriteria: ["Retried payload returns 200."],
        labels: ["backend"],
        requiredSkills: ["backend"],
        startDate: "2027-01-12",
        dueDate: "2027-01-18",
      },
      "idem-create-1"
    );

    expect(created.key).toBe("REG-17");
    expect(created.priority).toBe("HIGH");
    expect(created.storyPoints).toBe(5);

    // Idempotency retry returns exact same issue
    const retry = await leadApi.createIssue(
      "studio",
      "REG",
      {
        title: "Implement idempotent webhook handler",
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
      "idem-create-1"
    );
    expect(retry.id).toBe(created.id);

    // Changing priority does NOT change storyPoints
    const edited = await leadApi.updateIssue("studio", "REG", created.id, {
      expectedVersion: 1,
      priority: "HIGHEST",
    });
    expect(edited.priority).toBe("HIGHEST");
    expect(edited.storyPoints).toBe(5);
    expect(edited.version).toBe(2);

    // Stale version conflict returns 409
    await expect(
      leadApi.updateIssue("studio", "REG", created.id, {
        expectedVersion: 1,
        title: "Stale overwrite attempt",
      })
    ).rejects.toMatchObject({ status: 409, code: "VERSION_CONFLICT" });

    // Visible in List, Detail, and Overview from the single canonical store
    const detail = await leadApi.getIssue("studio", "REG", created.key);
    expect(detail.issue.priority).toBe("HIGHEST");
    expect(detail.activity.length).toBeGreaterThanOrEqual(2);
  });

  it("AT-04: enforces workflow transitions and blocks moving blocked issues into In Progress", async () => {
    // REG-5 depends on REG-4 (IN_PROGRESS), so moving REG-5 to IN_PROGRESS must fail
    await expect(
      memberApi.moveIssue("studio", "REG", "iss_reg_5", {
        toStatus: "IN_PROGRESS",
        expectedVersion: 1,
      })
    ).rejects.toMatchObject({ status: 422, code: "BLOCKED_ISSUE" });

    // Illegal jump TODO -> DONE must fail
    await expect(
      leadApi.moveIssue("studio", "REG", "iss_reg_13", {
        toStatus: "DONE",
        expectedVersion: 1,
      })
    ).rejects.toMatchObject({ status: 422, code: "INVALID_TRANSITION" });

    // Valid transition TODO -> IN_PROGRESS succeeds
    const moved = await memberApi.moveIssue("studio", "REG", "iss_reg_13", {
      toStatus: "IN_PROGRESS",
      expectedVersion: 1,
    });
    expect(moved.status).toBe("IN_PROGRESS");

    // Reopening CLOSED requires Lead + reason
    const checkNoReason = validateStatusTransition({
      issue: db.issues.find((i) => i.id === "iss_reg_6")!,
      toStatus: "TODO",
      role: "LEAD",
      allProjectIssues: db.issues.filter((i) => i.projectId === "proj_reg"),
    });
    expect(checkNoReason.allowed).toBe(false);
    expect(checkNoReason.code).toBe("VALIDATION_ERROR");
  });

  it("AT-06: rejects dependency cycles, invalid hierarchy, parent completion with open subtasks, and archiving referenced issues", async () => {
    const regIssues = db.issues.filter((i) => i.projectId === "proj_reg");

    // REG-5 depends on REG-4 -> making REG-4 depend on REG-5 creates a cycle
    const cycleCheck = validateDependencies(
      "iss_reg_4",
      ["iss_reg_5"],
      "proj_reg",
      regIssues
    );
    expect(cycleCheck.valid).toBe(false);
    expect(cycleCheck.code).toBe("CYCLE_DETECTED");

    // Subtask cannot have Epic directly as parent
    const badHierarchy = validateParentAssignment(
      "iss_reg_8",
      "SUBTASK",
      "iss_reg_1",
      "proj_reg",
      regIssues
    );
    expect(badHierarchy.valid).toBe(false);

    // Parent story REG-7 has open subtasks REG-8 & REG-9 -> cannot complete
    await expect(
      leadApi.moveIssue("studio", "REG", "iss_reg_7", {
        toStatus: "IN_REVIEW",
        expectedVersion: 2,
      })
    ).resolves.toMatchObject({ status: "IN_REVIEW" });

    await expect(
      leadApi.moveIssue("studio", "REG", "iss_reg_7", {
        toStatus: "DONE",
        expectedVersion: 3,
      })
    ).rejects.toMatchObject({ status: 422, code: "INVALID_TRANSITION" });

    // Archiving REG-4 fails because REG-5 depends on it
    await expect(
      leadApi.archiveIssue("studio", "REG", "iss_reg_4", 2)
    ).rejects.toMatchObject({ status: 422, code: "INVALID_HIERARCHY" });
  });

  it("AT-08: calculates leaf-only workload without double-counting Epics or parent stories with subtasks", async () => {
    const regIssues = db.issues.filter((i) => i.projectId === "proj_reg");
    const leaves = getExecutableLeaves(regIssues);

    // Epics (REG-1, REG-2) and parent story with subtasks (REG-7) MUST be excluded
    const leafKeys = leaves.map((l) => l.key);
    expect(leafKeys).not.toContain("REG-1");
    expect(leafKeys).not.toContain("REG-2");
    expect(leafKeys).not.toContain("REG-7");
    expect(leafKeys).toContain("REG-8");
    expect(leafKeys).toContain("REG-9");

    const overview = await leadApi.getOverview("studio", "REG");
    // Ana has open leaves: REG-5 (3) + REG-8 (3) + REG-9 (2) + REG-10 (3) = 11 pts (NOT +8 from REG-7!)
    const anaRow = overview.workload.find((w) => w.userId === "u_ana");
    expect(anaRow?.estimatedPoints).toBe(11);
    expect(anaRow?.remainingCapacity).toBe(5); // 16 - 11

    // Noor has unknown capacity => capacityStatus UNKNOWN, remainingCapacity null
    const noorRow = overview.workload.find((w) => w.userId === "u_noor");
    expect(noorRow?.capacityStatus).toBe("UNKNOWN");
    expect(noorRow?.remainingCapacity).toBeNull();

    // Unassigned row reports 1 unestimated leaf (REG-12) + 1 pt (REG-14)
    const unassignedRow = overview.workload.find((w) => w.userId === null);
    expect(unassignedRow?.estimatedPoints).toBe(1);
    expect(unassignedRow?.unestimatedCount).toBe(1);

    // Viewer does NOT see individual usable/remaining capacity details
    const viewerOverview = await viewerApi.getOverview("studio", "REG");
    const viewerAna = viewerOverview.workload.find((w) => w.userId === "u_ana");
    expect(viewerAna?.usableCapacity).toBeUndefined();
    expect(viewerAna?.remainingCapacity).toBeUndefined();
  });

  it("AT-09: creates immutable document revisions and marks open planner runs stale", async () => {
    const docsBefore = await leadApi.listDocuments("studio", "REG");
    expect(docsBefore[0].revisions.length).toBe(3);

    const rev4 = await leadApi.saveDocumentRevision("studio", "REG", {
      documentId: docsBefore[0].id,
      expectedVersion: 3,
      title: docsBefore[0].title,
      markdown: `${docsBefore[0].currentRevision.markdown}\n\n## 5. Audit Exports (REQ-7)`,
      changeSummary: "Added REQ-7 audit export requirement",
      goal: docsBefore[0].currentRevision.goal,
      scopeSummary: docsBefore[0].currentRevision.scopeSummary,
      exclusions: docsBefore[0].currentRevision.exclusions,
      constraints: docsBefore[0].currentRevision.constraints,
      openQuestions: [],
      targetDate: "2027-02-28",
    });
    expect(rev4.revision).toBe(4);

    // Earlier review run is now flagged stale and publish must return 409 STALE_PLAN
    const run = await leadApi.getPlanRun("studio", "REG", "run_review_01");
    expect(run.snapshotStale).toBe(true);
    const rev = run.revisions[0];
    await expect(
      leadApi.publishPlanRun(
        "studio",
        "REG",
        run.id,
        {
          revision: rev.revision,
          proposalHash: rev.proposalHash,
          snapshotId: run.snapshotId,
          acknowledgedWarnings: rev.validation.warnings.map((w) => w.id),
        },
        "pub-stale-attempt"
      )
    ).rejects.toMatchObject({ status: 409, code: "STALE_PLAN" });
  });

  it("AT-12, AT-14, AT-15: resolves blocking clarification, publishes exact approved revision atomically and idempotently", async () => {
    // Non-waivable blocker rejects waive
    await expect(
      leadApi.submitPlanAnswers("studio", "REG", "run_needs_input_01", [
        { findingId: "fnd_blk_1", action: "WAIVE", resolutionText: "skip" },
      ])
    ).rejects.toBeInstanceOf(WorkspaceApiError);

    // Answering blocker transitions run from NEEDS_INPUT -> REVIEW with generated draft
    const clarified = await leadApi.submitPlanAnswers(
      "studio",
      "REG",
      "run_needs_input_01",
      [
        {
          findingId: "fnd_blk_1",
          action: "ANSWER",
          resolutionText: "7-day sliding idle timeout, 30-day absolute cap.",
        },
      ]
    );
    expect(clarified.status).toBe("REVIEW");
    expect(clarified.revisions.length).toBe(1);

    // Publish run_review_01 with warning acknowledged
    const reviewRun = await leadApi.getPlanRun("studio", "REG", "run_review_01");
    const rev1 = reviewRun.revisions[0];
    const pub1 = await leadApi.publishPlanRun(
      "studio",
      "REG",
      reviewRun.id,
      {
        revision: rev1.revision,
        proposalHash: rev1.proposalHash,
        snapshotId: reviewRun.snapshotId,
        acknowledgedWarnings: rev1.validation.warnings.map((w) => w.id),
      },
      "idem-pub-1"
    );
    expect(pub1.issueMapping.length).toBe(4);

    // Retrying with same idempotency key returns exact same mapping without duplicates
    const pub2 = await leadApi.publishPlanRun(
      "studio",
      "REG",
      reviewRun.id,
      {
        revision: rev1.revision,
        proposalHash: rev1.proposalHash,
        snapshotId: reviewRun.snapshotId,
        acknowledgedWarnings: rev1.validation.warnings.map((w) => w.id),
      },
      "idem-pub-1"
    );
    expect(pub2.issueMapping).toEqual(pub1.issueMapping);

    // Verify materialized issues appear in canonical List filtered by planRunId
    const publishedIssues = await leadApi.listIssues("studio", "REG", {
      planRunId: reviewRun.id,
      includeEpics: true,
    });
    expect(publishedIssues.total).toBe(4);
    expect(publishedIssues.items[0].provenance.kind).toBe("ORCHESTRATOR");
  });
});
