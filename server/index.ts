import "dotenv/config";
import path from "path";
import express from "express";
import { createRequestHandler } from "@remix-run/express";
import { broadcastDevReady } from "@remix-run/node";
import { createApiApp } from "./app";
import { getDb } from "./db/client";
import { ensureIndexes } from "./db/indexes";

async function start() {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "127.0.0.1";
  const dataMode = (process.env.REGISTA_DATA_MODE || "http").toLowerCase();

  if (dataMode === "http") {
    const db = await getDb();
    await ensureIndexes(db);
    console.info("[Regista] Connected to MongoDB and verified indexes.");
  } else {
    console.info("[Regista] Starting in development fixture mode (REGISTA_DATA_MODE=fixture).");
  }

  const app = createApiApp();

  app.use(
    "/build",
    express.static(path.join(process.cwd(), "public", "build"), {
      immutable: true,
      maxAge: "1y",
    })
  );
  app.use(express.static(path.join(process.cwd(), "public"), {
    maxAge: process.env.NODE_ENV === "development" ? 0 : "1h",
  }));

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const remixBuild = require(path.join(process.cwd(), "build"));
  app.all(
    "*",
    createRequestHandler({
      build: remixBuild,
      mode: process.env.NODE_ENV || "development",
    })
  );

  app.listen(port, host, () => {
    console.info(`[Regista] Server listening on http://${host}:${port} (mode=${dataMode})`);
    if (process.env.NODE_ENV === "development" && process.env.REMIX_DEV_HTTP_ORIGIN) {
      void broadcastDevReady(remixBuild);
    }
  });
}

start().catch((err) => {
  console.error("[Regista] Failed to start server:", err);
  process.exit(1);
});
