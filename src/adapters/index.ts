import type { WorkspaceApi } from "@shared/contracts";
import { FixtureWorkspaceApi } from "./fixture/fixture-api";
import { HttpWorkspaceApi } from "./http/http-api";

export {
  FixtureWorkspaceApi,
  resetGlobalFixtureDb,
  getGlobalFixtureDb,
} from "./fixture/fixture-api";
export { HttpWorkspaceApi } from "./http/http-api";
export {
  createSeedFixtureDatabase,
  FIXTURE_NOW_ISO,
  FIXTURE_WINDOW,
} from "./fixture/seed";

export function getDataMode(): "fixture" | "http" {
  const raw = (process.env.REGISTA_DATA_MODE || "").toLowerCase().trim();
  if (raw === "fixture") return "fixture";
  if (raw === "http") return "http";
  // Default to http when MONGODB_URI is configured, otherwise fixture for zero-config G1 dev
  return process.env.VERCEL === "1" || process.env.MONGODB_URI?.trim() ? "http" : "fixture";
}

export function createWorkspaceApi(opts?: {
  currentUserId?: string | null;
  requestOrigin?: string;
  cookieHeader?: string | null;
}): WorkspaceApi {
  const mode = getDataMode();
  if (mode === "http") {
    const port = process.env.PORT || "3000";
    const baseUrl =
      opts?.requestOrigin ||
      process.env.APP_ORIGIN ||
      `http://127.0.0.1:${port}`;
    return new HttpWorkspaceApi({
      baseUrl,
      cookieHeader: opts?.cookieHeader ?? null,
    });
  }
  return new FixtureWorkspaceApi({
    currentUserId: opts?.currentUserId ?? null,
  });
}
