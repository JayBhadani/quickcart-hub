import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { dashboardStats } from "@/server/services/admin";

export const GET = handle(async () => {
  await requireUser("admin");
  return NextResponse.json(await dashboardStats(await getDb()));
});
