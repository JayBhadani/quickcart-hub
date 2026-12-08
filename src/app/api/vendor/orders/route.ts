import { NextResponse } from "next/server";
import { requireApprovedVendor } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { listVendorOrders } from "@/server/services/orders";

/** GET /api/vendor/orders — only this vendor's part of each customer order. */
export const GET = handle(async () => {
  const { vendorId } = await requireApprovedVendor();
  return NextResponse.json(await listVendorOrders(await getDb(), vendorId));
});
