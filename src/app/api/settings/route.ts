import { NextResponse } from "next/server";
import { jsonError, readJson } from "@/lib/http";
import { updateSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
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
