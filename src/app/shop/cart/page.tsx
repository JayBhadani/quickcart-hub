import type { Metadata } from "next";
import { getCurrentUser } from "@/server/auth";
import { CartClient } from "./cart-client";

export const metadata: Metadata = { title: "Cart & checkout" };

export default async function CartPage() {
  const user = await getCurrentUser();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Cart & checkout</h1>
      <CartClient user={user ? { name: user.name, role: user.role } : null} />
    </div>
  );
}
