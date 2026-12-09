"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiClientError, fieldErrors } from "@/lib/api";
import { dateTime, rupees, STATUS_STYLES } from "@/lib/format";

type Product = {
  id: number;
  name: string;
  description: string;
  pricePaise: number;
  mrpPaise: number | null;
  imageUrl: string | null;
  isActive: boolean;
  categoryId: number | null;
  categoryName: string | null;
  stock: number | null;
};
type Category = { id: number; name: string };
type VendorOrder = {
  id: number;
  orderId: number;
  status: string;
  subtotalPaise: number;
  createdAt: string;
  customer: string;
  phone: string;
  address: string;
  payment: { method: string; status: string } | null;
  commissionPaise: number | null;
  payoutPaise: number | null;
  commissionStatus: string | null;
  rateBps: number | null;
  items: { id: number; name: string; quantity: number; lineTotalPaise: number }[];
};

const NEXT: Record<string, { status: string; label: string; danger?: boolean }[]> = {
  pending: [
    { status: "accepted", label: "Accept" },
    { status: "cancelled", label: "Cancel", danger: true },
  ],
  accepted: [
    { status: "shipped", label: "Mark shipped" },
    { status: "cancelled", label: "Cancel", danger: true },
  ],
  shipped: [{ status: "delivered", label: "Mark delivered" }],
};

const EMPTY = { name: "", description: "", categoryId: "", price: "", mrp: "", stock: "", imageUrl: "" };

export function VendorDashboard({ products, categories, orders }: { products: Product[]; categories: Category[]; orders: VendorOrder[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const openOrders = orders.filter((o) => !["delivered", "cancelled"].includes(o.status)).length;
  const earned = orders.filter((o) => o.status === "delivered").reduce((n, o) => n + (o.payoutPaise ?? 0), 0);

  function startEdit(p?: Product) {
    setErrors({});
    setMessage("");
    setEditing(p ? p.id : "new");
    setForm(
      p
        ? {
            name: p.name,
            description: p.description,
            categoryId: String(p.categoryId ?? ""),
            price: String(p.pricePaise / 100),
            mrp: p.mrpPaise ? String(p.mrpPaise / 100) : "",
            stock: String(p.stock ?? 0),
            imageUrl: p.imageUrl ?? "",
          }
        : EMPTY,
    );
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      router.refresh();
      return true;
    } catch (err) {
      setErrors(fieldErrors(err));
      setMessage(
        err instanceof ApiClientError
          ? err.fields.length
            ? "Please fix the fields marked in red."
            : err.message
          : "Something went wrong",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const body = {
      name: form.name,
      description: form.description,
      categoryId: form.categoryId,
      price: form.price,
      ...(form.mrp ? { mrp: form.mrp } : {}),
      stock: form.stock,
      imageUrl: form.imageUrl,
    };
    const ok = await run(() =>
      editing === "new"
        ? api("/api/vendor/products", { body })
        : api(`/api/vendor/products/${editing}`, { method: "PATCH", body }),
    );
    if (ok) setEditing(null);
  }

  const input = (key: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`f-${key}`}>
        {label}
      </label>
      <input id={`f-${key}`} className="input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
      {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Products", String(products.length)],
          ["Open orders", String(openOrders)],
          ["Earned on delivered orders", rupees(earned)],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        {(["products", "orders"] as const).map((t) => (
          <button key={t} className={tab === t ? "btn-primary" : "btn-secondary"} onClick={() => setTab(t)}>
            {t === "products" ? `Products (${products.length})` : `Orders (${orders.length})`}
          </button>
        ))}
      </div>

      {message && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}

      {tab === "products" && (
        <section className="space-y-4">
          {editing === null ? (
            <button className="btn-primary" onClick={() => startEdit()}>
              + Add product
            </button>
          ) : (
            <form className="card grid gap-4 p-5 md:grid-cols-2" onSubmit={save} noValidate>
              <h2 className="text-lg font-bold md:col-span-2">{editing === "new" ? "Add product" : "Edit product"}</h2>
              {input("name", "Product name")}
              <div>
                <label className="label" htmlFor="f-categoryId">
                  Category
                </label>
                <select id="f-categoryId" className="input" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                  <option value="">Select…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {errors.categoryId && <p className="mt-1 text-xs text-red-600">{errors.categoryId}</p>}
              </div>
              {input("price", "Selling price (₹)", { type: "number", min: 1, step: "0.01" })}
              {input("mrp", "MRP (₹, optional)", { type: "number", min: 1, step: "0.01" })}
              {input("stock", "Stock quantity", { type: "number", min: 0 })}
              {input("imageUrl", "Image URL (optional, https://)")}
              <div className="md:col-span-2">
                <label className="label" htmlFor="f-description">
                  Description
                </label>
                <textarea id="f-description" rows={3} className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="flex gap-2 md:col-span-2">
                <button className="btn-primary" disabled={busy}>
                  {busy ? "Saving…" : "Save product"}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="card overflow-x-auto">
            <table className="table min-w-[640px]">
              <thead>
                <tr>
                  <th>Product</th>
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
                    <td>
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local SVGs or vendor URLs */}
                        <img src={p.imageUrl || "/img/shop/placeholder.svg"} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-slate-50 object-cover" />
                        <span className="font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td>{p.categoryName ?? "–"}</td>
                    <td>
                      {rupees(p.pricePaise)}
                      {p.mrpPaise && <span className="ml-1 text-xs text-slate-400 line-through">{rupees(p.mrpPaise)}</span>}
                    </td>
                    <td className={(p.stock ?? 0) === 0 ? "font-semibold text-red-600" : ""}>{p.stock ?? 0}</td>
                    <td>
                      <span className={`badge ${p.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                        {p.isActive ? "live" : "hidden"}
                      </span>
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => startEdit(p)}>
                          Edit
                        </button>
                        <button
                          className="btn-secondary px-2.5 py-1 text-xs"
                          disabled={busy}
                          onClick={() => run(() => api(`/api/vendor/products/${p.id}`, { method: "PATCH", body: { isActive: !p.isActive } }))}
                        >
                          {p.isActive ? "Hide" : "Show"}
                        </button>
                        <DeleteButton busy={busy} onConfirm={() => run(() => api(`/api/vendor/products/${p.id}`, { method: "DELETE" }))} />
                      </div>
                    </td>
                  </tr>
                ))}
                {!products.length && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No products yet. Add your first one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "orders" && (
        <section className="space-y-4">
          {!orders.length && <p className="card p-8 text-center text-slate-500">No orders yet.</p>}
          {orders.map((o) => (
            <article key={o.id} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    Sub-order #{o.id} <span className="font-normal text-slate-500">(customer order #{o.orderId})</span>
                  </p>
                  <p className="text-sm text-slate-500">{dateTime(o.createdAt)}</p>
                </div>
                <span className={`badge ${STATUS_STYLES[o.status]}`}>{o.status}</span>
              </div>
              <div className="mt-3 grid gap-4 text-sm md:grid-cols-3">
                <div>
                  <p className="font-medium">Items</p>
                  <ul className="mt-1 space-y-0.5 text-slate-600">
                    {o.items.map((i) => (
                      <li key={i.id}>
                        {i.name} × {i.quantity} · {rupees(i.lineTotalPaise)}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium">Ship to</p>
                  <p className="mt-1 text-slate-600">
                    {o.customer} · {o.phone}
                    <br />
                    {o.address}
                  </p>
                  {o.payment && (
                    <p className="mt-1 text-xs text-slate-500">
                      {o.payment.method.toUpperCase()} · {o.payment.status}
                    </p>
                  )}
                </div>
                <div>
                  <p className="font-medium">Money</p>
                  <dl className="mt-1 space-y-0.5 text-slate-600">
                    <div className="flex justify-between">
                      <dt>Subtotal</dt>
                      <dd>{rupees(o.subtotalPaise)}</dd>
                    </div>
                    {o.commissionPaise !== null && (
                      <>
                        <div className="flex justify-between">
                          <dt>Commission ({(o.rateBps ?? 0) / 100}%)</dt>
                          <dd>− {rupees(o.commissionPaise)}</dd>
                        </div>
                        <div className="flex justify-between font-semibold text-slate-900">
                          <dt>Your payout</dt>
                          <dd>{rupees(o.payoutPaise)}</dd>
                        </div>
                        <p className="text-xs">Settlement: {o.commissionStatus}</p>
                      </>
                    )}
                  </dl>
                </div>
              </div>
              {NEXT[o.status] && (
                <div className="mt-4 flex gap-2">
                  {NEXT[o.status].map((a) => (
                    <button
                      key={a.status}
                      className={a.danger ? "btn-danger" : "btn-primary"}
                      disabled={busy}
                      onClick={() => run(() => api(`/api/vendor/orders/${o.id}`, { method: "PATCH", body: { status: a.status } }))}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

/** Two-step delete without a browser confirm() dialog. */
export function DeleteButton({ onConfirm, busy }: { onConfirm: () => void; busy: boolean }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button className="btn-danger px-2.5 py-1 text-xs" onClick={() => setArmed(true)}>
        Delete
      </button>
    );
  }
  return (
    <>
      <button className="btn bg-red-600 px-2.5 py-1 text-xs text-white hover:bg-red-700" disabled={busy} onClick={onConfirm}>
        Confirm
      </button>
      <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setArmed(false)}>
        Keep
      </button>
    </>
  );
}
