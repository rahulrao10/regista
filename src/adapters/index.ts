import type { WorkspaceApi } from "@shared/contracts";
import { FixtureWorkspaceApi } from "./fixture/fixture-api";

export { FixtureWorkspaceApi, resetGlobalFixtureDb, getGlobalFixtureDb } from "./fixture/fixture-api";
export { createSeedFixtureDatabase, FIXTURE_NOW_ISO, FIXTURE_WINDOW } from "./fixture/seed";

export function createWorkspaceApi(opts?: {
  currentUserId?: string | null;
}): WorkspaceApi {
  // G1 uses the deterministic canonical fixture adapter.
  // G2 adds REGISTA_DATA_MODE=http with HttpWorkspaceApi behind this exact factory.
  return new FixtureWorkspaceApi({
    currentUserId: opts?.currentUserId ?? null,
  });
}
