"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/cart";
import { api, ApiClientError, fieldErrors } from "@/lib/api";
import { rupees } from "@/lib/format";

type Props = { user: { name: string; role: string } | null };

export function CartClient({ user }: Props) {
  const cart = useCart();
  const router = useRouter();
  const [form, setForm] = useState({ shippingName: user?.name ?? "", shippingPhone: "", shippingAddress: "", paymentMethod: "upi" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (!cart.ready) return <p className="text-slate-500">Loading cart…</p>;
  if (!cart.lines.length) {
    return (
      <div className="card p-10 text-center">
        <p className="text-slate-600">Your cart is empty.</p>
        <Link href="/shop" className="btn-primary mt-4">
          Browse products
        </Link>
      </div>
    );
  }

  // Show the vendor-wise split before the customer pays.
  const byVendor = cart.lines.reduce<Record<string, typeof cart.lines>>((acc, l) => {
    (acc[l.vendorName] ??= []).push(l);
    return acc;
  }, {});

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      const order = await api<{ id: number }>("/api/orders", {
        body: { ...form, items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) },
      });
      cart.clear();
      router.push(`/shop/orders?placed=${order.id}`);
      router.refresh();
    } catch (err) {
      setErrors(fieldErrors(err));
      setMessage(
        err instanceof ApiClientError
          ? err.fields.length
            ? "Please fix the fields marked in red."
            : err.message
          : "Could not place the order",
      );
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="space-y-4">
        {Object.entries(byVendor).map(([vendor, lines]) => (
          <div key={vendor} className="card p-4">
            <p className="mb-2 text-sm font-semibold text-slate-600">
              Shipped by {vendor} · {rupees(lines.reduce((n, l) => n + l.pricePaise * l.quantity, 0))}
            </p>
            <ul className="divide-y divide-slate-100">
              {lines.map((l) => (
                <li key={l.productId} className="flex items-center gap-4 py-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local SVGs or vendor URLs */}
                  <img src={l.imageUrl || "/img/shop/placeholder.svg"} alt="" className="h-16 w-16 rounded-lg bg-slate-50" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/shop/products/${l.productId}`} className="font-medium hover:underline">
                      {l.name}
                    </Link>
                    <p className="text-sm text-slate-500">{rupees(l.pricePaise)} each</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button className="h-8 w-8 rounded-lg border border-slate-300" onClick={() => cart.setQuantity(l.productId, l.quantity - 1)} aria-label="Decrease">
                      −
                    </button>
                    <span className="w-8 text-center">{l.quantity}</span>
                    <button
                      className="h-8 w-8 rounded-lg border border-slate-300 disabled:opacity-40"
                      disabled={l.quantity >= l.maxStock}
                      onClick={() => cart.setQuantity(l.productId, l.quantity + 1)}
                      aria-label="Increase"
                    >
                      +
                    </button>
                  </div>
                  <p className="w-20 text-right font-semibold">{rupees(l.pricePaise * l.quantity)}</p>
                  <button className="text-sm text-slate-400 hover:text-red-600" onClick={() => cart.remove(l.productId)} aria-label={`Remove ${l.name}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {Object.keys(byVendor).length > 1 && (
          <p className="text-sm text-slate-500">
            Your cart has items from {Object.keys(byVendor).length} vendors. You pay once; each vendor gets its own
            sub-order and ships separately.
          </p>
        )}
      </section>

      <aside className="card h-fit p-5">
        <div className="flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{rupees(cart.totalPaise)}</span>
        </div>
        <p className="text-xs text-slate-500">Free delivery. Prices are re-checked at checkout.</p>

        {!user ? (
          <div className="mt-5 space-y-2">
            <p className="text-sm text-slate-600">Log in as a customer to check out.</p>
            <Link href="/login?next=/shop/cart" className="btn-primary w-full">
              Log in to checkout
            </Link>
          </div>
        ) : user.role !== "customer" ? (
          <p className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            You are logged in as a {user.role}. Log in with a customer account to place orders.
          </p>
        ) : (
          <form className="mt-5 space-y-3" onSubmit={checkout} noValidate>
            {[
              ["shippingName", "Full name", "text"],
              ["shippingPhone", "Mobile number", "tel"],
            ].map(([key, label, type]) => (
              <div key={key}>
                <label className="label" htmlFor={key}>
                  {label}
                </label>
                <input
                  id={key}
                  type={type}
                  className="input"
                  value={form[key as keyof typeof form]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
                {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
              </div>
            ))}
            <div>
              <label className="label" htmlFor="shippingAddress">
                Delivery address
              </label>
              <textarea
                id="shippingAddress"
                rows={3}
                className="input"
                value={form.shippingAddress}
                onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })}
              />
              {errors.shippingAddress && <p className="mt-1 text-xs text-red-600">{errors.shippingAddress}</p>}
            </div>
            <fieldset>
              <legend className="label">Payment</legend>
              <div className="space-y-1.5 text-sm">
                {[
                  ["upi", "UPI (mock gateway)"],
                  ["card", "Card (mock gateway)"],
                  ["cod", "Cash on delivery"],
                ].map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="payment"
                      value={value}
                      checked={form.paymentMethod === value}
                      onChange={() => setForm({ ...form, paymentMethod: value })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {message && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Placing order…" : `Place order · ${rupees(cart.totalPaise)}`}
            </button>
            <p className="text-xs text-slate-500">Demo only: no real payment is taken.</p>
          </form>
        )}
      </aside>
    </div>
  );
}
