import Link from "next/link";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/server/db/seed";

const ACCOUNTS = [
  { role: "Admin", email: DEMO_ACCOUNTS.admin, note: "approve vendors, manage catalog, settlements" },
  { role: "Vendor (approved)", email: DEMO_ACCOUNTS.vendor1, note: "FreshMart Ahmedabad" },
  { role: "Vendor (approved)", email: DEMO_ACCOUNTS.vendor2, note: "Daily Needs Rajkot" },
  { role: "Vendor (pending)", email: DEMO_ACCOUNTS.vendor3, note: "waits for admin approval" },
  { role: "Customer", email: DEMO_ACCOUNTS.customer, note: "has past orders" },
];

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 px-8 py-12 text-white">
        <p className="text-sm font-semibold tracking-widest text-brand-100 uppercase">Technical assessment</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight">
          Quick-commerce price comparison and a multi-vendor marketplace
        </h1>
        <p className="mt-4 max-w-2xl text-brand-50">
          Next.js + PostgreSQL + a Python data pipeline. Every feature below talks to a REST API with role-based
          access, and the source, database design and pipeline are documented in the repository.
        </p>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <Link href="/compare" className="card group p-6 transition hover:border-brand-500 hover:shadow-lg">
          <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Task 1</p>
          <h2 className="mt-2 text-2xl font-bold">Compare grocery prices</h2>
          <p className="mt-2 text-slate-600">
            Search a product and see its price, discount, stock and delivery time on Blinkit, Zepto and Swiggy
            Instamart. The lowest available price is highlighted. Add items to a basket to find the cheapest app for
            your whole list.
          </p>
          <p className="mt-4 font-semibold text-brand-700 group-hover:underline">Open price comparison →</p>
        </Link>
        <Link href="/shop" className="card group p-6 transition hover:border-brand-500 hover:shadow-lg">
          <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Task 2</p>
          <h2 className="mt-2 text-2xl font-bold">Multi-vendor marketplace</h2>
          <p className="mt-2 text-slate-600">
            Customers browse, filter, add to cart and check out. Each order is split per vendor; vendors manage their
            products and order status; admins approve vendors and settle commissions.
          </p>
          <p className="mt-4 font-semibold text-brand-700 group-hover:underline">Open marketplace →</p>
        </Link>
      </section>

      <section className="card p-6">
        <h2 className="text-lg font-bold">Demo accounts</h2>
        <p className="mt-1 text-sm text-slate-600">
          All demo accounts use the password{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{DEMO_PASSWORD}</code>. You can also sign up
          as a new customer or vendor.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Email</th>
                <th>What to try</th>
              </tr>
            </thead>
            <tbody>
              {ACCOUNTS.map((a) => (
                <tr key={a.email}>
                  <td className="font-medium">{a.role}</td>
                  <td className="font-mono text-xs">{a.email}</td>
                  <td className="text-slate-600">{a.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Frontend", "Next.js 16 (App Router), React 19, Tailwind CSS"],
          ["Backend", "REST route handlers, Zod validation, JWT cookie sessions, roles"],
          ["Database", "PostgreSQL via Drizzle ORM (Supabase/Neon, or PGlite locally)"],
          ["Data pipeline", "Python: requests, BeautifulSoup, Playwright, product matching"],
        ].map(([title, text]) => (
          <div key={title} className="card p-4">
            <p className="font-semibold">{title}</p>
            <p className="mt-1 text-slate-600">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
