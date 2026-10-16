import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const parties = sqliteTable("parties", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description").notNull(),
  weeklyGoal: integer("weekly_goal").notNull(),
  deadline: text("deadline").notNull(),
  reward: text("reward").notNull(),
  consequence: text("consequence").notNull(),
  leetcodeHandle: text("leetcode_handle").notNull().default(""),
});

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partyId: integer("party_id").notNull().references(() => parties.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  handle: text("handle").notNull(),
  initials: text("initials").notNull(),
  color: text("color").notNull(),
  isOwner: integer("is_owner", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
}, (table) => [index("idx_members_party_id").on(table.partyId)]);

export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  problem: text("problem").notNull(),
  difficulty: text("difficulty").notNull(),
  result: text("result").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("idx_activities_member_created").on(table.memberId, table.createdAt)]);
