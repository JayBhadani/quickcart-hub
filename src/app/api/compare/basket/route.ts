import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { compareBasket } from "@/server/services/compare";
import { basketSchema } from "@/server/validation";

/** POST /api/compare/basket { items: [{ slug, quantity }] } — total per platform for a whole list. */
export const POST = handle(async (request: Request) => {
  const { items } = basketSchema.parse(await readJson(request));
  return NextResponse.json(await compareBasket(await getDb(), items));
});
