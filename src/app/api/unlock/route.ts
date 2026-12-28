import { NextResponse } from "next/server";
import {
  clearFailures,
  clientKey,
  familyPassword,
  makeUnlockCookie,
  passwordMatches,
  recordFailure,
  tooManyAttempts,
  UNLOCK_COOKIE,
  unlockCookieOptions,
} from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const key = clientKey(request);
    if (tooManyAttempts(key)) {
      return NextResponse.json(
        { error: "Too many tries. Wait a few minutes and try again." },
        { status: 429 },
      );
    }

    if (!familyPassword()) {
      return NextResponse.json(
        { error: "The family password is not ready yet." },
        { status: 503 },
      );
    }

    const body = await readJson(request);
    if (!passwordMatches(body.password)) {
      recordFailure(key);
      return NextResponse.json(
        { error: "That password did not match." },
        { status: 401 },
      );
    }

    const token = makeUnlockCookie();
    if (!token) {
      return NextResponse.json(
        { error: "The family password is not ready yet." },
        { status: 503 },
      );
    }

    clearFailures(key);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(UNLOCK_COOKIE, token, unlockCookieOptions());
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
