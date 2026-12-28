import { NextResponse } from "next/server";
import { requireUnlock } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { addGame } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireUnlock();
    const body = await readJson(request);
    return NextResponse.json(await addGame(body.name));
  } catch (error) {
    return jsonError(error);
  }
}
