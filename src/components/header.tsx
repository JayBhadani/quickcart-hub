import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { CartLink, LogoutButton } from "./header-client";

export async function Header() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">Q</span>
          <span>QuickCart Hub</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm font-medium text-slate-600">
          <Link href="/compare" className="rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-slate-900">
            Compare prices
          </Link>
          <Link href="/shop" className="rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-slate-900">
            Marketplace
          </Link>
          {user?.role === "vendor" && (
            <Link href="/vendor" className="rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-slate-900">
              Vendor dashboard
            </Link>
          )}
          {user?.role === "admin" && (
            <Link href="/admin" className="rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-slate-900">
              Admin
            </Link>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <CartLink />
          {user ? (
            <>
              {user.role === "customer" && (
                <Link href="/shop/orders" className="hidden text-slate-600 hover:text-slate-900 sm:block">
                  My orders
                </Link>
              )}
              <span className="hidden text-slate-500 md:block">
                {user.name} · <span className="capitalize">{user.role}</span>
              </span>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="btn-secondary">
                Log in
              </Link>
              <Link href="/register" className="btn-primary hidden sm:inline-flex">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
