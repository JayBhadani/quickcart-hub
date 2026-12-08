import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { idParam, type IdContext } from "@/server/http";
import { deleteCategory, renameCategory } from "@/server/services/admin";
import { categorySchema } from "@/server/validation";

/** PATCH /api/categories/:id (admin) */
export const PATCH = handle(async (request: Request, ctx: IdContext) => {
  await requireUser("admin");
  const { name } = categorySchema.parse(await readJson(request));
  return NextResponse.json(await renameCategory(await getDb(), await idParam(ctx), name));
});

/** DELETE /api/categories/:id (admin) — products keep existing with no category. */
export const DELETE = handle(async (_request: Request, ctx: IdContext) => {
  await requireUser("admin");
  return NextResponse.json(await deleteCategory(await getDb(), await idParam(ctx)));
});
