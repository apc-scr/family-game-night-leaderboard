import { NextResponse } from "next/server";
import { errorMessage, errorStatus } from "./store";

export function jsonError(error: unknown) {
  const status = errorStatus(error);
  const message = status === 500 ? "Something went wrong." : errorMessage(error);
  return NextResponse.json({ error: message }, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 8000) {
    throw Object.assign(new Error("Request is too large."), { status: 400 });
  }
  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("bad");
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error("Send valid JSON."), { status: 400 });
  }
}
