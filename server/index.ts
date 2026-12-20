import "dotenv/config";
import { broadcastDevReady } from "@remix-run/node";
import { getDb } from "./db/client";
import { ensureIndexes } from "./db/indexes";
import { createWebApp } from "./web";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const remixBuild = require("../build/index.js");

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

  createWebApp(remixBuild).listen(port, host, () => {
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
