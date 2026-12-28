import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getRevision } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ revision: await getRevision() });
  } catch (error) {
    return jsonError(error);
  }
}
