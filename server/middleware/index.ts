import type { NextFunction, Request, Response } from "express";
import { WorkspaceApiError, isWorkspaceApiError } from "@shared/contracts";
import type {
  EffectiveRole,
  Project,
  ProjectRole,
  User,
  Workspace,
  WorkspaceRole,
} from "@shared/contracts";
import { resolveEffectiveRole } from "@shared/domain";
import { getDb } from "../db/client";
import { makeId, sha256 } from "../lib/crypto";

export const SESSION_COOKIE_NAME = "regista_session";

export interface AuthenticatedRequest extends Request {
  requestId: string;
  authUser?: User;
  sessionTokenHash?: string;
  workspaceDoc?: Workspace;
  workspaceRole?: WorkspaceRole;
  projectDoc?: Project;
  effectiveRole?: EffectiveRole;
}

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const id = (req.headers["x-request-id"] as string) || makeId("req");
  (req as AuthenticatedRequest).requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}

export function csrfOriginMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }
  const allowedOrigin = process.env.APP_ORIGIN?.trim() ||
    (process.env.VERCEL === "1" ? `${req.protocol}://${req.get("host")}` : undefined);
  const origin = req.headers.origin;
  if (allowedOrigin && origin && origin !== allowedOrigin) {
    return next(
      new WorkspaceApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Cross-origin mutation rejected.",
      })
    );
  }
  next();
}

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authReq = req as AuthenticatedRequest;
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!rawToken) return next();

  try {
    const db = await getDb();
    const tokenHash = sha256(rawToken);
    const session = await db.collection("sessions").findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (!session) return next();

    const userDoc = await db
      .collection("users")
      .findOne({ id: session.userId, active: true });
    if (!userDoc) return next();

    authReq.authUser = {
      id: userDoc.id,
      email: userDoc.email,
      name: userDoc.name,
      initials: userDoc.initials,
      avatarColor: userDoc.avatarColor,
      active: Boolean(userDoc.active),
    };
    authReq.sessionTokenHash = tokenHash;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    return next(
      new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Sign-in is required.",
      })
    );
  }
  next();
}

export async function requireWorkspaceAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    return next(
      new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Sign-in is required.",
      })
    );
  }
  try {
    const db = await getDb();
    const workspaceKey = req.params.workspaceKey;
    const ws = await db
      .collection<Workspace>("workspaces")
      .findOne({ key: workspaceKey });
    if (!ws) {
      return next(
        new WorkspaceApiError({
          status: 404,
          code: "NOT_FOUND",
          message: `Workspace '${workspaceKey}' not found.`,
        })
      );
    }
    const member = await db.collection("workspaceMembers").findOne({
      workspaceId: ws.id,
      userId: authReq.authUser.id,
      active: true,
    });
    if (!member) {
      return next(
        new WorkspaceApiError({
          status: 403,
          code: "FORBIDDEN",
          message: "You do not have access to this workspace.",
        })
      );
    }
    authReq.workspaceDoc = {
      id: ws.id,
      key: ws.key,
      name: ws.name,
      createdAt: ws.createdAt,
      updatedAt: ws.updatedAt,
    };
    authReq.workspaceRole = member.role as WorkspaceRole;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireProjectAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser || !authReq.workspaceDoc || !authReq.workspaceRole) {
    return next(
      new WorkspaceApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Workspace authentication context missing.",
      })
    );
  }
  try {
    const db = await getDb();
    const projectKey = (req.params.projectKey || "").toUpperCase();
    const project = await db.collection<Project>("projects").findOne({
      workspaceId: authReq.workspaceDoc.id,
      key: projectKey,
    });
    if (!project) {
      return next(
        new WorkspaceApiError({
          status: 404,
          code: "NOT_FOUND",
          message: `Project '${projectKey}' not found.`,
        })
      );
    }
    const pm = await db.collection("projectMembers").findOne({
      projectId: project.id,
      userId: authReq.authUser.id,
      active: true,
    });
    const effRole = resolveEffectiveRole(
      authReq.workspaceRole,
      (pm?.role as ProjectRole) ?? null
    );
    if (!effRole) {
      return next(
        new WorkspaceApiError({
          status: 403,
          code: "FORBIDDEN",
          message: "You do not have access to this project.",
        })
      );
    }
    authReq.projectDoc = project;
    authReq.effectiveRole = effRole;
    next();
  } catch (err) {
    next(err);
  }
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = (req as AuthenticatedRequest).requestId;
  if (isWorkspaceApiError(err)) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
        ...(err.details ? { details: err.details } : {}),
        requestId,
      },
    });
    return;
  }

  console.error(`[API Error ${requestId}]`, err);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
      requestId,
    },
  });
}

export function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}
