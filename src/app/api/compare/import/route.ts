import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";
import { importPrices } from "@/server/services/compare";

/** POST /api/compare/import (admin) — reload data/prices.json written by the Python pipeline. */
export const POST = handle(async () => {
  await requireUser("admin");
  return NextResponse.json(await importPrices(await getDb()));
});
