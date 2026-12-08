import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { handle } from "@/server/errors";

export const GET = handle(async () => {
  return NextResponse.json({ user: await getCurrentUser() });
});
