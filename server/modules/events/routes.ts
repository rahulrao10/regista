import { Router } from "express";
import { WorkspaceApiError } from "@shared/contracts";
import type { Project } from "@shared/contracts";
import { getDb } from "../../db/client";
import { sseBus, type OutboxRecord } from "../../lib/outbox";
import { asyncHandler, requireWorkspaceAccess } from "../../middleware";

export const eventsRouter = Router();

eventsRouter.get(
  "/workspaces/:workspaceKey/events",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const userId = req.authUser!.id;
    const projectKey = String(req.query.project || "").toUpperCase();

    if (!projectKey) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Query parameter 'project' is required for scoped SSE.",
      });
    }

    const project = await db
      .collection<Project>("projects")
      .findOne({ workspaceId: ws.id, key: projectKey });
    if (!project) {
      throw new WorkspaceApiError({
        status: 404,
        code: "NOT_FOUND",
        message: `Project '${projectKey}' not found.`,
      });
    }

    if (req.workspaceRole !== "ADMIN") {
      const pm = await db.collection("projectMembers").findOne({
        projectId: project.id,
        userId,
        active: true,
      });
      if (!pm) {
        throw new WorkspaceApiError({
          status: 403,
          code: "FORBIDDEN",
          message: "Not authorized for project event stream.",
        });
      }
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (record: OutboxRecord) => {
      res.write(`id: ${record.eventId}\n`);
      res.write(`event: ${record.type}\n`);
      res.write(
        `data: ${JSON.stringify({
          eventId: record.eventId,
          workspaceId: record.workspaceId,
          projectId: record.projectId,
          type: record.type,
          entityId: record.entityId,
          version: record.version,
          timestamp: record.timestamp,
        })}\n\n`
      );
    };

    // Replay missed outbox events if Last-Event-ID is provided (ADR-0007)
    const lastEventId =
      (req.headers["last-event-id"] as string | undefined) ||
      (req.query.lastEventId as string | undefined);
    if (lastEventId) {
      const anchor = await db
        .collection<OutboxRecord>("outbox")
        .findOne({ eventId: lastEventId, workspaceId: ws.id, projectId: project.id });
      if (anchor) {
        const missed = await db
          .collection<OutboxRecord>("outbox")
          .find({
            workspaceId: ws.id,
            projectId: project.id,
            seq: { $gt: anchor.seq },
          })
          .sort({ seq: 1 })
          .limit(50)
          .toArray();
        for (const rec of missed) sendEvent(rec);
      } else {
        res.write(`event: RESYNC_REQUIRED\ndata: {"reason":"stale_cursor"}\n\n`);
      }
    }

    res.write(`: connected\n\n`);

    const projectChannel = `project:${ws.id}:${project.id}`;
    const revokeChannel = `revoke:${ws.id}:${userId}`;

    const onCommitted = (rec: OutboxRecord) => sendEvent(rec);
    const onRevoked = () => {
      res.write(`event: ACCESS_REVOKED\ndata: {}\n\n`);
      res.end();
    };

    sseBus.on(projectChannel, onCommitted);
    sseBus.on(revokeChannel, onRevoked);

    const heartbeat = setInterval(() => {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 25000);

    req.on("close", () => {
      clearInterval(heartbeat);
      sseBus.off(projectChannel, onCommitted);
      sseBus.off(revokeChannel, onRevoked);
    });
  })
);
