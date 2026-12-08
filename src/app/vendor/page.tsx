import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { listCategories } from "@/server/services/catalog";
import { listVendorOrders } from "@/server/services/orders";
import { listVendorProducts } from "@/server/services/vendor";
import { VendorDashboard } from "./vendor-dashboard";

export const metadata: Metadata = { title: "Vendor dashboard" };

export default async function VendorPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/vendor");
  if (user.role !== "vendor" || !user.vendor) redirect("/");

  if (user.vendor.status !== "approved") {
    return (
      <div className="card mx-auto max-w-xl p-8 text-center">
        <h1 className="text-2xl font-bold">{user.vendor.storeName}</h1>
        <p className="mt-3 text-slate-600">
          {user.vendor.status === "pending"
            ? "Your store is waiting for admin approval. You can add products as soon as it is approved."
            : "Your store registration was rejected. Please contact the marketplace admin."}
        </p>
        <span className={`badge mt-4 ${user.vendor.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`}>
          {user.vendor.status}
        </span>
      </div>
    );
  }

  const db = await getDb();
  const [products, orders, categories] = await Promise.all([
    listVendorProducts(db, user.vendor.id),
    listVendorOrders(db, user.vendor.id),
    listCategories(db),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Vendor dashboard</p>
        <h1 className="text-3xl font-bold tracking-tight">{user.vendor.storeName}</h1>
      </div>
      <VendorDashboard
        products={products}
        categories={categories}
        orders={orders.map((o) => ({
          id: o.id,
          orderId: o.order.id,
          status: o.status,
          subtotalPaise: o.subtotalPaise,
          createdAt: o.createdAt.toISOString(),
          customer: o.order.shippingName,
          phone: o.order.shippingPhone,
          address: o.order.shippingAddress,
          payment: o.order.payments[0] ?? null,
          commissionPaise: o.commission?.commissionPaise ?? null,
          payoutPaise: o.commission?.payoutPaise ?? null,
          commissionStatus: o.commission?.status ?? null,
          rateBps: o.commission?.rateBps ?? null,
          items: o.items.map((i) => ({ id: i.id, name: i.productName, quantity: i.quantity, lineTotalPaise: i.lineTotalPaise })),
        }))}
      />
    </div>
  );
}
