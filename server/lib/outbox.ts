import { EventEmitter } from "events";
import type { ClientSession, Db } from "mongodb";
import type { ActivityEvent, Notification } from "@shared/contracts";
import { makeId } from "./crypto";

export interface OutboxRecord {
  eventId: string;
  seq: number;
  workspaceId: string;
  projectId: string;
  type: string;
  entityId: string;
  version: number;
  timestamp: string;
}

class SseEventBus extends EventEmitter {
  emitCommitted(record: OutboxRecord) {
    this.emit(`project:${record.workspaceId}:${record.projectId}`, record);
  }
  emitRevoked(workspaceId: string, userId: string) {
    this.emit(`revoke:${workspaceId}:${userId}`);
  }
}

export const sseBus = new SseEventBus();
sseBus.setMaxListeners(200);

export async function appendActivityAndOutbox(
  db: Db,
  session: ClientSession,
  params: {
    activity: Omit<ActivityEvent, "id" | "eventId" | "createdAt">;
    outboxType: string;
    entityId: string;
    entityVersion: number;
    notify?: {
      recipientId: string;
      type: Notification["type"];
      title: string;
      body: string;
      targetUrl: string;
    };
  }
): Promise<{ activity: ActivityEvent; outbox: OutboxRecord }> {
  const now = new Date().toISOString();
  const seq = Date.now();
  const eventId = `evt_${seq}_${makeId("e").slice(2, 8)}`;

  const activityDoc: ActivityEvent = {
    ...params.activity,
    id: makeId("act"),
    eventId,
    createdAt: now,
  };

  const outboxDoc: OutboxRecord = {
    eventId,
    seq,
    workspaceId: params.activity.workspaceId,
    projectId: params.activity.projectId,
    type: params.outboxType,
    entityId: params.entityId,
    version: params.entityVersion,
    timestamp: now,
  };

  await db.collection("activityEvents").insertOne(activityDoc, { session });
  await db.collection("outbox").insertOne(outboxDoc, { session });

  if (
    params.notify &&
    params.notify.recipientId !== params.activity.actorId
  ) {
    const notif: Notification = {
      id: makeId("ntf"),
      workspaceId: params.activity.workspaceId,
      recipientId: params.notify.recipientId,
      eventId,
      type: params.notify.type,
      title: params.notify.title,
      body: params.notify.body,
      targetUrl: params.notify.targetUrl,
      readAt: null,
      createdAt: now,
    };
    await db.collection("notifications").updateOne(
      {
        recipientId: notif.recipientId,
        eventId: notif.eventId,
        type: notif.type,
      },
      { $setOnInsert: notif },
      { upsert: true, session }
    );
  }

  return { activity: activityDoc, outbox: outboxDoc };
}
