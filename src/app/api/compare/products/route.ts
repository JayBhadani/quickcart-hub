import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { searchParams } from "@/server/http";
import { searchCompare } from "@/server/services/compare";
import { compareQuerySchema } from "@/server/validation";

/**
 * GET /api/compare/products?q=milk&platforms=blinkit,zepto&inStock=1&maxPrice=100&sort=price_asc
 * Every product with its price on each platform, the lowest in-stock price marked.
 */
export const GET = handle(async (request: Request) => {
  const filters = compareQuerySchema.parse(searchParams(request));
  return NextResponse.json(await searchCompare(await getDb(), filters));
});
