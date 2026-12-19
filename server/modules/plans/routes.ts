import { Router } from "express";
import { WorkspaceApiError } from "@shared/contracts";
import {
  asyncHandler,
  requireProjectAccess,
  requireWorkspaceAccess,
} from "../../middleware";

export const plansRouter = Router();

// Per 06_IMPLEMENTATION_PLAN.md (BE-207) & 07_MERN_PORT_PLAN.md:
// In G2 production HTTP mode, Planner execution is disabled with an honest status until Gate G3.
plansRouter.get(
  "/workspaces/:workspaceKey/projects/:projectKey/plan-runs",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: [] });
  })
);

plansRouter.post(
  "/workspaces/:workspaceKey/projects/:projectKey/plan-runs",
  requireWorkspaceAccess,
  requireProjectAccess,
  asyncHandler(async () => {
    throw new WorkspaceApiError({
      status: 422,
      code: "PLAN_INVALID",
      message:
        "Live AI Planner execution launches in Gate G3. Manual issue tracking, requirements, and capacity management are active in Gate G2.",
    });
  })
);
