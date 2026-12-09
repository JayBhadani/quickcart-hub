import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { getDb } from "@/server/db";
import { listCategories, listPublicProducts } from "@/server/services/catalog";
import { shopQuerySchema } from "@/server/validation";

export const metadata: Metadata = { title: "Marketplace" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ShopPage({ searchParams }: Props) {
  const raw = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  );
  const parsed = shopQuerySchema.safeParse(raw);
  const filters = parsed.success ? parsed.data : shopQuerySchema.parse({});
  const db = await getDb();
  const [result, categories] = await Promise.all([listPublicProducts(db, filters), listCategories(db)]);

  const link = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: filters.q, category: filters.category, sort: filters.sort, page: filters.page, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    const qs = p.toString();
    return qs ? `/shop?${qs}` : "/shop";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Task 2</p>
          <h1 className="text-3xl font-bold tracking-tight">Marketplace</h1>
          <p className="mt-1 text-slate-600">Products from local vendors. One cart, many sellers.</p>
        </div>
        <Link href="/register?role=vendor" className="text-sm font-semibold text-brand-700 hover:underline">
          Sell on QuickCart →
        </Link>
      </div>

      {/* Plain GET form: filters live in the URL, so they work without JavaScript and can be shared. */}
      <form className="card flex flex-wrap items-end gap-3 p-4" action="/shop">
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="q">
            Search
          </label>
          <input id="q" name="q" className="input" defaultValue={filters.q} placeholder="ghee, bottle, soap…" />
        </div>
        <div>
          <label className="label" htmlFor="category">
            Category
          </label>
          <select id="category" name="category" className="input" defaultValue={filters.category ?? ""}>
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="sort">
            Sort
          </label>
          <select id="sort" name="sort" className="input" defaultValue={filters.sort}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="name">Name</option>
          </select>
        </div>
        <button className="btn-primary">Apply</button>
        {(filters.q || filters.category) && (
          <Link href="/shop" className="btn-secondary">
            Clear
          </Link>
        )}
      </form>

      <div className="flex flex-wrap gap-2">
        <Link
          href={link({ category: undefined, page: 1 })}
          className={`badge px-3 py-1 ${!filters.category ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}
        >
          All
        </Link>
        {categories.map((c) => (
          <Link
            key={c.id}
            href={link({ category: c.slug, page: 1 })}
            className={`badge px-3 py-1 ${filters.category === c.slug ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      <p className="text-sm text-slate-600">
        {result.total} product{result.total === 1 ? "" : "s"}
      </p>
      {result.items.length ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {result.items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <p className="card p-8 text-center text-slate-500">No products found.</p>
      )}

      {result.pages > 1 && (
        <nav className="flex justify-center gap-2">
          {Array.from({ length: result.pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={link({ page: n })}
              className={n === result.page ? "btn-primary" : "btn-secondary"}
            >
              {n}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
