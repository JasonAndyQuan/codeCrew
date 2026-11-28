import { env } from "cloudflare:workers";
import type { AuthUser } from "./auth";
import { getPublicLeetCodeActivity } from "./leetcode";

const colors = ["#e87861", "#6e8f72", "#7670ad", "#d39a43", "#477f8b", "#9c6d84"];

function getD1() {
  if (!env.DB) throw new Error("Database binding is unavailable");
  return env.DB;
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function cleanText(value: unknown, maximum: number): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, maximum);
}

async function getActiveMembership(userId: string) {
  return getD1().prepare(`SELECT m.id AS memberId, m.party_id AS partyId, m.name, m.email, m.handle,
      m.initials, m.color, m.is_owner AS isOwner, p.owner_user_id AS ownerUserId
    FROM members m JOIN parties p ON p.id = m.party_id
    WHERE m.user_id = ? AND m.membership_status = 'active' LIMIT 1`)
    .bind(userId)
    .first<Record<string, string | number | null>>();
}

function calculateStreak(activityDates: string[]): number {
  if (!activityDates.length) return 0;
  const dates = new Set(activityDates);
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  const today = cursor.toISOString().slice(0, 10);
  if (!dates.has(today)) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export async function getDashboard(user: AuthUser) {
  const db = getD1();
  const membership = await getActiveMembership(user.id);
  if (!membership) {
    const inviteRows = await db.prepare(`SELECT m.id AS memberId, p.name AS partyName, p.description,
        u.name AS ownerName, m.created_at AS createdAt
      FROM members m JOIN parties p ON p.id = m.party_id
      JOIN users u ON u.id = p.owner_user_id
      WHERE lower(m.email) = ? AND m.user_id IS NULL AND m.membership_status = 'pending'
      ORDER BY datetime(m.created_at) DESC`)
      .bind(user.email.toLowerCase())
      .all<Record<string, string | number>>();
    return { needsOnboarding: true as const, user, invitations: inviteRows.results };
  }

  const party = await db.prepare(`SELECT id, name, description, weekly_goal AS weeklyGoal, deadline,
      reward, consequence, owner_user_id AS ownerUserId
    FROM parties WHERE id = ? LIMIT 1`)
    .bind(membership.partyId)
    .first<Record<string, string | number | null>>();
  if (!party) throw new Error("Party not found");

  const memberRows = await db.prepare(`SELECT m.id, m.name, m.handle, m.initials, m.color,
      m.is_owner AS isOwner, m.membership_status AS membershipStatus,
      SUM(CASE WHEN a.result = 'solved' AND datetime(a.created_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS completed
    FROM members m LEFT JOIN activities a ON a.member_id = m.id
    WHERE m.party_id = ? GROUP BY m.id ORDER BY m.is_owner DESC, m.membership_status, m.id`)
    .bind(membership.partyId)
    .all<Record<string, string | number>>();

  const activityRows = await db.prepare(`SELECT a.id, m.name AS memberName, m.initials, m.color,
      a.problem, a.difficulty, a.result, a.created_at AS createdAt
    FROM activities a JOIN members m ON m.id = a.member_id
    WHERE m.party_id = ? AND m.membership_status = 'active'
    ORDER BY datetime(a.created_at) DESC LIMIT 30`)
    .bind(membership.partyId)
    .all<Record<string, string | number>>();

  const weeklyGoal = Number(party.weeklyGoal);
  const members = memberRows.results.map((member) => {
    const completed = Number(member.completed);
    const pending = member.membershipStatus === "pending";
    return {
      ...member,
      isOwner: Boolean(member.isOwner),
      isCurrent: Number(member.id) === Number(membership.memberId),
      completed,
      status: pending ? "Invitation pending" : completed >= weeklyGoal ? "Goal complete" : `${weeklyGoal - completed} to go this week`,
    };
  });
  const currentMember = members.find((member) => Number(member.id) === Number(membership.memberId));
  if (!currentMember) throw new Error("Membership not found");
  const activities = activityRows.results.map((activity) => ({
    ...activity,
    action: activity.result === "solved" ? "solved a problem" : "attempted a tough one",
  }));
  const activeMembers = members.filter((member) => member.membershipStatus === "active");
  const streakRows = await db.prepare(`SELECT date(created_at) AS activityDate FROM activities
    WHERE member_id = ? AND result = 'solved' GROUP BY date(created_at) ORDER BY activityDate DESC LIMIT 90`)
    .bind(membership.memberId)
    .all<{ activityDate: string }>();

  return {
    needsOnboarding: false as const,
    party: {
      ...party,
      leetcodeHandle: String(currentMember.handle ?? ""),
      isOwner: party.ownerUserId === user.id,
    },
    currentUser: currentMember,
    members,
    activities,
    totalCompleted: activeMembers.reduce((sum, member) => sum + Number(member.completed), 0),
    streak: calculateStreak(streakRows.results.map((row) => row.activityDate)),
    daysLeft: Math.max(0, Math.ceil((new Date(`${String(party.deadline)}T23:59:59`).getTime() - Date.now()) / 86_400_000)),
  };
}

export async function performAction(payload: Record<string, unknown>, user: AuthUser): Promise<Record<string, unknown>> {
  const db = getD1();
  const action = String(payload.action ?? "");

  if (action === "createParty") {
    if (await getActiveMembership(user.id)) throw new Error("You already belong to a party.");
    const name = cleanText(payload.name, 80);
    const description = cleanText(payload.description, 220);
    const weeklyGoal = Math.max(1, Math.min(50, Number(payload.weeklyGoal) || 5));
    const deadline = String(payload.deadline ?? "");
    const reward = cleanText(payload.reward, 120);
    const consequence = cleanText(payload.consequence, 120);
    if (!name || !description || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || !reward || !consequence) {
      throw new Error("Complete every party field before continuing.");
    }
    const created = await db.prepare(`INSERT INTO parties
      (owner_user_id, name, description, weekly_goal, deadline, reward, consequence, leetcode_handle)
      VALUES (?, ?, ?, ?, ?, ?, ?, '') RETURNING id`)
      .bind(user.id, name, description, weeklyGoal, deadline, reward, consequence)
      .first<{ id: number }>();
    if (!created) throw new Error("Could not create the party.");
    await db.prepare(`INSERT INTO members
      (party_id, user_id, name, email, handle, initials, color, is_owner, membership_status, created_at)
      VALUES (?, ?, ?, ?, '', ?, ?, 1, 'active', ?)`)
      .bind(created.id, user.id, user.name, user.email, initials(user.name), colors[0], new Date().toISOString())
      .run();
    return { created: true };
  }

  if (action === "acceptInvite") {
    if (await getActiveMembership(user.id)) throw new Error("You already belong to a party.");
    const memberId = Number(payload.memberId);
    const invite = await db.prepare(`SELECT id FROM members WHERE id = ? AND lower(email) = ?
      AND user_id IS NULL AND membership_status = 'pending' LIMIT 1`)
      .bind(memberId, user.email.toLowerCase())
      .first<{ id: number }>();
    if (!invite) throw new Error("This invitation is no longer available.");
    await db.prepare(`UPDATE members SET user_id = ?, name = ?, email = ?, initials = ?,
      membership_status = 'active' WHERE id = ?`)
      .bind(user.id, user.name, user.email, initials(user.name), memberId)
      .run();
    return { joined: true };
  }

  if (action === "rejectInvite") {
    await db.prepare(`DELETE FROM members WHERE id = ? AND lower(email) = ?
      AND user_id IS NULL AND membership_status = 'pending'`)
      .bind(Number(payload.memberId), user.email.toLowerCase())
      .run();
    return {};
  }

  const membership = await getActiveMembership(user.id);
  if (!membership) throw new Error("Create or join a party first.");
  const isOwner = membership.ownerUserId === user.id;

  if (action === "checkin") {
    const problem = cleanText(payload.problem, 100);
    const difficulty = ["Easy", "Medium", "Hard"].includes(String(payload.difficulty)) ? String(payload.difficulty) : "Medium";
    const result = ["solved", "attempted"].includes(String(payload.result)) ? String(payload.result) : "solved";
    if (!problem) throw new Error("Problem name is required.");
    await db.prepare("INSERT INTO activities (member_id, problem, difficulty, result, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(membership.memberId, problem, difficulty, result, new Date().toISOString())
      .run();
    return {};
  }

  if (action === "invite") {
    if (!isOwner) throw new Error("Only the party owner can invite members.");
    const name = cleanText(payload.name, 60);
    const handle = cleanText(payload.handle, 40).replace(/^@/, "");
    const email = normalizeEmail(payload.email);
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Name and a valid email are required.");
    if (email === user.email.toLowerCase()) throw new Error("You are already in this party.");
    const existing = await db.prepare("SELECT id FROM members WHERE party_id = ? AND lower(email) = ? LIMIT 1")
      .bind(membership.partyId, email).first<{ id: number }>();
    if (existing) throw new Error("This person has already been invited.");
    const count = await db.prepare("SELECT COUNT(*) AS count FROM members WHERE party_id = ?")
      .bind(membership.partyId).first<{ count: number }>();
    await db.prepare(`INSERT INTO members
      (party_id, user_id, name, email, handle, initials, color, is_owner, membership_status, created_at)
      VALUES (?, NULL, ?, ?, ?, ?, ?, 0, 'pending', ?)`)
      .bind(membership.partyId, name, email, handle, initials(name), colors[(count?.count ?? 0) % colors.length], new Date().toISOString())
      .run();
    return {};
  }

  if (action === "edit") {
    if (!isOwner) throw new Error("Only the party owner can edit the pact.");
    const weeklyGoal = Math.max(1, Math.min(50, Number(payload.weeklyGoal) || 5));
    const name = cleanText(payload.name, 80);
    const description = cleanText(payload.description, 220);
    const deadline = String(payload.deadline ?? "");
    const reward = cleanText(payload.reward, 120);
    const consequence = cleanText(payload.consequence, 120);
    if (!name || !description || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || !reward || !consequence) {
      throw new Error("Complete every party field before saving.");
    }
    await db.prepare(`UPDATE parties SET name = ?, description = ?, weekly_goal = ?, deadline = ?,
      reward = ?, consequence = ? WHERE id = ? AND owner_user_id = ?`)
      .bind(name, description, weeklyGoal, deadline, reward, consequence, membership.partyId, user.id)
      .run();
    return {};
  }

  if (action === "syncLeetcode") {
    const handle = cleanText(payload.handle, 40).replace(/^@/, "");
    if (!handle) throw new Error("LeetCode handle is required.");
    const profile = await getPublicLeetCodeActivity(handle);
    const timestamps = profile.submissions.map((submission) => submission.createdAt);
    const existing = timestamps.length
      ? await db.prepare(`SELECT problem, created_at AS createdAt FROM activities WHERE member_id = ? AND created_at IN (${timestamps.map(() => "?").join(",")})`)
        .bind(membership.memberId, ...timestamps)
        .all<{ problem: string; createdAt: string }>()
      : { results: [] as Array<{ problem: string; createdAt: string }> };
    const existingKeys = new Set(existing.results.map((activity) => `${activity.createdAt}|${activity.problem}`));
    const newSubmissions = profile.submissions.filter((submission) => !existingKeys.has(`${submission.createdAt}|${submission.title}`));
    await db.batch([
      db.prepare("UPDATE members SET handle = ? WHERE id = ?").bind(profile.username, membership.memberId),
      ...newSubmissions.map((submission) => db.prepare("INSERT INTO activities (member_id, problem, difficulty, result, created_at) VALUES (?, ?, ?, 'solved', ?)")
        .bind(membership.memberId, submission.title, submission.difficulty, submission.createdAt)),
    ]);
    return {
      sync: {
        username: profile.username,
        imported: newSubmissions.length,
        recentFound: profile.submissions.length,
        solvedCount: profile.solvedCount,
        ranking: profile.ranking,
      },
    };
  }

  if (action === "kick") {
    if (!isOwner) throw new Error("Only the party owner can remove members.");
    const memberId = Number(payload.memberId);
    const member = await db.prepare("SELECT is_owner AS isOwner FROM members WHERE id = ? AND party_id = ?")
      .bind(memberId, membership.partyId).first<{ isOwner: number }>();
    if (!member || member.isOwner) throw new Error("The party owner cannot be removed.");
    await db.prepare("DELETE FROM members WHERE id = ? AND party_id = ?").bind(memberId, membership.partyId).run();
    return {};
  }

  throw new Error("Unknown action");
}
