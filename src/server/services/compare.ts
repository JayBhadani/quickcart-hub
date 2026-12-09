import { asc, eq, ilike, max, or } from "drizzle-orm";
import pricesFile from "../../../data/prices.json";
import type { DB } from "../db";
import * as s from "../db/schema";
import { notFound } from "../errors";

type PricesFile = typeof pricesFile;

/**
 * Loads the pipeline output (data/prices.json) into platforms,
 * compare_products and product_prices. Upserts, so it is safe to re-run
 * after every pipeline refresh.
 */
export async function importPrices(db: DB, data: PricesFile = pricesFile) {
  await db.transaction(async (tx) => {
    const platformIds: Record<string, number> = {};
    for (const p of data.platforms) {
      const [row] = await tx
        .insert(s.platforms)
        .values({ slug: p.slug, name: p.name, color: p.color })
        .onConflictDoUpdate({ target: s.platforms.slug, set: { name: p.name, color: p.color } })
        .returning();
      platformIds[p.slug] = row.id;
    }

    for (const product of data.products) {
      const values = {
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        quantity: product.quantity,
        category: product.category,
        imageUrl: `/img/compare/${product.slug}.webp`,
      };
      const [cp] = await tx
        .insert(s.compareProducts)
        .values(values)
        .onConflictDoUpdate({ target: s.compareProducts.slug, set: values })
        .returning();

      // Replace this product's prices with the latest run.
      await tx.delete(s.productPrices).where(eq(s.productPrices.compareProductId, cp.id));
      if (product.prices.length) {
        await tx.insert(s.productPrices).values(
          product.prices.map((price) => ({
            compareProductId: cp.id,
            platformId: platformIds[price.platform],
            platformTitle: price.title,
            pricePaise: price.price_paise,
            mrpPaise: price.mrp_paise,
            inStock: price.in_stock,
            etaMinutes: price.eta_minutes,
            sourceUrl: price.source_url,
            matchScore: price.match_score,
            scrapedAt: new Date(price.scraped_at),
          })),
        );
      }
    }
  });
  return {
    generatedAt: data.generated_at,
    products: data.products.length,
    prices: data.products.reduce((n, p) => n + p.prices.length, 0),
  };
}

/**
 * Called once when the server starts: if the deployed data/prices.json is
 * newer than what the database holds (a scheduled refresh was committed),
 * load it. Keeps the scheduled pipeline and the database in step.
 */
export async function syncPricesIfNewer(db: DB) {
  const [row] = await db.select({ latest: max(s.productPrices.scrapedAt) }).from(s.productPrices);
  const fileTime = new Date(pricesFile.generated_at).getTime();
  if (!row?.latest || row.latest.getTime() < fileTime - 60_000) {
    await importPrices(db);
  }
}

export function pipelineInfo() {
  return {
    generatedAt: pricesFile.generated_at,
    demoData: pricesFile.demo_data,
    mode: pricesFile.mode,
    sources: pricesFile.sources,
    unmatched: pricesFile.unmatched,
  };
}

export type ComparePrice = {
  platform: { slug: string; name: string; color: string };
  title: string;
  pricePaise: number;
  mrpPaise: number | null;
  discountPct: number;
  inStock: boolean;
  etaMinutes: number | null;
  sourceUrl: string | null;
  matchScore: number | null;
  scrapedAt: string;
  isLowest: boolean;
};

export type CompareProduct = {
  id: number;
  slug: string;
  name: string;
  brand: string;
  quantity: string;
  category: string;
  imageUrl: string | null;
  prices: ComparePrice[];
  lowest: { platform: string; pricePaise: number } | null;
  savingsPaise: number;
  lastUpdated: string | null;
};

const discountPct = (price: number, mrp: number | null) =>
  mrp && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

async function loadProducts(db: DB, q: string, category?: string) {
  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const rows = await db.query.compareProducts.findMany({
    where: q
      ? or(
          ilike(s.compareProducts.name, pattern),
          ilike(s.compareProducts.brand, pattern),
          ilike(s.compareProducts.category, pattern),
        )
      : undefined,
    with: { prices: { with: { platform: true } } },
    orderBy: asc(s.compareProducts.name),
  });
  return category ? rows.filter((r) => r.category === category) : rows;
}

function shape(row: Awaited<ReturnType<typeof loadProducts>>[number], platformFilter: string[]): CompareProduct {
  const prices = row.prices
    .filter((p) => !platformFilter.length || platformFilter.includes(p.platform.slug))
    .map((p) => ({
      platform: { slug: p.platform.slug, name: p.platform.name, color: p.platform.color },
      title: p.platformTitle,
      pricePaise: p.pricePaise,
      mrpPaise: p.mrpPaise,
      discountPct: discountPct(p.pricePaise, p.mrpPaise),
      inStock: p.inStock,
      etaMinutes: p.etaMinutes,
      sourceUrl: p.sourceUrl,
      matchScore: p.matchScore,
      scrapedAt: p.scrapedAt.toISOString(),
      isLowest: false,
    }))
    .sort((a, b) => a.pricePaise - b.pricePaise);

  // "Lowest available" ignores out-of-stock rows: a price you cannot buy is not a deal.
  const available = prices.filter((p) => p.inStock);
  const lowest = available[0] ?? null;
  if (lowest) {
    for (const p of available) if (p.pricePaise === lowest.pricePaise) p.isLowest = true;
  }
  const savings = available.length > 1 ? available[available.length - 1].pricePaise - available[0].pricePaise : 0;
  const lastUpdated = prices.reduce<string | null>((max, p) => (!max || p.scrapedAt > max ? p.scrapedAt : max), null);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    quantity: row.quantity,
    category: row.category,
    imageUrl: row.imageUrl,
    prices,
    lowest: lowest ? { platform: lowest.platform.slug, pricePaise: lowest.pricePaise } : null,
    savingsPaise: savings,
    lastUpdated,
  };
}

export type CompareFilters = {
  q: string;
  platforms: string[];
  inStock: boolean;
  maxPrice?: number;
  sort: "relevance" | "price_asc" | "price_desc" | "discount" | "savings";
  category?: string;
};

export async function searchCompare(db: DB, f: CompareFilters) {
  const rows = await loadProducts(db, f.q, f.category);
  let items = rows.map((r) => shape(r, f.platforms));

  if (f.inStock) {
    items = items
      .map((p) => ({ ...p, prices: p.prices.filter((x) => x.inStock) }))
      .filter((p) => p.prices.length);
  }
  if (f.maxPrice) {
    const limit = f.maxPrice * 100;
    items = items.filter((p) => p.lowest && p.lowest.pricePaise <= limit);
  }
  items = items.filter((p) => p.prices.length);

  const bestPrice = (p: CompareProduct) => p.lowest?.pricePaise ?? Number.MAX_SAFE_INTEGER;
  const bestDiscount = (p: CompareProduct) => Math.max(0, ...p.prices.map((x) => x.discountPct));
  const sorters: Record<CompareFilters["sort"], (a: CompareProduct, b: CompareProduct) => number> = {
    relevance: () => 0,
    price_asc: (a, b) => bestPrice(a) - bestPrice(b),
    price_desc: (a, b) => bestPrice(b) - bestPrice(a),
    discount: (a, b) => bestDiscount(b) - bestDiscount(a),
    savings: (a, b) => b.savingsPaise - a.savingsPaise,
  };
  items.sort(sorters[f.sort]);

  const platforms = await db.select().from(s.platforms).orderBy(asc(s.platforms.name));
  const categories = [...new Set(rows.map((r) => r.category))].sort();
  return { items, platforms, categories, pipeline: pipelineInfo() };
}

export async function getCompareProduct(db: DB, slug: string) {
  const row = await db.query.compareProducts.findFirst({
    where: eq(s.compareProducts.slug, slug),
    with: { prices: { with: { platform: true } } },
  });
  if (!row) throw notFound("Product not found");
  return shape(row, []);
}

/**
 * Basket comparison: total cost of a whole shopping list on each platform.
 * A platform is only "complete" if it has every item in stock.
 */
export async function compareBasket(db: DB, items: { slug: string; quantity: number }[]) {
  const rows = await db.query.compareProducts.findMany({ with: { prices: { with: { platform: true } } } });
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const platforms = await db.select().from(s.platforms);

  const totals = platforms.map((platform) => {
    let total = 0;
    const missing: string[] = [];
    for (const item of items) {
      const product = bySlug.get(item.slug);
      const price = product?.prices.find((p) => p.platformId === platform.id && p.inStock);
      if (!product || !price) missing.push(product?.name ?? item.slug);
      else total += price.pricePaise * item.quantity;
    }
    return { platform: { slug: platform.slug, name: platform.name, color: platform.color }, totalPaise: total, missing, complete: missing.length === 0 };
  });

  const complete = totals.filter((t) => t.complete).sort((a, b) => a.totalPaise - b.totalPaise);
  return { totals, cheapest: complete[0]?.platform.slug ?? null };
}
