import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getDb } from "@/server/db";
import {
  dashboardStats,
  listAllOrders,
  listAllProducts,
  listCategoriesWithCounts,
  listVendors,
  settlementSummary,
} from "@/server/services/admin";
import { AdminDashboard } from "./admin-dashboard";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "admin") redirect("/");

  const db = await getDb();
  const [stats, vendors, products, categories, orders, settlements] = await Promise.all([
    dashboardStats(db),
    listVendors(db),
    listAllProducts(db),
    listCategoriesWithCounts(db),
    listAllOrders(db),
    settlementSummary(db),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Admin</p>
        <h1 className="text-3xl font-bold tracking-tight">Marketplace control panel</h1>
      </div>
      <AdminDashboard
        stats={stats}
        vendors={vendors.map((v) => ({ ...v, createdAt: v.createdAt.toISOString() }))}
        products={products}
        categories={categories}
        settlements={settlements}
        orders={orders.map((o) => ({
          id: o.id,
          status: o.status,
          totalPaise: o.totalPaise,
          createdAt: o.createdAt.toISOString(),
          customer: o.customer.name,
          customerEmail: o.customer.email,
          payment: o.payments[0] ? { method: o.payments[0].method, status: o.payments[0].status } : null,
          vendorOrders: o.vendorOrders.map((vo) => ({
            id: vo.id,
            vendor: vo.vendor.storeName,
            status: vo.status,
            subtotalPaise: vo.subtotalPaise,
            commissionPaise: vo.commission?.commissionPaise ?? null,
            payoutPaise: vo.commission?.payoutPaise ?? null,
            commissionStatus: vo.commission?.status ?? null,
            items: vo.items.map((i) => `${i.productName} × ${i.quantity}`),
          })),
        }))}
      />
    </div>
  );
}
