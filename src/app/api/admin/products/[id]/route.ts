import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { idParam, type IdContext } from "@/server/http";
import { deleteProduct, setProductActive } from "@/server/services/admin";

/** PATCH /api/admin/products/:id { isActive } — hide or show any product. */
export const PATCH = handle(async (request: Request, ctx: IdContext) => {
  await requireUser("admin");
  const { isActive } = z.object({ isActive: z.boolean() }).parse(await readJson(request));
  return NextResponse.json(await setProductActive(await getDb(), await idParam(ctx), isActive));
});

/** DELETE /api/admin/products/:id */
export const DELETE = handle(async (_request: Request, ctx: IdContext) => {
  await requireUser("admin");
  return NextResponse.json(await deleteProduct(await getDb(), await idParam(ctx)));
});
