"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DeleteButton } from "@/app/vendor/vendor-dashboard";
import { api, ApiClientError } from "@/lib/api";
import { dateTime, rupees, STATUS_STYLES } from "@/lib/format";

type Stats = { orders: number; gmvPaise: number; approvedVendors: number; pendingVendors: number; products: number };
type Vendor = {
  id: number;
  storeName: string;
  city: string | null;
  phone: string | null;
  status: string;
  commissionBps: number;
  createdAt: string;
  ownerName: string;
  ownerEmail: string;
  productCount: number;
};
type Product = {
  id: number;
  name: string;
  pricePaise: number;
  isActive: boolean;
  imageUrl: string | null;
  stock: number | null;
  categoryName: string | null;
  vendorName: string;
  vendorStatus: string;
};
type Category = { id: number; name: string; slug: string; products: number };
type Settlement = {
  vendorId: number;
  storeName: string;
  payableNow: number;
  commissionEarned: number;
  pendingDelivery: number;
  settled: number;
};
type Order = {
  id: number;
  status: string;
  totalPaise: number;
  createdAt: string;
  customer: string;
  customerEmail: string;
  payment: { method: string; status: string } | null;
  vendorOrders: {
    id: number;
    vendor: string;
    status: string;
    subtotalPaise: number;
    commissionPaise: number | null;
    payoutPaise: number | null;
    commissionStatus: string | null;
    items: string[];
  }[];
};

const TABS = ["vendors", "products", "categories", "orders", "settlements"] as const;
type Tab = (typeof TABS)[number];

export function AdminDashboard(props: {
  stats: Stats;
  vendors: Vendor[];
  products: Product[];
  categories: Category[];
  orders: Order[];
  settlements: Settlement[];
}) {
  const { stats, vendors, products, categories, orders, settlements } = props;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("vendors");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      if (success) setMessage({ ok: true, text: success });
      router.refresh();
      return true;
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiClientError ? err.message : "Something went wrong" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const counts: Record<Tab, number> = {
    vendors: vendors.length,
    products: products.length,
    categories: categories.length,
    orders: orders.length,
    settlements: settlements.length,
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          ["Orders", String(stats.orders)],
          ["Order value", rupees(stats.gmvPaise)],
          ["Approved vendors", String(stats.approvedVendors)],
          ["Waiting for approval", String(stats.pendingVendors)],
          ["Products", String(stats.products)],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} className={`capitalize ${tab === t ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab(t)}>
            {t} ({counts[t]})
          </button>
        ))}
      </div>

      {message && (
        <p className={`rounded-lg p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </p>
      )}

      {tab === "vendors" && (
        <div className="card overflow-x-auto">
          <table className="table min-w-[640px]">
            <thead>
              <tr>
                <th>Store</th>
                <th>Owner</th>
                <th>City</th>
                <th>Products</th>
                <th>Commission</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td>
                    <p className="font-medium">{v.storeName}</p>
                    <p className="text-xs text-slate-500">Joined {dateTime(v.createdAt)}</p>
                  </td>
                  <td>
                    {v.ownerName}
                    <p className="text-xs text-slate-500">{v.ownerEmail}</p>
                  </td>
                  <td>{v.city ?? "–"}</td>
                  <td>{v.productCount}</td>
                  <td>{v.commissionBps / 100}%</td>
                  <td>
                    <span className={`badge ${STATUS_STYLES[v.status]}`}>{v.status}</span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      {v.status !== "approved" && (
                        <button
                          className="btn-primary px-2.5 py-1 text-xs"
                          disabled={busy}
                          onClick={() => run(() => api(`/api/admin/vendors/${v.id}`, { method: "PATCH", body: { status: "approved" } }), `${v.storeName} approved`)}
                        >
                          Approve
                        </button>
                      )}
                      {v.status !== "rejected" && (
                        <button
                          className="btn-danger px-2.5 py-1 text-xs"
                          disabled={busy}
                          onClick={() => run(() => api(`/api/admin/vendors/${v.id}`, { method: "PATCH", body: { status: "rejected" } }), `${v.storeName} rejected`)}
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "products" && (
        <div className="card overflow-x-auto">
          <table className="table min-w-[640px]">
            <thead>
              <tr>
                <th>Product</th>
                <th>Vendor</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">{p.name}</td>
                  <td>
                    {p.vendorName}
                    {p.vendorStatus !== "approved" && <span className={`badge ml-1 ${STATUS_STYLES[p.vendorStatus]}`}>{p.vendorStatus}</span>}
                  </td>
                  <td>{p.categoryName ?? "–"}</td>
                  <td>{rupees(p.pricePaise)}</td>
                  <td>{p.stock ?? 0}</td>
                  <td>
                    <span className={`badge ${p.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                      {p.isActive ? "live" : "hidden"}
                    </span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <button
                        className="btn-secondary px-2.5 py-1 text-xs"
                        disabled={busy}
                        onClick={() => run(() => api(`/api/admin/products/${p.id}`, { method: "PATCH", body: { isActive: !p.isActive } }))}
                      >
                        {p.isActive ? "Hide" : "Show"}
                      </button>
                      <DeleteButton busy={busy} onConfirm={() => run(() => api(`/api/admin/products/${p.id}`, { method: "DELETE" }), "Product deleted")} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "categories" && (
        <div className="space-y-4">
          <form
            className="card flex items-end gap-3 p-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => api("/api/categories", { body: { name: newCategory } }), "Category added")) setNewCategory("");
            }}
          >
            <div className="flex-1">
              <label className="label" htmlFor="new-category">
                New category
              </label>
              <input id="new-category" className="input" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="e.g. Snacks" />
            </div>
            <button className="btn-primary" disabled={busy || newCategory.trim().length < 2}>
              Add
            </button>
          </form>
          <div className="card overflow-x-auto">
            <table className="table min-w-[640px]">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Products</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {renaming?.id === c.id ? (
                        <input className="input max-w-xs" value={renaming.name} onChange={(e) => setRenaming({ id: c.id, name: e.target.value })} aria-label="Category name" />
                      ) : (
                        <span className="font-medium">{c.name}</span>
                      )}
                    </td>
                    <td>{c.products}</td>
                    <td>
                      <div className="flex justify-end gap-2">
                        {renaming?.id === c.id ? (
                          <>
                            <button
                              className="btn-primary px-2.5 py-1 text-xs"
                              disabled={busy}
                              onClick={async () => {
                                if (await run(() => api(`/api/categories/${c.id}`, { method: "PATCH", body: { name: renaming.name } }))) setRenaming(null);
                              }}
                            >
                              Save
                            </button>
                            <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setRenaming(null)}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setRenaming({ id: c.id, name: c.name })}>
                              Rename
                            </button>
                            <DeleteButton busy={busy} onConfirm={() => run(() => api(`/api/categories/${c.id}`, { method: "DELETE" }), "Category deleted")} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "orders" && (
        <div className="space-y-4">
          {orders.map((o) => (
            <article key={o.id} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    Order #{o.id} · {o.customer} <span className="font-normal text-slate-500">({o.customerEmail})</span>
                  </p>
                  <p className="text-sm text-slate-500">
                    {dateTime(o.createdAt)}
                    {o.payment && ` · ${o.payment.method.toUpperCase()} ${o.payment.status}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`badge ${STATUS_STYLES[o.status]}`}>{o.status}</span>
                  <span className="font-bold">{rupees(o.totalPaise)}</span>
                </div>
              </div>
              <table className="table mt-3">
                <thead>
                  <tr>
                    <th>Vendor sub-order</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th>Subtotal</th>
                    <th>Commission</th>
                    <th>Vendor payout</th>
                  </tr>
                </thead>
                <tbody>
                  {o.vendorOrders.map((vo) => (
                    <tr key={vo.id}>
                      <td className="font-medium">
                        #{vo.id} {vo.vendor}
                      </td>
                      <td className="text-slate-600">{vo.items.join(", ")}</td>
                      <td>
                        <span className={`badge ${STATUS_STYLES[vo.status]}`}>{vo.status}</span>
                      </td>
                      <td>{rupees(vo.subtotalPaise)}</td>
                      <td>{vo.commissionPaise === null ? "–" : rupees(vo.commissionPaise)}</td>
                      <td>
                        {vo.payoutPaise === null ? "–" : rupees(vo.payoutPaise)}
                        {vo.commissionStatus === "settled" && <span className="badge ml-1 bg-emerald-100 text-emerald-800">settled</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          ))}
        </div>
      )}

      {tab === "settlements" && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            A vendor is paid only for delivered sub-orders. Payout = subtotal − marketplace commission.
          </p>
          <div className="card overflow-x-auto">
            <table className="table min-w-[640px]">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Payable now</th>
                  <th>Waiting for delivery</th>
                  <th>Already settled</th>
                  <th>Commission earned</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((s) => (
                  <tr key={s.vendorId}>
                    <td className="font-medium">{s.storeName}</td>
                    <td className="font-semibold">{rupees(s.payableNow)}</td>
                    <td>{rupees(s.pendingDelivery)}</td>
                    <td>{rupees(s.settled)}</td>
                    <td>{rupees(s.commissionEarned)}</td>
                    <td className="text-right">
                      <button
                        className="btn-primary px-2.5 py-1 text-xs"
                        disabled={busy || s.payableNow === 0}
                        onClick={() => run(() => api("/api/admin/settlements", { body: { vendorId: s.vendorId } }), `Settled ${rupees(s.payableNow)} to ${s.storeName}`)}
                      >
                        Mark as paid
                      </button>
                    </td>
                  </tr>
                ))}
                {!settlements.length && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Nothing to settle yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
