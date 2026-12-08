import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { listAllProducts } from "@/server/services/admin";

/** GET /api/admin/products — every product of every vendor. */
export const GET = handle(async () => {
  await requireUser("admin");
  return NextResponse.json(await listAllProducts(await getDb()));
});
