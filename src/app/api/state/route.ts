import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getState } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getState());
  } catch (error) {
    return jsonError(error);
  }
}
