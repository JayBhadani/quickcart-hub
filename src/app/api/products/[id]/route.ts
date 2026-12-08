import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { idParam, type IdContext } from "@/server/http";
import { getPublicProduct } from "@/server/services/catalog";

export const GET = handle(async (_request: Request, ctx: IdContext) => {
  return NextResponse.json(await getPublicProduct(await getDb(), await idParam(ctx)));
});
