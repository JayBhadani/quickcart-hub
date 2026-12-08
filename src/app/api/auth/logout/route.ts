import { NextResponse } from "next/server";
import { destroySession } from "@/server/auth";
import { handle } from "@/server/errors";

export const POST = handle(async () => {
  await destroySession();
  return NextResponse.json({ ok: true });
});
