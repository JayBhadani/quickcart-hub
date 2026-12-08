import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { handle } from "@/server/errors";

export const GET = handle(async () => {
  const db = await getDb();
  await db.execute(sql`select 1`);
  return NextResponse.json({
    ok: true,
    database: process.env.DATABASE_URL ? "postgres" : "pglite",
    time: new Date().toISOString(),
  });
});
