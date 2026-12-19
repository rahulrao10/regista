import { Router } from "express";
import { z } from "zod";
import { WorkspaceApiError } from "@shared/contracts";
import type {
  EffectiveRole,
  Project,
  ProjectRole,
  SessionContext,
  User,
  Workspace,
  WorkspaceRole,
} from "@shared/contracts";
import { resolveEffectiveRole } from "@shared/domain";
import { getDb, withTransaction } from "../../db/client";
import {
  generateToken,
  hashPassword,
  makeId,
  sha256,
  verifyPassword,
} from "../../lib/crypto";
import {
  SESSION_COOKIE_NAME,
  asyncHandler,
  type AuthenticatedRequest,
} from "../../middleware";

export const authRouter = Router();

const SignInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const AcceptInviteSchema = z.object({
  token: z.string().min(10),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function buildSessionContext(user: User): Promise<SessionContext | null> {
  const db = await getDb();
  const wsMember = await db.collection("workspaceMembers").findOne({
    userId: user.id,
    active: true,
  });
  if (!wsMember) return null;

  const workspace = await db
    .collection<Workspace>("workspaces")
    .findOne({ id: wsMember.workspaceId });
  if (!workspace) return null;

  const projects = await db
    .collection<Project>("projects")
    .find({ workspaceId: workspace.id })
    .toArray();
  const memberships = await db
    .collection("projectMembers")
    .find({ workspaceId: workspace.id, userId: user.id, active: true })
    .toArray();

  const wsRole = wsMember.role as WorkspaceRole;
  const projectRoles: Record<string, ProjectRole> = {};
  const effectiveRoleForProject: Record<string, EffectiveRole> = {};

  for (const proj of projects) {
    const pm = memberships.find((m) => m.projectId === proj.id);
    if (pm) projectRoles[proj.key] = pm.role as ProjectRole;
    const eff = resolveEffectiveRole(wsRole, (pm?.role as ProjectRole) ?? null);
    if (eff) effectiveRoleForProject[proj.key] = eff;
  }

  return {
    user,
    workspace: {
      id: workspace.id,
      key: workspace.key,
      name: workspace.name,
      createdAt: workspace.createdAt,
      updatedAt: workspace.updatedAt,
    },
    workspaceRole: wsRole,
    projectRoles,
    effectiveRoleForProject,
    mode: "http",
  };
}

authRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    if (!req.authUser) {
      res.status(200).json({ data: null });
      return;
    }
    const ctx = await buildSessionContext(req.authUser);
    res.status(200).json({ data: ctx });
  })
);

authRouter.post(
  "/auth/sign-in",
  asyncHandler(async (req, res) => {
    const parsed = SignInSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Valid email and password are required.",
      });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ email, active: true });
    if (
      !userDoc ||
      typeof userDoc.passwordHash !== "string" ||
      !verifyPassword(parsed.data.password, userDoc.passwordHash)
    ) {
      throw new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Invalid email or password.",
      });
    }

    const user: User = {
      id: userDoc.id,
      email: userDoc.email,
      name: userDoc.name,
      initials: userDoc.initials,
      avatarColor: userDoc.avatarColor,
      active: true,
    };

    const sessionCtx = await buildSessionContext(user);
    if (!sessionCtx) {
      throw new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Your workspace membership is inactive or revoked.",
      });
    }

    const rawToken = generateToken(32);
    const tokenHash = sha256(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await db.collection("sessions").insertOne({
      tokenHash,
      userId: user.id,
      createdAt: new Date(),
      expiresAt,
    });

    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_MS,
    });

    res.status(200).json({ data: sessionCtx });
  })
);

authRouter.post(
  "/auth/sign-out",
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (req.sessionTokenHash) {
      const db = await getDb();
      await db
        .collection("sessions")
        .deleteOne({ tokenHash: req.sessionTokenHash });
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    res.status(200).json({ data: { ok: true } });
  })
);

authRouter.post(
  "/auth/accept-invite",
  asyncHandler(async (req, res) => {
    const parsed = AcceptInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new WorkspaceApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Invalid invite acceptance input.",
      });
    }

    const tokenHash = sha256(parsed.data.token);
    const nowIso = new Date().toISOString();

    const createdUser = await withTransaction(async (session, db) => {
      const invite = await db.collection("invites").findOne(
        {
          tokenHash,
          status: "PENDING",
          expiresAt: { $gt: new Date() },
        },
        { session }
      );
      if (!invite) {
        throw new WorkspaceApiError({
          status: 404,
          code: "NOT_FOUND",
          message: "Invite link is invalid, expired, or already used.",
        });
      }

      const initials = parsed.data.name
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);

      const existingUser = await db
        .collection("users")
        .findOne({ email: invite.email }, { session });

      let resolvedUser: User;
      if (!existingUser) {
        const newUser = {
          id: makeId("u"),
          email: String(invite.email),
          name: parsed.data.name,
          initials: initials || "U",
          avatarColor: "#006B5D",
          active: true,
          passwordHash: hashPassword(parsed.data.password),
          createdAt: nowIso,
        };
        await db.collection("users").insertOne(newUser, { session });
        resolvedUser = {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
          initials: newUser.initials,
          avatarColor: newUser.avatarColor,
          active: true,
        };
      } else {
        await db.collection("users").updateOne(
          { id: existingUser.id },
          {
            $set: {
              name: parsed.data.name,
              active: true,
              passwordHash: hashPassword(parsed.data.password),
            },
          },
          { session }
        );
        resolvedUser = {
          id: String(existingUser.id),
          email: String(existingUser.email),
          name: parsed.data.name,
          initials: String(existingUser.initials || initials || "U"),
          avatarColor: String(existingUser.avatarColor || "#006B5D"),
          active: true,
        };
      }

      await db.collection("workspaceMembers").updateOne(
        { workspaceId: invite.workspaceId, userId: resolvedUser.id },
        {
          $set: {
            role: invite.role,
            active: true,
          },
          $setOnInsert: {
            workspaceId: invite.workspaceId,
            userId: resolvedUser.id,
            joinedAt: nowIso,
          },
        },
        { upsert: true, session }
      );

      await db
        .collection("invites")
        .updateOne(
          { _id: invite._id },
          { $set: { status: "ACCEPTED", acceptedAt: nowIso } },
          { session }
        );

      return resolvedUser;
    });

    const db = await getDb();
    const rawToken = generateToken(32);
    await db.collection("sessions").insertOne({
      tokenHash: sha256(rawToken),
      userId: createdUser.id,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });

    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_MS,
    });

    const sessionCtx = await buildSessionContext(createdUser);
    res.status(201).json({ data: sessionCtx });
  })
);
