import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pingDb } from "./db/client";
import {
  authMiddleware,
  csrfOriginMiddleware,
  errorHandler,
  requestIdMiddleware,
} from "./middleware";
import { authRouter } from "./modules/auth/routes";
import { workspaceRouter } from "./modules/workspaces/routes";
import { projectRouter } from "./modules/projects/routes";
import { issuesRouter } from "./modules/issues/routes";
import { docsRouter } from "./modules/docs/routes";
import { analyticsRouter } from "./modules/analytics/routes";
import { eventsRouter } from "./modules/events/routes";
import { peopleRouter } from "./modules/people/routes";
import { plansRouter } from "./modules/plans/routes";
import { conversationRouter } from "./modules/conversations/routes";

export function createApiApp(app = express()): express.Express {
  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: false, // Remix inline scripts + fonts handled cleanly in dev/prod
    })
  );
  app.use(requestIdMiddleware);
  app.use(cookieParser());

  // Health & readiness probes (BE-201)
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.get("/readyz", async (_req, res) => {
    const dbOk = await pingDb();
    res.status(dbOk ? 200 : 503).json({ status: dbOk ? "ready" : "degraded", db: dbOk });
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const apiRouter = express.Router();
  apiRouter.use(apiLimiter);
  apiRouter.use(express.json({ limit: "1mb" }));
  apiRouter.use(csrfOriginMiddleware);
  apiRouter.use(authMiddleware);

  apiRouter.use(authRouter);
  apiRouter.use(workspaceRouter);
  apiRouter.use(projectRouter);
  apiRouter.use(issuesRouter);
  apiRouter.use(docsRouter);
  apiRouter.use(analyticsRouter);
  apiRouter.use(peopleRouter);
  apiRouter.use(eventsRouter);
  apiRouter.use(plansRouter);
  apiRouter.use(conversationRouter);

  app.use("/api/v1", apiRouter);
  app.use("/api/v1", errorHandler);

  return app;
}
