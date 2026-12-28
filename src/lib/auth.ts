import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const UNLOCK_COOKIE = "fgn_unlock";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const LOCAL_FALLBACK = "local-dev-only";

type AttemptRow = { count: number; resetAt: number };

const attempts = new Map<string, AttemptRow>();

function published(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

export function familyPassword(): string | null {
  const value = process.env.FAMILY_GAME_NIGHT_PASSWORD?.trim() ?? "";
  if (value !== "") return value;
  // This VM never receives the published secret. Keep a local fallback so the
  // preview can unlock; the published app fails closed until the secret is set.
  if (published()) return null;
  return LOCAL_FALLBACK;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function safeEqual(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

function unlockToken(password: string): string {
  return createHmac("sha256", password)
    .update("family-game-night-unlock-v1")
    .digest("hex");
}

export function passwordMatches(input: unknown): boolean {
  if (typeof input !== "string") return false;
  const expected = familyPassword();
  if (!expected) return false;
  return safeEqual(input, expected);
}

export function cookieIsValid(value: string | undefined): boolean {
  const password = familyPassword();
  if (!password || !value) return false;
  return safeEqual(value, unlockToken(password));
}

export async function isUnlocked(): Promise<boolean> {
  const jar = await cookies();
  return cookieIsValid(jar.get(UNLOCK_COOKIE)?.value);
}

export async function requireUnlock(): Promise<void> {
  if (!(await isUnlocked())) {
    throw Object.assign(new Error("Enter the family password."), { status: 401 });
  }
}

export function unlockCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  };
}

export function makeUnlockCookie(): string | null {
  const password = familyPassword();
  if (!password) return null;
  return unlockToken(password);
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

export function tooManyAttempts(key: string): boolean {
  const row = attempts.get(key);
  if (!row) return false;
  if (row.resetAt < Date.now()) {
    attempts.delete(key);
    return false;
  }
  return row.count >= MAX_ATTEMPTS;
}

export function recordFailure(key: string): void {
  const now = Date.now();
  const row = attempts.get(key);
  if (!row || row.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
    return;
  }
  row.count += 1;
}

export function clearFailures(key: string): void {
  attempts.delete(key);
}
