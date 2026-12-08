import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { listVendors } from "@/server/services/admin";

/** GET /api/admin/vendors — all vendors, pending first. */
export const GET = handle(async () => {
  await requireUser("admin");
  return NextResponse.json(await listVendors(await getDb()));
});
