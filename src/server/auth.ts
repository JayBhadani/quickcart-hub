import "server-only";
import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { getDb, schema } from "./db";
import { forbidden, unauthorized } from "./errors";

export type Role = "customer" | "vendor" | "admin";
export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  vendor: { id: number; storeName: string; status: "pending" | "approved" | "rejected" } | null;
};

const COOKIE = "qc_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

/**
 * Key used to sign session cookies.
 *  1. SESSION_SECRET when it is set (preferred).
 *  2. Otherwise a key derived from DATABASE_URL, which is already a server-only
 *     secret (it holds the database password). HMAC keeps the two values apart:
 *     knowing the session key does not reveal the database URL.
 *  3. Local dev without either: a fixed dev-only value.
 * Production with neither one fails closed, because a known key would let
 * anyone forge a session.
 */
function secret(): Uint8Array {
  const explicit = process.env.SESSION_SECRET;
  if (explicit) return new TextEncoder().encode(explicit);
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) return createHmac("sha256", dbUrl).update("quickcart-session-v1").digest();
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set SESSION_SECRET (or DATABASE_URL) in production");
  }
  return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret");
}

/** Session = signed JWT (HS256) in an httpOnly cookie. Holds only the user id and role. */
export async function createSession(userId: number, role: Role) {
  const token = await new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** Returns the logged-in user (fresh from the DB), or null. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let userId: number;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    userId = Number(payload.sub);
  } catch {
    return null; // expired or tampered
  }
  const db = await getDb();
  const user = await db.query.users.findFirst({
    where: eq(schema.users.id, userId),
    with: { vendor: true },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    vendor: user.vendor
      ? { id: user.vendor.id, storeName: user.vendor.storeName, status: user.vendor.status }
      : null,
  };
}

/** Role-based access check used by every protected API route. */
export async function requireUser(...roles: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  if (roles.length && !roles.includes(user.role)) throw forbidden();
  return user;
}

/** Vendors can only manage their store after an admin approves it. */
export async function requireApprovedVendor() {
  const user = await requireUser("vendor");
  if (!user.vendor) throw forbidden("No vendor profile found");
  if (user.vendor.status !== "approved") {
    throw forbidden(`Your store is ${user.vendor.status}. An admin must approve it first.`);
  }
  return { user, vendorId: user.vendor.id };
}
