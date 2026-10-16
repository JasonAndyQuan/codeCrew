import { env } from "cloudflare:workers";

const colors = ["#e87861", "#6e8f72", "#7670ad", "#d39a43", "#477f8b", "#9c6d84"];

async function ensureDatabase() {
  const db = env.DB;
  if (!db) throw new Error("Database binding is unavailable");

  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      weekly_goal INTEGER NOT NULL,
      deadline TEXT NOT NULL,
      reward TEXT NOT NULL,
      consequence TEXT NOT NULL,
      leetcode_handle TEXT NOT NULL DEFAULT ''
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      party_id INTEGER NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      handle TEXT NOT NULL,
      initials TEXT NOT NULL,
      color TEXT NOT NULL,
      is_owner INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      problem TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      result TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_members_party_id ON members(party_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_activities_member_created ON activities(member_id, created_at)"),
  ]);

  const partyCount = await db.prepare("SELECT COUNT(*) AS count FROM parties").first<{ count: number }>();
  if (!partyCount?.count) {
    await db.prepare("INSERT INTO parties (name, description, weekly_goal, deadline, reward, consequence, leetcode_handle) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind("Fall Grind '26", "Ten problems a week. No excuses. We’re getting interview-ready together.", 10, "2026-12-01", "Victory ramen night — on the top scorer", "Everyone posts their screen-time report", "")
      .run();
    const party = await db.prepare("SELECT id FROM parties ORDER BY id LIMIT 1").first<{ id: number }>();
    if (!party) throw new Error("Could not create the starter party");
    const now = new Date();
    const memberRows = [
      [party.id, "Alex Morgan", "alex@example.com", "alexcodes", "AM", colors[0], 1, now.toISOString()],
      [party.id, "Maya Chen", "maya@example.com", "mayacodes", "MC", colors[1], 0, now.toISOString()],
      [party.id, "Theo Brooks", "theo@example.com", "tbrooks", "TB", colors[2], 0, now.toISOString()],
      [party.id, "Priya Shah", "priya@example.com", "priyashah", "PS", colors[3], 0, now.toISOString()],
    ];
    await db.batch(memberRows.map((row) => db.prepare("INSERT INTO members (party_id, name, email, handle, initials, color, is_owner, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(...row)));
    const memberResults = await db.prepare("SELECT id, name FROM members WHERE party_id = ? ORDER BY id").bind(party.id).all<{ id: number; name: string }>();
    const activitySeeds = [
      [memberResults.results[1]?.id, "Longest Palindromic Substring", "Medium", "solved", new Date(now.getTime() - 42 * 60000).toISOString()],
      [memberResults.results[2]?.id, "Merge Two Sorted Lists", "Easy", "solved", new Date(now.getTime() - 3.2 * 3600000).toISOString()],
      [memberResults.results[0]?.id, "Container With Most Water", "Medium", "solved", new Date(now.getTime() - 23 * 3600000).toISOString()],
      [memberResults.results[3]?.id, "Median of Two Sorted Arrays", "Hard", "attempted", new Date(now.getTime() - 27 * 3600000).toISOString()],
      [memberResults.results[0]?.id, "Valid Parentheses", "Easy", "solved", new Date(now.getTime() - 48 * 3600000).toISOString()],
      [memberResults.results[0]?.id, "Group Anagrams", "Medium", "solved", new Date(now.getTime() - 55 * 3600000).toISOString()],
      [memberResults.results[0]?.id, "Binary Tree Level Order", "Medium", "solved", new Date(now.getTime() - 64 * 3600000).toISOString()],
      [memberResults.results[0]?.id, "Best Time to Buy and Sell Stock", "Easy", "solved", new Date(now.getTime() - 70 * 3600000).toISOString()],
      [memberResults.results[1]?.id, "Product of Array Except Self", "Medium", "solved", new Date(now.getTime() - 74 * 3600000).toISOString()],
      [memberResults.results[2]?.id, "Maximum Subarray", "Medium", "solved", new Date(now.getTime() - 78 * 3600000).toISOString()],
      [memberResults.results[3]?.id, "Invert Binary Tree", "Easy", "solved", new Date(now.getTime() - 80 * 3600000).toISOString()],
      [memberResults.results[3]?.id, "Climbing Stairs", "Easy", "solved", new Date(now.getTime() - 88 * 3600000).toISOString()],
    ].filter((row) => row[0]);
    await db.batch(activitySeeds.map((row) => db.prepare("INSERT INTO activities (member_id, problem, difficulty, result, created_at) VALUES (?, ?, ?, ?, ?)").bind(...row)));
  }
  return db;
}

export async function getDashboard() {
  const db = await ensureDatabase();
  const party = await db.prepare("SELECT id, name, description, weekly_goal AS weeklyGoal, deadline, reward, consequence, leetcode_handle AS leetcodeHandle FROM parties ORDER BY id LIMIT 1").first<Record<string, string | number>>();
  if (!party) throw new Error("Party not found");
  const memberRows = await db.prepare(`SELECT m.id, m.name, m.handle, m.initials, m.color, m.is_owner AS isOwner,
    SUM(CASE WHEN a.result = 'solved' AND datetime(a.created_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS completed
    FROM members m LEFT JOIN activities a ON a.member_id = m.id WHERE m.party_id = ? GROUP BY m.id ORDER BY m.is_owner DESC, m.id`)
    .bind(party.id).all<Record<string, string | number>>();
  const activityRows = await db.prepare(`SELECT a.id, m.name AS memberName, m.initials, m.color, a.problem, a.difficulty, a.result, a.created_at AS createdAt
    FROM activities a JOIN members m ON m.id = a.member_id WHERE m.party_id = ? ORDER BY datetime(a.created_at) DESC LIMIT 8`)
    .bind(party.id).all<Record<string, string | number>>();
  const members = memberRows.results.map((member) => ({
    ...member,
    isOwner: Boolean(member.isOwner),
    completed: Number(member.completed),
    status: Number(member.completed) >= Number(party.weeklyGoal) ? "Goal complete" : `${Number(party.weeklyGoal) - Number(member.completed)} to go this week`,
  }));
  const activities = activityRows.results.map((activity) => ({
    ...activity,
    action: activity.result === "solved" ? "solved a problem" : "attempted a tough one",
  }));
  return {
    party,
    currentUser: members.find((member) => member.isOwner) ?? members[0],
    members,
    activities,
    totalCompleted: members.reduce((sum, member) => sum + Number(member.completed), 0),
    streak: 6,
    daysLeft: Math.max(0, Math.ceil((new Date(`${String(party.deadline)}T23:59:59`).getTime() - Date.now()) / 86400000)),
  };
}

export async function performAction(payload: Record<string, unknown>) {
  const db = await ensureDatabase();
  const party = await db.prepare("SELECT id FROM parties ORDER BY id LIMIT 1").first<{ id: number }>();
  if (!party) throw new Error("Party not found");

  if (payload.action === "checkin") {
    const problem = String(payload.problem ?? "").trim().slice(0, 100);
    const difficulty = String(payload.difficulty ?? "Medium");
    const result = String(payload.result ?? "solved");
    if (!problem) throw new Error("Problem name is required");
    const owner = await db.prepare("SELECT id FROM members WHERE party_id = ? AND is_owner = 1 LIMIT 1").bind(party.id).first<{ id: number }>();
    if (!owner) throw new Error("Party owner not found");
    await db.prepare("INSERT INTO activities (member_id, problem, difficulty, result, created_at) VALUES (?, ?, ?, ?, ?)").bind(owner.id, problem, difficulty, result, new Date().toISOString()).run();
  } else if (payload.action === "invite") {
    const name = String(payload.name ?? "").trim().slice(0, 60);
    const handle = String(payload.handle ?? "").trim().replace(/^@/, "").slice(0, 40);
    const email = String(payload.email ?? "").trim().slice(0, 120);
    if (!name || !handle || !email.includes("@")) throw new Error("Name, handle, and a valid email are required");
    const initials = name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
    const count = await db.prepare("SELECT COUNT(*) AS count FROM members WHERE party_id = ?").bind(party.id).first<{ count: number }>();
    await db.prepare("INSERT INTO members (party_id, name, email, handle, initials, color, is_owner, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)").bind(party.id, name, email, handle, initials, colors[(count?.count ?? 0) % colors.length], new Date().toISOString()).run();
  } else if (payload.action === "edit") {
    const weeklyGoal = Math.max(1, Math.min(50, Number(payload.weeklyGoal) || 10));
    await db.prepare("UPDATE parties SET name = ?, description = ?, weekly_goal = ?, deadline = ?, reward = ?, consequence = ? WHERE id = ?")
      .bind(String(payload.name).trim().slice(0, 80), String(payload.description).trim().slice(0, 220), weeklyGoal, String(payload.deadline), String(payload.reward).trim().slice(0, 120), String(payload.consequence).trim().slice(0, 120), party.id).run();
  } else if (payload.action === "connect") {
    const handle = String(payload.handle ?? "").trim().replace(/^@/, "").slice(0, 40);
    if (!handle) throw new Error("LeetCode handle is required");
    await db.prepare("UPDATE parties SET leetcode_handle = ? WHERE id = ?").bind(handle, party.id).run();
  } else if (payload.action === "kick") {
    const memberId = Number(payload.memberId);
    const member = await db.prepare("SELECT is_owner AS isOwner FROM members WHERE id = ? AND party_id = ?").bind(memberId, party.id).first<{ isOwner: number }>();
    if (!member || member.isOwner) throw new Error("The party owner cannot be removed");
    await db.batch([
      db.prepare("DELETE FROM activities WHERE member_id = ?").bind(memberId),
      db.prepare("DELETE FROM members WHERE id = ? AND party_id = ?").bind(memberId, party.id),
    ]);
  } else {
    throw new Error("Unknown action");
  }
}
