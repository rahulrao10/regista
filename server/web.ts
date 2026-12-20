import "dotenv/config";
import path from "node:path";
import express from "express";
import { createRequestHandler } from "@remix-run/express";
import type { ServerBuild } from "@remix-run/node";
import { createApiApp } from "./app";

/** The API, browser files and Remix pages as one app. Used by the local server and by Vercel. */
export function createWebApp(build: ServerBuild): express.Express {
  const app = express();
  // Vercel's proxy sets the real protocol and client address.
  if (process.env.VERCEL === "1") app.set("trust proxy", 1);
  createApiApp(app);

  const publicDir = path.join(process.cwd(), "public");
  // File names change with their content. s-maxage lets Vercel's CDN keep them too.
  app.use("/build", express.static(path.join(publicDir, "build"), {
    setHeaders: (res) => res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable"),
  }));
  app.use(express.static(publicDir, { maxAge: process.env.NODE_ENV === "development" ? 0 : "1h" }));

  app.all("*", createRequestHandler({ build, mode: process.env.NODE_ENV || "development" }));
  return app;
}
