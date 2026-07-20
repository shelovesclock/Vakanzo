import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  locale: varchar("locale", { length: 5 }).default("en").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const documents = pgTable("documents", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id", { length: 36 }),
  sessionId: varchar("session_id", { length: 36 }),
  kind: varchar("kind", { length: 10 }).notNull(),
  originalName: text("original_name"),
  originalText: text("original_text"),
  revisedText: text("revised_text"),
  acceptedText: text("accepted_text"),
  acceptedDocxBlob: text("accepted_docx_blob"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  ttlExpiresAt: timestamp("ttl_expires_at"),
});

export const insertUserSchema = createInsertSchema(users).pick({
  email: true,
}).extend({
  password: z.string().min(12, "Password must be at least 12 characters"),
  email: z.string().email("Invalid email address"),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Document = typeof documents.$inferSelect;
