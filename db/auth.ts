import { env } from "cloudflare:workers";

const SESSION_COOKIE = "codecrew_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
// The production Workers runtime supports PBKDF2 iteration counts up to 100,000.
const PASSWORD_ITERATIONS = 100_000;

export type AuthUser = {
  id: string;
  name: string;
  email: string;
};

type StoredUser = AuthUser & {
  passwordHash: string;
  passwordSalt: string;
};

function getD1() {
  if (!env.DB) throw new Error("Database binding is unavailable");
  return env.DB;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: PASSWORD_ITERATIONS },
    keyMaterial,
    256,
  );
  return bytesToBase64Url(new Uint8Array(bits));
}

async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

function constantTimeEqual(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let mismatch = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    mismatch |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return mismatch === 0;
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function validateRegistration(nameValue: string, emailValue: string, passwordValue: string) {
  const name = nameValue.trim().replace(/\s+/g, " ");
  const email = normalizeEmail(emailValue);
  const password = passwordValue;
  if (name.length < 2 || name.length > 60) throw new Error("Name must be between 2 and 60 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) throw new Error("Enter a valid email address.");
  if (password.length < 8) throw new Error("Password must be at least 8 characters.");
  if (password.length > 128) throw new Error("Password must be 128 characters or fewer.");
  return { name, email, password };
}

function getCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function isSecureRequest(request: Request): boolean {
  return request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
}

export function sessionCookie(token: string, request: Request): string {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

async function createSession(userId: string): Promise<string> {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await hashSessionToken(token);
  const now = Date.now();
  const db = getD1();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(tokenHash, userId, now + SESSION_MAX_AGE_SECONDS * 1000, new Date(now).toISOString()),
  ]);
  return token;
}

export async function registerUser(nameValue: string, emailValue: string, passwordValue: string) {
  const { name, email, password } = validateRegistration(nameValue, emailValue, passwordValue);
  const db = getD1();
  const existing = await db.prepare("SELECT id FROM users WHERE email = ? LIMIT 1").bind(email).first<{ id: string }>();
  if (existing) throw new Error("An account with this email already exists.");

  const id = crypto.randomUUID();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await hashPassword(password, salt);
  const user: AuthUser = { id, name, email };
  try {
    await db.prepare("INSERT INTO users (id, name, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, name, email, passwordHash, bytesToBase64Url(salt), new Date().toISOString())
      .run();
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE")) throw new Error("An account with this email already exists.");
    throw error;
  }
  return { user, token: await createSession(id) };
}

export async function loginUser(emailValue: string, passwordValue: string) {
  const email = normalizeEmail(emailValue);
  const password = passwordValue;
  if (!email || !password) throw new Error("Email and password are required.");
  const stored = await getD1().prepare(`SELECT id, name, email, password_hash AS passwordHash, password_salt AS passwordSalt
    FROM users WHERE email = ? LIMIT 1`).bind(email).first<StoredUser>();
  if (!stored) throw new Error("Incorrect email or password.");
  const candidate = await hashPassword(password, base64UrlToBytes(stored.passwordSalt));
  if (!constantTimeEqual(candidate, stored.passwordHash)) throw new Error("Incorrect email or password.");
  const user: AuthUser = { id: stored.id, name: stored.name, email: stored.email };
  return { user, token: await createSession(stored.id) };
}

export async function getSessionUser(request: Request): Promise<AuthUser | null> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await hashSessionToken(token);
  const user = await getD1().prepare(`SELECT u.id, u.name, u.email
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? LIMIT 1`)
    .bind(tokenHash, Date.now())
    .first<AuthUser>();
  return user ?? null;
}

export async function deleteSession(request: Request): Promise<void> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return;
  await getD1().prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hashSessionToken(token)).run();
}
