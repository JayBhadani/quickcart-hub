"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useCart } from "./cart";

export function CartLink() {
  const { count, ready } = useCart();
  return (
    <Link href="/shop/cart" className="relative rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-100">
      Cart
      {ready && count > 0 && (
        <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-xs text-white">
          {count}
        </span>
      )}
    </Link>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}
