import { Router } from "express";
import { WorkspaceApiError } from "@shared/contracts";
import type {
  ActivityEvent,
  User,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceRole,
} from "@shared/contracts";
import { getDb, withTransaction } from "../../db/client";
import { generateToken, makeId, sha256 } from "../../lib/crypto";
import { sendInviteEmail } from "../../lib/mailer";
import { sseBus } from "../../lib/outbox";
import {
  asyncHandler,
  requireWorkspaceAccess,
} from "../../middleware";

export const workspaceRouter = Router();

workspaceRouter.get(
  "/workspaces/:workspaceKey/settings",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    if (req.workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can view workspace settings.",
      });
    }
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const [wsMembers, invites, auditLog] = await Promise.all([
      db
        .collection<WorkspaceMember>("workspaceMembers")
        .find({ workspaceId: ws.id })
        .toArray(),
      db
        .collection("invites")
        .find({ workspaceId: ws.id })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      db
        .collection<ActivityEvent>("activityEvents")
        .find({ workspaceId: ws.id })
        .sort({ createdAt: -1 })
        .limit(25)
        .toArray(),
    ]);

    const userIds = wsMembers.map((m) => m.userId);
    const users = await db
      .collection<User>("users")
      .find({ id: { $in: userIds } })
      .toArray();
    const userById = new Map(
      users.map((u) => [
        u.id,
        {
          id: u.id,
          email: u.email,
          name: u.name,
          initials: u.initials,
          avatarColor: u.avatarColor,
          active: u.active,
        },
      ])
    );

    res.status(200).json({
      data: {
        workspace: ws,
        members: wsMembers
          .filter((m) => userById.has(m.userId))
          .map((m) => ({
            workspaceId: m.workspaceId,
            userId: m.userId,
            role: m.role,
            active: m.active,
            joinedAt: m.joinedAt,
            user: userById.get(m.userId)!,
          })),
        invites: invites.map((inv) => ({
          id: inv.id,
          workspaceId: inv.workspaceId,
          email: inv.email,
          role: inv.role,
          invitedById: inv.invitedById,
          status: inv.status,
          expiresAt:
            inv.expiresAt instanceof Date
              ? inv.expiresAt.toISOString()
              : String(inv.expiresAt),
          createdAt: String(inv.createdAt),
        })),
        auditLog,
      },
    });
  })
);

workspaceRouter.patch(
  "/workspaces/:workspaceKey",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    if (req.workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can rename the workspace.",
      });
    }
    const name = String(req.body?.name || "").trim();
    if (!name || name.length > 80) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Workspace name must be 1–80 characters.",
        fieldErrors: { name: "Enter a valid workspace name." },
      });
    }
    const db = await getDb();
    const ws = req.workspaceDoc!;
    const updatedAt = new Date().toISOString();
    await db
      .collection("workspaces")
      .updateOne({ id: ws.id }, { $set: { name, updatedAt } });
    res.status(200).json({ data: { ...ws, name, updatedAt } });
  })
);

workspaceRouter.post(
  "/workspaces/:workspaceKey/invites",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    if (req.workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can invite members.",
      });
    }
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const role: WorkspaceRole = req.body?.role === "ADMIN" ? "ADMIN" : "MEMBER";
    if (!email || !email.includes("@")) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Valid email address is required.",
        fieldErrors: { email: "Enter a valid email address." },
      });
    }

    const db = await getDb();
    const ws = req.workspaceDoc!;
    const existing = await db.collection("invites").findOne({
      workspaceId: ws.id,
      email,
      status: "PENDING",
      expiresAt: { $gt: new Date() },
    });
    if (existing) {
      const dto: WorkspaceInvite = {
        id: existing.id,
        workspaceId: existing.workspaceId,
        email: existing.email,
        role: existing.role,
        invitedById: existing.invitedById,
        status: existing.status,
        expiresAt:
          existing.expiresAt instanceof Date
            ? existing.expiresAt.toISOString()
            : String(existing.expiresAt),
        createdAt: String(existing.createdAt),
      };
      res.status(200).json({ data: dto });
      return;
    }

    const rawToken = generateToken(24);
    const expiresDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const nowIso = new Date().toISOString();
    const inviteDoc = {
      id: makeId("inv"),
      workspaceId: ws.id,
      email,
      role,
      invitedById: req.authUser!.id,
      tokenHash: sha256(rawToken),
      status: "PENDING" as const,
      expiresAt: expiresDate,
      createdAt: nowIso,
    };

    await db.collection("invites").insertOne(inviteDoc);

    const origin = process.env.APP_ORIGIN || "http://127.0.0.1:3000";
    await sendInviteEmail({
      to: email,
      workspaceName: ws.name,
      inviterName: req.authUser!.name,
      inviteUrl: `${origin}/sign-in?inviteToken=${encodeURIComponent(rawToken)}`,
    });

    res.status(201).json({
      data: {
        id: inviteDoc.id,
        workspaceId: inviteDoc.workspaceId,
        email: inviteDoc.email,
        role: inviteDoc.role,
        invitedById: inviteDoc.invitedById,
        status: inviteDoc.status,
        expiresAt: expiresDate.toISOString(),
        createdAt: nowIso,
      },
    });
  })
);

workspaceRouter.patch(
  "/workspaces/:workspaceKey/members/:userId",
  requireWorkspaceAccess,
  asyncHandler(async (req, res) => {
    if (req.workspaceRole !== "ADMIN") {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Only Workspace Admins can manage workspace membership.",
      });
    }
    const ws = req.workspaceDoc!;
    const targetUserId = req.params.userId;
    const role = req.body?.role as WorkspaceRole | undefined;
    const active =
      typeof req.body?.active === "boolean" ? req.body.active : undefined;

    const updated = await withTransaction(async (session, db) => {
      const member = await db
        .collection<WorkspaceMember>("workspaceMembers")
        .findOne({ workspaceId: ws.id, userId: targetUserId }, { session });
      if (!member) {
        throw new WorkspaceApiError({
          status: 404,
          code: "NOT_FOUND",
          message: "Workspace member not found.",
        });
      }

      if (member.role === "ADMIN" && (role === "MEMBER" || active === false)) {
        const adminCount = await db
          .collection("workspaceMembers")
          .countDocuments(
            { workspaceId: ws.id, role: "ADMIN", active: true },
            { session }
          );
        if (adminCount <= 1) {
          throw new WorkspaceApiError({
            status: 422,
            code: "VALIDATION_ERROR",
            message: "Cannot remove or demote the last active Workspace Admin.",
          });
        }
      }

      const patch: Partial<WorkspaceMember> = {};
      if (role) patch.role = role;
      if (active !== undefined) patch.active = active;

      await db
        .collection("workspaceMembers")
        .updateOne(
          { workspaceId: ws.id, userId: targetUserId },
          { $set: patch },
          { session }
        );

      if (active === false) {
        await db
          .collection("sessions")
          .deleteMany({ userId: targetUserId }, { session });
      }

      return { ...member, ...patch };
    });

    if (active === false) {
      sseBus.emitRevoked(ws.id, targetUserId);
    }

    res.status(200).json({ data: updated });
  })
);
