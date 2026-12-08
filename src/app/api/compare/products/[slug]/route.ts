import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { getCompareProduct } from "@/server/services/compare";

export const GET = handle(async (_request: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = await ctx.params;
  return NextResponse.json(await getCompareProduct(await getDb(), slug));
});
