import { Router } from "express";
import { SaveDocumentInputSchema, WorkspaceApiError } from "@shared/contracts";
import type {
  DocumentRevision,
  Issue,
  RequirementDocument,
} from "@shared/contracts";
import { canPerform } from "@shared/domain";
import { getDb, withTransaction } from "../../db/client";
import { makeId, sanitizeText, sha256 } from "../../lib/crypto";
import {
  asyncHandler,
  requireProjectAccess,
  requireWorkspaceAccess,
} from "../../middleware";

export const docsRouter = Router();

docsRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/documents",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const project = req.projectDoc!;
    const [docs, revs, issues] = await Promise.all([
      db
        .collection("documents")
        .find({ projectId: project.id })
        .sort({ updatedAt: -1 })
        .toArray(),
      db
        .collection<DocumentRevision>("docRevisions")
        .find({ projectId: project.id })
        .sort({ revision: -1 })
        .toArray(),
      db
        .collection<Issue>("issues")
        .find({ projectId: project.id, archivedAt: null })
        .toArray(),
    ]);

    const result: RequirementDocument[] = docs.map((doc) => {
      const docRevs = revs.filter((r) => r.documentId === doc.id);
      const currentRevision =
        docRevs.find((r) => r.id === doc.currentRevisionId) ?? docRevs[0];
      const linkedIssueCounts: Record<string, number> = {};
      for (const ref of currentRevision?.requirementRefs ?? []) {
        linkedIssueCounts[ref.id] = issues.filter((i) =>
          i.provenance?.requirementRefs?.includes(ref.id)
        ).length;
      }
      return {
        id: doc.id,
        workspaceId: doc.workspaceId,
        projectId: doc.projectId,
        title: doc.title,
        currentRevisionId: doc.currentRevisionId,
        currentRevision,
        revisions: docRevs,
        linkedIssueCounts,
        version: doc.version,
        updatedAt: doc.updatedAt,
      };
    });

    res.status(200).json({ data: result });
  })
);

docsRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/documents",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const ws = req.workspaceDoc!;
    const project = req.projectDoc!;
    if (!project.active || project.archivedAt) {
      throw new WorkspaceApiError({
        status: 422,
        code: "ARCHIVED_READONLY",
        message: "Archived projects are read-only.",
      });
    }
    if (!canPerform(req.effectiveRole!, "DOCS_EDIT")) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Project Leads or Admins can edit requirement documents.",
      });
    }
    const parsed = SaveDocumentInputSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const err of parsed.error.issues) {
        fieldErrors[err.path.join(".")] = err.message;
      }
      throw new WorkspaceApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid document revision input.",
        fieldErrors,
      });
    }

    const data = parsed.data;
    const cleanMd = sanitizeText(data.markdown);
    const reqMatches = Array.from(new Set(cleanMd.match(/REQ-\d+/g) ?? []));
    const extractedRefs = reqMatches.map((id, idx) => ({
      id,
      section: `${idx + 1}.1`,
      summary: `Requirement reference ${id}`,
      category: "FUNCTIONAL" as const,
    }));

    const now = new Date().toISOString();

    const savedRev = await withTransaction(async (session, db) => {
      if (data.documentId) {
        const doc = await db.collection("documents").findOne(
          { id: data.documentId, projectId: project.id },
          { session }
        );
        if (!doc) {
          throw new WorkspaceApiError({
            status: 404,
            code: "NOT_FOUND",
            message: "Requirement document not found.",
          });
        }
        if (data.expectedVersion && doc.version !== data.expectedVersion) {
          throw new WorkspaceApiError({
            status: 409,
            code: "VERSION_CONFLICT",
            message: "Document was updated elsewhere. Your draft has been preserved.",
          });
        }
        const prevRev = await db
          .collection<DocumentRevision>("docRevisions")
          .findOne({ id: doc.currentRevisionId }, { session });
        const nextRevNum = (prevRev?.revision ?? doc.version) + 1;

        const rev: DocumentRevision = {
          id: makeId("docv"),
          documentId: doc.id,
          workspaceId: ws.id,
          projectId: project.id,
          revision: nextRevNum,
          title: data.title,
          markdown: cleanMd,
          changeSummary: data.changeSummary,
          goal: data.goal,
          scopeSummary: data.scopeSummary,
          exclusions: data.exclusions,
          constraints: data.constraints,
          openQuestions: data.openQuestions.filter((q) => q.trim().length > 0),
          targetDate: data.targetDate,
          requirementRefs:
            extractedRefs.length > 0
              ? extractedRefs
              : prevRev?.requirementRefs ?? [],
          authorId: req.authUser!.id,
          authorName: req.authUser!.name,
          contentHash: sha256(cleanMd),
          createdAt: now,
        };
        await db.collection("docRevisions").insertOne(rev, { session });
        await db.collection("documents").updateOne(
          { id: doc.id },
          {
            $set: {
              title: data.title,
              currentRevisionId: rev.id,
              updatedAt: now,
            },
            $inc: { version: 1 },
          },
          { session }
        );
        await db
          .collection("projects")
          .updateOne(
            { id: project.id },
            { $inc: { contextVersion: 1 } },
            { session }
          );
        return rev;
      }

      const docId = makeId("doc");
      const rev: DocumentRevision = {
        id: makeId("docv"),
        documentId: docId,
        workspaceId: ws.id,
        projectId: project.id,
        revision: 1,
        title: data.title,
        markdown: cleanMd,
        changeSummary: data.changeSummary,
        goal: data.goal,
        scopeSummary: data.scopeSummary,
        exclusions: data.exclusions,
        constraints: data.constraints,
        openQuestions: data.openQuestions.filter((q) => q.trim().length > 0),
        targetDate: data.targetDate,
        requirementRefs:
          extractedRefs.length > 0
            ? extractedRefs
            : [{ id: "REQ-1", section: "1.1", summary: data.title, category: "FUNCTIONAL" }],
        authorId: req.authUser!.id,
        authorName: req.authUser!.name,
        contentHash: sha256(cleanMd),
        createdAt: now,
      };
      await db.collection("documents").insertOne(
        {
          id: docId,
          workspaceId: ws.id,
          projectId: project.id,
          title: data.title,
          currentRevisionId: rev.id,
          version: 1,
          updatedAt: now,
        },
        { session }
      );
      await db.collection("docRevisions").insertOne(rev, { session });
      await db
        .collection("projects")
        .updateOne(
          { id: project.id },
          { $inc: { contextVersion: 1 } },
          { session }
        );
      return rev;
    });

    res.status(201).json({ data: savedRev });
  })
);
