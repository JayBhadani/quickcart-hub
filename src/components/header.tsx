import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { CartLink, LogoutButton } from "./header-client";

export async function Header() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      {/* Phones: logo + account actions on the first row, section links on a second row. */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-4 sm:h-16 sm:flex-nowrap sm:gap-x-6">
        <Link href="/" className="flex h-14 items-center gap-2 font-bold tracking-tight whitespace-nowrap sm:h-auto">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">Q</span>
          <span>QuickCart Hub</span>
        </Link>
        <nav className="order-3 -mx-4 flex w-[calc(100%+2rem)] items-center gap-1 overflow-x-auto [scrollbar-width:none] border-t border-slate-100 px-3 py-1 text-sm font-medium whitespace-nowrap text-slate-600 sm:order-2 sm:mx-0 sm:w-auto sm:border-0 sm:px-0 sm:py-0">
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
        <div className="order-2 ml-auto flex items-center gap-2 text-sm sm:order-3 sm:gap-3">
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
