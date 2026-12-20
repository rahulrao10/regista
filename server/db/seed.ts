import "dotenv/config";
import { createSeedFixtureDatabase } from "../../src/adapters/fixture/seed";
import { closeDb, getDb, getDbName } from "./client";
import { ensureIndexes } from "./indexes";
import { hashPassword } from "../lib/crypto";

export const DEV_SEED_PASSWORD = "Password123!";

export async function seedMongoDatabase(opts?: { reset?: boolean }): Promise<void> {
  // A reset empties every collection, so it must never reach a database people use.
  if (opts?.reset && !getDbName().endsWith("_test")) {
    throw new Error(`Refusing to reset '${getDbName()}'. Only databases whose name ends in _test can be reset.`);
  }
  const db = await getDb();
  await ensureIndexes(db);

  const seed = createSeedFixtureDatabase();

  if (opts?.reset) {
    const collections = [
      "users",
      "profilePhotos",
      "sessions",
      "invites",
      "workspaces",
      "workspaceMembers",
      "projects",
      "conversations",
      "conversationMessages",
      "conversationSources",
      "planRevisions",
      "projectMembers",
      "capacityWindows",
      "issues",
      "issueDependencies",
      "comments",
      "documents",
      "docRevisions",
      "activityEvents",
      "outbox",
      "notifications",
      "idempotencyKeys",
    ];
    for (const name of collections) {
      await db.collection(name).deleteMany({});
    }
  }

  const existingWs = await db
    .collection("workspaces")
    .findOne({ key: seed.workspace.key });
  if (existingWs && !opts?.reset) {
    console.info(
      `[Regista Seed] Workspace '${seed.workspace.key}' already exists. Pass --reset to reseed.`
    );
    return;
  }

  const passwordHash = hashPassword(DEV_SEED_PASSWORD);

  await db.collection("workspaces").insertOne(seed.workspace);
  await db.collection("users").insertMany(
    seed.users.map((u) => ({
      ...u,
      ...seed.profiles[u.id],
      email: u.email.toLowerCase(),
      passwordHash,
      createdAt: seed.workspace.createdAt,
    }))
  );
  await db.collection("workspaceMembers").insertMany(seed.workspaceMembers);
  await db.collection("projects").insertMany(seed.projects);
  await db.collection("projectMembers").insertMany(seed.projectMembers);
  await db.collection("capacityWindows").insertMany(seed.capacityWindows);
  await db.collection("issues").insertMany(seed.issues);

  const depEdges = seed.issues.flatMap((issue) =>
    issue.dependsOn.map((blockerId) => ({
      workspaceId: issue.workspaceId,
      projectId: issue.projectId,
      blockerId,
      dependentId: issue.id,
    }))
  );
  if (depEdges.length > 0) {
    await db.collection("issueDependencies").insertMany(depEdges);
  }

  if (seed.comments.length > 0) {
    await db.collection("comments").insertMany(seed.comments);
  }
  if (seed.activity.length > 0) {
    await db.collection("activityEvents").insertMany(seed.activity);
  }
  if (seed.notifications.length > 0) {
    await db.collection("notifications").insertMany(seed.notifications);
  }

  for (const doc of seed.documents) {
    await db.collection("documents").insertOne({
      id: doc.id,
      workspaceId: doc.workspaceId,
      projectId: doc.projectId,
      title: doc.title,
      currentRevisionId: doc.currentRevisionId,
      version: doc.version,
      updatedAt: doc.updatedAt,
    });
    if (doc.revisions.length > 0) {
      await db.collection("docRevisions").insertMany(doc.revisions);
    }
  }

  console.info(
    `[Regista Seed] Seeded workspace '${seed.workspace.name}' (${seed.projects.length} projects, ${seed.issues.length} issues, ${seed.users.length} users).`
  );
  console.info(
    `[Regista Seed] Dev sign-in credentials: maya@studio.example / ${DEV_SEED_PASSWORD}`
  );
}

if (require.main === module) {
  const reset = process.argv.includes("--reset");
  seedMongoDatabase({ reset })
    .then(() => closeDb())
    .catch((err) => {
      console.error("[Regista Seed] Failed:", err);
      process.exit(1);
    });
}
