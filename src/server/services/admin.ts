import { and, asc, count, desc, eq, inArray, sql, sum } from "drizzle-orm";
import type { DB } from "../db";
import * as s from "../db/schema";
import { conflict, notFound } from "../errors";
import { slugify } from "./catalog";

export async function listVendors(db: DB) {
  return db
    .select({
      id: s.vendors.id,
      storeName: s.vendors.storeName,
      slug: s.vendors.slug,
      city: s.vendors.city,
      phone: s.vendors.phone,
      status: s.vendors.status,
      commissionBps: s.vendors.commissionBps,
      createdAt: s.vendors.createdAt,
      ownerName: s.users.name,
      ownerEmail: s.users.email,
      productCount: sql<number>`(select count(*)::int from ${s.products} where ${s.products.vendorId} = ${s.vendors.id})`,
    })
    .from(s.vendors)
    .innerJoin(s.users, eq(s.vendors.userId, s.users.id))
    .orderBy(asc(s.vendors.status), desc(s.vendors.createdAt));
}

export async function decideVendor(
  db: DB,
  vendorId: number,
  status: "approved" | "rejected",
  commissionBps?: number,
) {
  const [row] = await db
    .update(s.vendors)
    .set({ status, ...(commissionBps !== undefined ? { commissionBps } : {}) })
    .where(eq(s.vendors.id, vendorId))
    .returning();
  if (!row) throw notFound("Vendor not found");
  return row;
}

export async function listAllProducts(db: DB) {
  return db
    .select({
      id: s.products.id,
      name: s.products.name,
      pricePaise: s.products.pricePaise,
      isActive: s.products.isActive,
      imageUrl: s.products.imageUrl,
      stock: s.inventory.quantity,
      categoryName: s.categories.name,
      vendorName: s.vendors.storeName,
      vendorStatus: s.vendors.status,
    })
    .from(s.products)
    .innerJoin(s.vendors, eq(s.products.vendorId, s.vendors.id))
    .leftJoin(s.categories, eq(s.products.categoryId, s.categories.id))
    .leftJoin(s.inventory, eq(s.inventory.productId, s.products.id))
    .orderBy(asc(s.vendors.storeName), asc(s.products.name));
}

export async function setProductActive(db: DB, productId: number, isActive: boolean) {
  const [row] = await db
    .update(s.products)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(s.products.id, productId))
    .returning();
  if (!row) throw notFound("Product not found");
  return row;
}

export async function deleteProduct(db: DB, productId: number) {
  const rows = await db.delete(s.products).where(eq(s.products.id, productId)).returning({ id: s.products.id });
  if (!rows.length) throw notFound("Product not found");
  return rows[0];
}

export async function listCategoriesWithCounts(db: DB) {
  return db
    .select({
      id: s.categories.id,
      name: s.categories.name,
      slug: s.categories.slug,
      products: count(s.products.id),
    })
    .from(s.categories)
    .leftJoin(s.products, eq(s.products.categoryId, s.categories.id))
    .groupBy(s.categories.id)
    .orderBy(asc(s.categories.name));
}

export async function createCategory(db: DB, name: string) {
  const slug = slugify(name);
  const existing = await db.select().from(s.categories).where(eq(s.categories.slug, slug));
  if (existing.length) throw conflict("A category with this name already exists");
  const [row] = await db.insert(s.categories).values({ name, slug }).returning();
  return row;
}

export async function renameCategory(db: DB, id: number, name: string) {
  const [row] = await db
    .update(s.categories)
    .set({ name, slug: slugify(name) })
    .where(eq(s.categories.id, id))
    .returning();
  if (!row) throw notFound("Category not found");
  return row;
}

export async function deleteCategory(db: DB, id: number) {
  const rows = await db.delete(s.categories).where(eq(s.categories.id, id)).returning();
  if (!rows.length) throw notFound("Category not found");
  return rows[0];
}

export async function listAllOrders(db: DB) {
  return db.query.orders.findMany({
    orderBy: desc(s.orders.createdAt),
    with: {
      customer: { columns: { name: true, email: true } },
      payments: true,
      vendorOrders: { with: { vendor: { columns: { storeName: true } }, commission: true, items: true } },
    },
  });
}

/**
 * Settlement report per vendor. Only delivered sub-orders are payable;
 * anything not yet delivered could still be cancelled or returned.
 */
export async function settlementSummary(db: DB) {
  const rows = await db
    .select({
      vendorId: s.vendors.id,
      storeName: s.vendors.storeName,
      status: s.commissions.status,
      orderStatus: s.vendorOrders.status,
      orders: count(s.commissions.id),
      gross: sum(s.vendorOrders.subtotalPaise).mapWith(Number),
      commission: sum(s.commissions.commissionPaise).mapWith(Number),
      payout: sum(s.commissions.payoutPaise).mapWith(Number),
    })
    .from(s.commissions)
    .innerJoin(s.vendorOrders, eq(s.commissions.vendorOrderId, s.vendorOrders.id))
    .innerJoin(s.vendors, eq(s.commissions.vendorId, s.vendors.id))
    .groupBy(s.vendors.id, s.vendors.storeName, s.commissions.status, s.vendorOrders.status);

  const byVendor = new Map<
    number,
    { vendorId: number; storeName: string; payableNow: number; commissionEarned: number; pendingDelivery: number; settled: number }
  >();
  for (const r of rows) {
    const v = byVendor.get(r.vendorId) ?? {
      vendorId: r.vendorId,
      storeName: r.storeName,
      payableNow: 0,
      commissionEarned: 0,
      pendingDelivery: 0,
      settled: 0,
    };
    if (r.status === "settled") v.settled += r.payout;
    else if (r.orderStatus === "delivered") v.payableNow += r.payout;
    else v.pendingDelivery += r.payout;
    if (r.orderStatus === "delivered") v.commissionEarned += r.commission;
    byVendor.set(r.vendorId, v);
  }
  return [...byVendor.values()].sort((a, b) => a.storeName.localeCompare(b.storeName));
}

export async function settleVendor(db: DB, vendorId: number) {
  return db.transaction(async (tx) => {
    const payable = await tx
      .select({ id: s.commissions.id, payout: s.commissions.payoutPaise })
      .from(s.commissions)
      .innerJoin(s.vendorOrders, eq(s.commissions.vendorOrderId, s.vendorOrders.id))
      .where(
        and(
          eq(s.commissions.vendorId, vendorId),
          eq(s.commissions.status, "pending"),
          eq(s.vendorOrders.status, "delivered"),
        ),
      );
    if (!payable.length) throw conflict("Nothing to settle for this vendor yet");
    await tx
      .update(s.commissions)
      .set({ status: "settled", settledAt: new Date() })
      .where(inArray(s.commissions.id, payable.map((p) => p.id)));
    return { settledOrders: payable.length, paidOutPaise: payable.reduce((n, p) => n + p.payout, 0) };
  });
}

export async function dashboardStats(db: DB) {
  const [[orders], [gmv], [vendors], [pending], [products]] = await Promise.all([
    db.select({ n: count() }).from(s.orders),
    db.select({ n: sum(s.orders.totalPaise).mapWith(Number) }).from(s.orders).where(sql`${s.orders.status} <> 'cancelled'`),
    db.select({ n: count() }).from(s.vendors).where(eq(s.vendors.status, "approved")),
    db.select({ n: count() }).from(s.vendors).where(eq(s.vendors.status, "pending")),
    db.select({ n: count() }).from(s.products),
  ]);
  return { orders: orders.n, gmvPaise: gmv.n ?? 0, approvedVendors: vendors.n, pendingVendors: pending.n, products: products.n };
}
