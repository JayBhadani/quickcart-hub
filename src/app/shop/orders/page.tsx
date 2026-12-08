import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { dateTime, rupees, STATUS_STYLES } from "@/lib/format";
import { getCurrentUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { listCustomerOrders } from "@/server/services/orders";

export const metadata: Metadata = { title: "My orders" };

type Props = { searchParams: Promise<{ placed?: string }> };

export default async function OrdersPage({ searchParams }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/shop/orders");
  if (user.role !== "customer") redirect("/");
  const { placed } = await searchParams;
  const orders = await listCustomerOrders(await getDb(), user.id);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">My orders</h1>
      {placed && (
        <p className="rounded-xl bg-emerald-50 p-4 text-emerald-800">
          Order #{placed} placed. Each vendor will confirm and ship its part.
        </p>
      )}
      {!orders.length && (
        <div className="card p-10 text-center text-slate-600">
          No orders yet.{" "}
          <Link className="text-brand-700 underline" href="/shop">
            Start shopping
          </Link>
        </div>
      )}
      {orders.map((o) => {
        const payment = o.payments[0];
        return (
          <article key={o.id} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">Order #{o.id}</p>
                <p className="text-sm text-slate-500">{dateTime(o.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${STATUS_STYLES[o.status]}`}>{o.status}</span>
                <span className="font-bold">{rupees(o.totalPaise)}</span>
              </div>
            </div>
            {payment && (
              <p className="mt-1 text-xs text-slate-500">
                Payment: {payment.method.toUpperCase()} ·{" "}
                <span className={`badge ${STATUS_STYLES[payment.status]}`}>{payment.status}</span>
                {payment.reference && <> · ref {payment.reference}</>}
              </p>
            )}
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {o.vendorOrders.map((vo) => (
                <div key={vo.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{vo.vendor.storeName}</span>
                    <span className={`badge ${STATUS_STYLES[vo.status]}`}>{vo.status}</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-sm text-slate-600">
                    {vo.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>
                          {it.productName} × {it.quantity}
                        </span>
                        <span>{rupees(it.lineTotalPaise)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}
