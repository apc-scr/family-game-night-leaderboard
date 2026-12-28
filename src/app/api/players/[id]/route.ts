import { NextResponse } from "next/server";
import { requireUnlock } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { removePlayer, renamePlayer } from "@/lib/store";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    await requireUnlock();
    const { id } = await params;
    const body = await readJson(request);
    return NextResponse.json(await renamePlayer(id, body.name));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requireUnlock();
    const { id } = await params;
    return NextResponse.json(await removePlayer(id));
  } catch (error) {
    return jsonError(error);
  }
}
