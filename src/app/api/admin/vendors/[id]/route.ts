import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { idParam, type IdContext } from "@/server/http";
import { decideVendor } from "@/server/services/admin";
import { vendorDecisionSchema } from "@/server/validation";

/** PATCH /api/admin/vendors/:id { status: "approved" | "rejected", commissionBps? } */
export const PATCH = handle(async (request: Request, ctx: IdContext) => {
  await requireUser("admin");
  const { status, commissionBps } = vendorDecisionSchema.parse(await readJson(request));
  return NextResponse.json(await decideVendor(await getDb(), await idParam(ctx), status, commissionBps));
});
