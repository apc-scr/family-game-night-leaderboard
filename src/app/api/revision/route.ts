import { NextResponse } from "next/server";
import { requireUnlock } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getRevision } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUnlock();
    return NextResponse.json({ revision: await getRevision() });
  } catch (error) {
    return jsonError(error);
  }
}
