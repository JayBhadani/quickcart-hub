import { NextResponse } from "next/server";
import { createSession } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { registerUser } from "@/server/services/accounts";
import { registerSchema } from "@/server/validation";

/** POST /api/auth/register — customer or vendor sign-up (vendors start as "pending"). */
export const POST = handle(async (request: Request) => {
  const input = registerSchema.parse(await readJson(request));
  const user = await registerUser(await getDb(), input);
  await createSession(user.id, user.role);
  return NextResponse.json({ id: user.id, name: user.name, role: user.role }, { status: 201 });
});
