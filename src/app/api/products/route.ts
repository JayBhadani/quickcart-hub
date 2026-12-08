import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { searchParams } from "@/server/http";
import { listPublicProducts } from "@/server/services/catalog";
import { shopQuerySchema } from "@/server/validation";

/** GET /api/products?q=&category=&vendor=&sort=price_asc&page=1 — storefront listing. */
export const GET = handle(async (request: Request) => {
  const filters = shopQuerySchema.parse(searchParams(request));
  return NextResponse.json(await listPublicProducts(await getDb(), filters));
});
