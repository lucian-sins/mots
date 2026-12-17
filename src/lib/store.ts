/**
 * Persistence for auth data, behind a small interface so the logic is unit
 * testable without AWS or a network (the tests use MemoryAuthStore).
 */

import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from "@aws-sdk/lib-dynamodb";
import { doc, table } from "./db";
import {
  allowKey,
  sessionKey,
  userKey,
  type AllowRecord,
  type DbKey,
  type SessionRecord,
  type UserRecord,
} from "./schema";

export interface AuthStore {
  isAllowed(email: string): Promise<boolean>;
  getUser(email: string): Promise<UserRecord | null>;
  /** Atomic create: returns "exists" when another request won the race. */
  createUser(record: UserRecord): Promise<"created" | "exists">;
  deleteUser(email: string): Promise<void>;

  createSession(record: SessionRecord): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;

  getLoginAttempts(key: DbKey): Promise<number>;
  incrementLoginAttempts(key: DbKey, ttlSeconds: number): Promise<number>;
  clearLoginAttempts(key: DbKey): Promise<void>;
}

// ---------------------------------------------------------------------------
// DynamoDB implementation
// ---------------------------------------------------------------------------

export class DynamoAuthStore implements AuthStore {
  constructor(
    private readonly client: DynamoDBDocumentClient = doc,
    private readonly tableName: string = table,
  ) {}

  async isAllowed(email: string): Promise<boolean> {
    const res = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: allowKey(email) }),
    );
    return !!res.Item;
  }

  async getUser(email: string): Promise<UserRecord | null> {
    const res = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: userKey(email) }),
    );
    return (res.Item as unknown as UserRecord | undefined) ?? null;
  }

  async createUser(record: UserRecord): Promise<"created" | "exists"> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: record,
          ConditionExpression: "attribute_not_exists(PK)",
        }),
      );
      return "created";
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return "exists";
      throw error;
    }
  }

  async deleteUser(email: string): Promise<void> {
    await this.client.send(
      new DeleteCommand({ TableName: this.tableName, Key: userKey(email) }),
    );
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: record }),
    );
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    const res = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: sessionKey(tokenHash) }),
    );
    return (res.Item as unknown as SessionRecord | undefined) ?? null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.client.send(
      new DeleteCommand({ TableName: this.tableName, Key: sessionKey(tokenHash) }),
    );
  }

  async getLoginAttempts(key: DbKey): Promise<number> {
    const res = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: key }),
    );
    return Number((res.Item as { count?: number } | undefined)?.count ?? 0);
  }

  async incrementLoginAttempts(key: DbKey, ttlSeconds: number): Promise<number> {
    const res = await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: key,
        UpdateExpression: "ADD #c :one SET #t = :ttl",
        ExpressionAttributeNames: { "#c": "count", "#t": "ttl" },
        ExpressionAttributeValues: { ":one": 1, ":ttl": ttlSeconds },
        ReturnValues: "UPDATED_NEW",
      }),
    );
    return Number((res.Attributes as { count?: number } | undefined)?.count ?? 0);
  }

  async clearLoginAttempts(key: DbKey): Promise<void> {
    await this.client.send(
      new DeleteCommand({ TableName: this.tableName, Key: key }),
    );
  }
}

// ---------------------------------------------------------------------------
// In-memory implementation (unit tests)
// ---------------------------------------------------------------------------

export class MemoryAuthStore implements AuthStore {
  private readonly users = new Map<string, UserRecord>();
  private readonly allow = new Set<string>();
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly attempts = new Map<string, number>();

  /** Test helper: grant access to an email. */
  addAllowed(email: string): void {
    this.allow.add(email);
  }

  async isAllowed(email: string): Promise<boolean> {
    return this.allow.has(email);
  }

  async getUser(email: string): Promise<UserRecord | null> {
    return this.users.get(email) ?? null;
  }

  async createUser(record: UserRecord): Promise<"created" | "exists"> {
    if (this.users.has(record.email)) return "exists";
    this.users.set(record.email, record);
    return "created";
  }

  async deleteUser(email: string): Promise<void> {
    this.users.delete(email);
  }

  async createSession(record: SessionRecord): Promise<void> {
    this.sessions.set(record.PK, record);
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    return this.sessions.get(sessionKey(tokenHash).PK) ?? null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(sessionKey(tokenHash).PK);
  }

  async getLoginAttempts(key: DbKey): Promise<number> {
    return this.attempts.get(key.PK + key.SK) ?? 0;
  }

  async incrementLoginAttempts(key: DbKey): Promise<number> {
    const next = (this.attempts.get(key.PK + key.SK) ?? 0) + 1;
    this.attempts.set(key.PK + key.SK, next);
    return next;
  }

  async clearLoginAttempts(key: DbKey): Promise<void> {
    this.attempts.delete(key.PK + key.SK);
  }
}

// ---------------------------------------------------------------------------
// Singleton used by the app pages
// ---------------------------------------------------------------------------

let singleton: AuthStore | null = null;

export function getStore(): AuthStore {
  singleton ??= new DynamoAuthStore();
  return singleton;
}

export type { AllowRecord };
