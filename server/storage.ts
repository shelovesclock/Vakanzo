import { db } from "./db";
import { users, documents, type User, type Document } from "@shared/schema";
import { eq, and, gt, isNull, lt, or } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(email: string, passwordHash: string, locale?: string): Promise<User>;

  createDocument(data: {
    userId?: string;
    sessionId?: string;
    kind: string;
    originalName?: string;
    originalText?: string;
    ttlExpiresAt?: Date;
  }): Promise<Document>;
  getDocument(id: string): Promise<Document | undefined>;
  updateDocument(id: string, data: Partial<Document>): Promise<Document | undefined>;
  getDocumentsByUser(userId: string): Promise<Document[]>;
  getDocumentsBySession(sessionId: string): Promise<Document[]>;
  deleteDocumentsByUser(userId: string): Promise<void>;
  deleteDocument(id: string): Promise<void>;
  migrateDocuments(sessionId: string, userId: string): Promise<void>;
  cleanupExpired(): Promise<void>;

  upsertUserDocument(userId: string, data: {
    kind: string;
    originalName?: string;
    originalText?: string;
  }): Promise<Document>;

}

class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(email: string, passwordHash: string, locale = "en"): Promise<User> {
    const [user] = await db.insert(users).values({
      email,
      passwordHash,
      locale,
    }).returning();
    return user;
  }

  async createDocument(data: {
    userId?: string;
    sessionId?: string;
    kind: string;
    originalName?: string;
    originalText?: string;
    ttlExpiresAt?: Date;
  }): Promise<Document> {
    const [doc] = await db.insert(documents).values({
      userId: data.userId || null,
      sessionId: data.sessionId || null,
      kind: data.kind,
      originalName: data.originalName || null,
      originalText: data.originalText || null,
      ttlExpiresAt: data.ttlExpiresAt || null,
    }).returning();
    return doc;
  }

  async getDocument(id: string): Promise<Document | undefined> {
    const [doc] = await db.select().from(documents).where(
      and(
        eq(documents.id, id),
        or(isNull(documents.ttlExpiresAt), gt(documents.ttlExpiresAt, new Date())),
      ),
    );
    return doc;
  }

  async updateDocument(id: string, data: Partial<Document>): Promise<Document | undefined> {
    const [doc] = await db.update(documents).set(data).where(eq(documents.id, id)).returning();
    return doc;
  }

  async getDocumentsByUser(userId: string): Promise<Document[]> {
    return db.select().from(documents).where(eq(documents.userId, userId));
  }

  async getDocumentsBySession(sessionId: string): Promise<Document[]> {
    return db.select().from(documents).where(
      and(
        eq(documents.sessionId, sessionId),
        or(isNull(documents.ttlExpiresAt), gt(documents.ttlExpiresAt, new Date())),
      ),
    );
  }

  async deleteDocumentsByUser(userId: string): Promise<void> {
    await db.delete(documents).where(eq(documents.userId, userId));
  }

  async deleteDocument(id: string): Promise<void> {
    await db.delete(documents).where(eq(documents.id, id));
  }

  async migrateDocuments(sessionId: string, userId: string): Promise<void> {
    await db.update(documents)
      .set({ userId, sessionId: null, ttlExpiresAt: null })
      .where(
        and(
          eq(documents.sessionId, sessionId),
          gt(documents.ttlExpiresAt, new Date()),
        ),
      );
  }

  async cleanupExpired(): Promise<void> {
    await db.delete(documents).where(
      and(
        lt(documents.ttlExpiresAt, new Date()),
      )
    );
  }

  async upsertUserDocument(userId: string, data: {
    kind: string;
    originalName?: string;
    originalText?: string;
  }): Promise<Document> {
    const existing = await db.select().from(documents)
      .where(and(eq(documents.userId, userId), eq(documents.kind, data.kind)));

    if (existing.length > 0) {
      const [updated] = await db.update(documents).set({
        originalName: data.originalName || null,
        originalText: data.originalText || null,
        revisedText: null,
        acceptedText: null,
        acceptedDocxBlob: null,
      }).where(eq(documents.id, existing[0].id)).returning();
      return updated;
    }

    const [doc] = await db.insert(documents).values({
      userId,
      sessionId: null,
      kind: data.kind,
      originalName: data.originalName || null,
      originalText: data.originalText || null,
      ttlExpiresAt: null,
    }).returning();
    return doc;
  }

}

export const storage = new DatabaseStorage();
