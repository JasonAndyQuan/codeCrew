import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [uniqueIndex("idx_users_email_unique").on(table.email)]);

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  index("idx_sessions_user_id").on(table.userId),
  index("idx_sessions_expires_at").on(table.expiresAt),
]);

export const parties = sqliteTable("parties", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerUserId: text("owner_user_id").references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull(),
  weeklyGoal: integer("weekly_goal").notNull(),
  deadline: text("deadline").notNull(),
  reward: text("reward").notNull(),
  consequence: text("consequence").notNull(),
  leetcodeHandle: text("leetcode_handle").notNull().default(""),
}, (table) => [index("idx_parties_owner_user_id").on(table.ownerUserId)]);

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partyId: integer("party_id").notNull().references(() => parties.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  handle: text("handle").notNull(),
  initials: text("initials").notNull(),
  color: text("color").notNull(),
  isOwner: integer("is_owner", { mode: "boolean" }).notNull().default(false),
  membershipStatus: text("membership_status").notNull().default("pending"),
  createdAt: text("created_at").notNull(),
}, (table) => [
  index("idx_members_party_id").on(table.partyId),
  uniqueIndex("idx_members_user_id_unique").on(table.userId),
  uniqueIndex("idx_members_party_email_unique").on(table.partyId, table.email),
]);

export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  problem: text("problem").notNull(),
  difficulty: text("difficulty").notNull(),
  result: text("result").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("idx_activities_member_created").on(table.memberId, table.createdAt)]);
