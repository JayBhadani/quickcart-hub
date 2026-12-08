import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import type { DB } from "../db";
import * as s from "../db/schema";
import { conflict, unauthorized } from "../errors";
import type { loginSchema, registerSchema } from "../validation";
import { slugify } from "./catalog";

export async function registerUser(db: DB, input: z.infer<typeof registerSchema>) {
  const existing = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, input.email));
  if (existing.length) throw conflict("An account with this email already exists");

  const passwordHash = await bcrypt.hash(input.password, 10);
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(s.users)
      .values({ name: input.name, email: input.email, passwordHash, role: input.role })
      .returning();
    if (input.role === "vendor") {
      const base = slugify(input.storeName!);
      await tx.insert(s.vendors).values({
        userId: user.id,
        storeName: input.storeName!,
        slug: `${base}-${user.id}`,
        phone: input.phone,
        city: input.city,
        status: "pending", // every new vendor waits for admin approval
      });
    }
    return user;
  });
}

export async function verifyLogin(db: DB, input: z.infer<typeof loginSchema>) {
  const [user] = await db.select().from(s.users).where(eq(s.users.email, input.email));
  // Same message for "no such user" and "wrong password", so emails cannot be probed.
  const ok = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
  if (!user || !ok) throw unauthorized("Wrong email or password");
  return user;
}
