import { NextResponse } from "next/server";
import { requireApprovedVendor } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { createVendorProduct, listVendorProducts } from "@/server/services/vendor";
import { productInputSchema } from "@/server/validation";

/** GET /api/vendor/products — the vendor's own products (active and hidden). */
export const GET = handle(async () => {
  const { vendorId } = await requireApprovedVendor();
  return NextResponse.json(await listVendorProducts(await getDb(), vendorId));
});

/** POST /api/vendor/products — add a product with price (₹) and stock. */
export const POST = handle(async (request: Request) => {
  const { vendorId } = await requireApprovedVendor();
  const input = productInputSchema.parse(await readJson(request));
  return NextResponse.json(await createVendorProduct(await getDb(), vendorId, input), { status: 201 });
});
