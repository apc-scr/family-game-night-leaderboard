import { NextResponse } from "next/server";
import { requireUnlock } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { updateSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    await requireUnlock();
    const body = await readJson(request);
    return NextResponse.json(
      await updateSettings({
        scoringMode: body.scoringMode,
        customPoints: body.customPoints,
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
