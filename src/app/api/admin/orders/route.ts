import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { listAllOrders } from "@/server/services/admin";

/** GET /api/admin/orders — all orders with their vendor sub-orders and commissions. */
export const GET = handle(async () => {
  await requireUser("admin");
  return NextResponse.json(await listAllOrders(await getDb()));
});
