import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { settleVendor, settlementSummary } from "@/server/services/admin";

/** GET /api/admin/settlements — payable / pending / settled amounts per vendor. */
export const GET = handle(async () => {
  await requireUser("admin");
  return NextResponse.json(await settlementSummary(await getDb()));
});

/** POST /api/admin/settlements { vendorId } — mark all delivered, unpaid sub-orders as paid out. */
export const POST = handle(async (request: Request) => {
  await requireUser("admin");
  const { vendorId } = z.object({ vendorId: z.number().int().positive() }).parse(await readJson(request));
  return NextResponse.json(await settleVendor(await getDb(), vendorId));
});
