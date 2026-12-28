import { NextResponse } from "next/server";
import { requireUnlock } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { resetScores } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireUnlock();
    const body = await readJson(request);
    if (body.confirm !== true) {
      return NextResponse.json(
        { error: "Confirm reset to clear every score." },
        { status: 400 },
      );
    }
    return NextResponse.json(await resetScores());
  } catch (error) {
    return jsonError(error);
  }
}
