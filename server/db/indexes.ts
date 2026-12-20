import type { Db } from "mongodb";

export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex({ id: 1 }, { unique: true }),

    db.collection("profilePhotos").createIndex({ id: 1 }, { unique: true }),
    db.collection("profilePhotos").createIndex({ userId: 1 }),

    db.collection("sessions").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("sessions").createIndex({ userId: 1 }),

    db.collection("invites").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("invites").createIndex({ workspaceId: 1, email: 1, status: 1 }),
    db.collection("invites").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),

    db.collection("workspaces").createIndex({ key: 1 }, { unique: true }),
    db.collection("workspaces").createIndex({ id: 1 }, { unique: true }),

    db
      .collection("workspaceMembers")
      .createIndex({ workspaceId: 1, userId: 1 }, { unique: true }),
    db.collection("workspaceMembers").createIndex({ userId: 1 }),

    db.collection("projects").createIndex({ workspaceId: 1, key: 1 }, { unique: true }),
    db.collection("projects").createIndex({ id: 1 }, { unique: true }),

    db.collection("conversations").createIndex({ workspaceId: 1, ownerId: 1, updatedAt: -1 }),
    db.collection("conversations").createIndex({ projectId: 1, ownerId: 1, updatedAt: -1 }),
    db.collection("conversationMessages").createIndex({ conversationId: 1, seq: 1 }, { unique: true }),
    db.collection("conversationMessages").createIndex(
      { conversationId: 1, clientMessageId: 1 },
      { unique: true, partialFilterExpression: { clientMessageId: { $type: "string" } } }
    ),
    db.collection("conversationSources").createIndex({ conversationId: 1 }),
    db.collection("planRevisions").createIndex({ conversationId: 1, revision: 1 }, { unique: true }),
    db.collection("planRevisions").createIndex({ projectId: 1 }),

    db
      .collection("projectMembers")
      .createIndex({ projectId: 1, userId: 1 }, { unique: true }),
    db.collection("projectMembers").createIndex({ workspaceId: 1, userId: 1 }),

    db
      .collection("capacityWindows")
      .createIndex({ workspaceId: 1, userId: 1, windowStart: 1, windowEnd: 1 }),

    db.collection("issues").createIndex({ id: 1 }, { unique: true }),
    db.collection("issues").createIndex({ projectId: 1, number: 1 }, { unique: true }),
    db.collection("issues").createIndex({ projectId: 1, status: 1, rank: 1 }),
    db.collection("issues").createIndex({ workspaceId: 1, assigneeId: 1, status: 1 }),
    db.collection("issues").createIndex({ projectId: 1, parentId: 1 }),
    db.collection("issues").createIndex({ projectId: 1, dueDate: 1 }),

    db
      .collection("issueDependencies")
      .createIndex(
        { projectId: 1, blockerId: 1, dependentId: 1 },
        { unique: true }
      ),
    db.collection("issueDependencies").createIndex({ projectId: 1, dependentId: 1 }),

    db.collection("comments").createIndex({ id: 1 }, { unique: true }),
    db.collection("comments").createIndex({ issueId: 1, createdAt: 1 }),

    db.collection("documents").createIndex({ id: 1 }, { unique: true }),
    db.collection("documents").createIndex({ projectId: 1, updatedAt: -1 }),
    db
      .collection("docRevisions")
      .createIndex({ documentId: 1, revision: 1 }, { unique: true }),
    db.collection("docRevisions").createIndex({ projectId: 1 }),

    db.collection("activityEvents").createIndex({ eventId: 1 }, { unique: true }),
    db.collection("activityEvents").createIndex({ projectId: 1, createdAt: -1 }),
    db.collection("activityEvents").createIndex({ issueId: 1, createdAt: -1 }),

    db.collection("outbox").createIndex({ eventId: 1 }, { unique: true }),
    db.collection("outbox").createIndex({ workspaceId: 1, projectId: 1, seq: 1 }),

    db
      .collection("notifications")
      .createIndex({ recipientId: 1, eventId: 1, type: 1 }, { unique: true }),
    db
      .collection("notifications")
      .createIndex({ recipientId: 1, readAt: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ workspaceId: 1, recipientId: 1, createdAt: -1 }),

    db
      .collection("idempotencyKeys")
      .createIndex({ workspaceId: 1, key: 1 }, { unique: true }),
    db
      .collection("idempotencyKeys")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}
