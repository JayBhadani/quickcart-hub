import { NextResponse } from "next/server";
import { requireApprovedVendor } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { idParam, type IdContext } from "@/server/http";
import { deleteVendorProduct, updateVendorProduct } from "@/server/services/vendor";
import { productPatchSchema } from "@/server/validation";

/** PATCH /api/vendor/products/:id — partial update (price, stock, details, visibility). */
export const PATCH = handle(async (request: Request, ctx: IdContext) => {
  const { vendorId } = await requireApprovedVendor();
  const patch = productPatchSchema.parse(await readJson(request));
  return NextResponse.json(await updateVendorProduct(await getDb(), vendorId, await idParam(ctx), patch));
});

/** DELETE /api/vendor/products/:id */
export const DELETE = handle(async (_request: Request, ctx: IdContext) => {
  const { vendorId } = await requireApprovedVendor();
  return NextResponse.json(await deleteVendorProduct(await getDb(), vendorId, await idParam(ctx)));
});
