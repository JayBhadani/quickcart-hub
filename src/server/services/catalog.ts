import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import type { DB } from "../db";
import * as s from "../db/schema";
import { notFound } from "../errors";

export const PAGE_SIZE = 12;

const publicColumns = {
  id: s.products.id,
  name: s.products.name,
  description: s.products.description,
  pricePaise: s.products.pricePaise,
  mrpPaise: s.products.mrpPaise,
  imageUrl: s.products.imageUrl,
  stock: s.inventory.quantity,
  category: { id: s.categories.id, name: s.categories.name, slug: s.categories.slug },
  vendor: { id: s.vendors.id, storeName: s.vendors.storeName, slug: s.vendors.slug, city: s.vendors.city },
};

/** Storefront listing: only active products of approved vendors. */
export async function listPublicProducts(
  db: DB,
  f: { q?: string; category?: string; vendor?: string; sort: "newest" | "price_asc" | "price_desc" | "name"; page: number },
) {
  const where: SQL[] = [eq(s.products.isActive, true), eq(s.vendors.status, "approved")];
  if (f.q) {
    const pattern = `%${f.q.replace(/[%_]/g, "")}%`;
    where.push(or(ilike(s.products.name, pattern), ilike(s.products.description, pattern))!);
  }
  if (f.category) where.push(eq(s.categories.slug, f.category));
  if (f.vendor) where.push(eq(s.vendors.slug, f.vendor));

  const order = {
    newest: desc(s.products.createdAt),
    price_asc: asc(s.products.pricePaise),
    price_desc: desc(s.products.pricePaise),
    name: asc(s.products.name),
  }[f.sort];

  const base = () =>
    db
      .select(publicColumns)
      .from(s.products)
      .innerJoin(s.vendors, eq(s.products.vendorId, s.vendors.id))
      .leftJoin(s.categories, eq(s.products.categoryId, s.categories.id))
      .leftJoin(s.inventory, eq(s.inventory.productId, s.products.id))
      .where(and(...where));

  const [items, [{ total }]] = await Promise.all([
    base()
      .orderBy(order, asc(s.products.id))
      .limit(PAGE_SIZE)
      .offset((f.page - 1) * PAGE_SIZE),
    db
      .select({ total: count() })
      .from(s.products)
      .innerJoin(s.vendors, eq(s.products.vendorId, s.vendors.id))
      .leftJoin(s.categories, eq(s.products.categoryId, s.categories.id))
      .where(and(...where)),
  ]);
  return { items, total, page: f.page, pageSize: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getPublicProduct(db: DB, id: number) {
  const [row] = await db
    .select(publicColumns)
    .from(s.products)
    .innerJoin(s.vendors, eq(s.products.vendorId, s.vendors.id))
    .leftJoin(s.categories, eq(s.products.categoryId, s.categories.id))
    .leftJoin(s.inventory, eq(s.inventory.productId, s.products.id))
    .where(and(eq(s.products.id, id), eq(s.products.isActive, true), eq(s.vendors.status, "approved")));
  if (!row) throw notFound("Product not found");
  return row;
}

export async function listCategories(db: DB) {
  return db.select().from(s.categories).orderBy(asc(s.categories.name));
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}
