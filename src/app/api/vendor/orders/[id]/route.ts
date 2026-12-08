import { NextResponse } from "next/server";
import { requireApprovedVendor } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { idParam, type IdContext } from "@/server/http";
import { updateVendorOrderStatus } from "@/server/services/orders";
import { vendorOrderStatusSchema } from "@/server/validation";

/** PATCH /api/vendor/orders/:id { status } — pending → accepted → shipped → delivered (or cancelled). */
export const PATCH = handle(async (request: Request, ctx: IdContext) => {
  const { vendorId } = await requireApprovedVendor();
  const { status } = vendorOrderStatusSchema.parse(await readJson(request));
  return NextResponse.json(await updateVendorOrderStatus(await getDb(), vendorId, await idParam(ctx), status));
});
