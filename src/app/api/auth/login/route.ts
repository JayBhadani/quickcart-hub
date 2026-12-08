import { NextResponse } from "next/server";
import { createSession } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { verifyLogin } from "@/server/services/accounts";
import { loginSchema } from "@/server/validation";

/** POST /api/auth/login — sets the httpOnly session cookie. */
export const POST = handle(async (request: Request) => {
  const input = loginSchema.parse(await readJson(request));
  const user = await verifyLogin(await getDb(), input);
  await createSession(user.id, user.role);
  return NextResponse.json({ id: user.id, name: user.name, role: user.role });
});
