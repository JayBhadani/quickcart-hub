import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { createCategory, listCategoriesWithCounts } from "@/server/services/admin";
import { categorySchema } from "@/server/validation";

/** GET /api/categories — public. */
export const GET = handle(async () => {
  return NextResponse.json(await listCategoriesWithCounts(await getDb()));
});

/** POST /api/categories (admin) */
export const POST = handle(async (request: Request) => {
  await requireUser("admin");
  const { name } = categorySchema.parse(await readJson(request));
  return NextResponse.json(await createCategory(await getDb(), name), { status: 201 });
});
