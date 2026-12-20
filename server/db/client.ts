import "dotenv/config";
import { MongoClient, type ClientSession, type Db } from "mongodb";

let clientPromise: Promise<MongoClient> | null = null;
let connectedClient: MongoClient | null = null;

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri || !uri.trim()) {
    throw new Error(
      "MONGODB_URI is not set. Configure MONGODB_URI in .env to run Gate G2 MongoDB mode."
    );
  }
  return uri.trim();
}

export function getDbName(): string {
  return (process.env.MONGODB_DB_NAME || "regista").trim();
}

export async function getMongoClient(): Promise<MongoClient> {
  if (connectedClient) return connectedClient;
  if (!clientPromise) {
    const client = new MongoClient(getMongoUri(), {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 10000,
    });
    clientPromise = client.connect().then((c) => {
      connectedClient = c;
      return c;
    }).catch((error) => {
      clientPromise = null;
      throw error;
    });
  }
  return clientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(getDbName());
}

export async function pingDb(): Promise<boolean> {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  if (connectedClient) {
    await connectedClient.close();
    connectedClient = null;
    clientPromise = null;
  }
}

/**
 * Executes a multi-document transaction on a MongoDB replica set (ADR-0007).
 */
export async function withTransaction<T>(
  fn: (session: ClientSession, db: Db) => Promise<T>
): Promise<T> {
  const client = await getMongoClient();
  const db = client.db(getDbName());
  const session = client.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session, db);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
