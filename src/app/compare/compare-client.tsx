"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { rupees, timeAgo } from "@/lib/format";
import type { CompareProduct } from "@/server/services/compare";

type Platform = { id: number; slug: string; name: string; color: string };
type SearchResponse = {
  items: CompareProduct[];
  platforms: Platform[];
  categories: string[];
  pipeline: { generatedAt: string; demoData: boolean };
};
type BasketResponse = {
  totals: { platform: { slug: string; name: string; color: string }; totalPaise: number; missing: string[]; complete: boolean }[];
  cheapest: string | null;
};

const SORTS = [
  ["relevance", "Name"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["discount", "Biggest discount"],
  ["savings", "Biggest price gap"],
] as const;

export function CompareClient() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [inStock, setInStock] = useState(false);
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<string>("relevance");
  const [category, setCategory] = useState("");
  const [data, setData] = useState<SearchResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [basketResult, setBasketResult] = useState<BasketResponse | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (debouncedQ) p.set("q", debouncedQ);
    if (platforms.length) p.set("platforms", platforms.join(","));
    if (inStock) p.set("inStock", "1");
    if (maxPrice) p.set("maxPrice", maxPrice);
    if (category) p.set("category", category);
    p.set("sort", sort);
    return p.toString();
  }, [debouncedQ, platforms, inStock, maxPrice, sort, category]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag for this request
    setLoading(true);
    api<SearchResponse>(`/api/compare/products?${query}`)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError("");
        }
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]);

  useEffect(() => {
    const items = Object.entries(basket).map(([slug, quantity]) => ({ slug, quantity }));
    if (!items.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear result when basket empties
      setBasketResult(null);
      return;
    }
    api<BasketResponse>("/api/compare/basket", { body: { items } }).then(setBasketResult).catch(() => {});
  }, [basket]);

  const basketCount = Object.values(basket).reduce((a, b) => a + b, 0);
  const allProducts = data?.items ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      {/* Filters */}
      <aside className="space-y-5">
        <div className="card space-y-4 p-4">
          <div>
            <label className="label" htmlFor="q">
              Search
            </label>
            <input
              id="q"
              className="input"
              placeholder="milk, atta, Tata…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div>
            <p className="label">Platforms</p>
            <div className="space-y-1.5">
              {data?.platforms.map((p) => (
                <label key={p.slug} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!platforms.length || platforms.includes(p.slug)}
                    onChange={() => {
                      // [] means "all platforms"; never allow zero selected.
                      const all = data.platforms.map((x) => x.slug);
                      const current = platforms.length ? platforms : all;
                      const next = current.includes(p.slug) ? current.filter((s) => s !== p.slug) : [...current, p.slug];
                      if (next.length) setPlatforms(next.length === all.length ? [] : next);
                    }}
                  />
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                  {p.name}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="category">
              Category
            </label>
            <select id="category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {data?.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="max">
              Max price (₹)
            </label>
            <input
              id="max"
              type="number"
              min={1}
              className="input"
              placeholder="Any"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
            Only show in-stock prices
          </label>
          <div>
            <label className="label" htmlFor="sort">
              Sort by
            </label>
            <select id="sort" className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Basket */}
        <div className="card p-4">
          <p className="font-semibold">Basket comparison</p>
          {!basketCount ? (
            <p className="mt-1 text-sm text-slate-500">Add items with “+ Basket” to see which app is cheapest for your whole list.</p>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              <ul className="space-y-1">
                {Object.entries(basket).map(([slug, qty]) => {
                  const product = allProducts.find((p) => p.slug === slug);
                  return (
                    <li key={slug} className="flex items-center justify-between gap-2">
                      <span className="truncate">{product?.name ?? slug}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        <button
                          className="h-6 w-6 rounded border border-slate-300"
                          aria-label="Remove one"
                          onClick={() =>
                            setBasket((b) => {
                              const next = { ...b, [slug]: b[slug] - 1 };
                              if (next[slug] <= 0) delete next[slug];
                              return next;
                            })
                          }
                        >
                          −
                        </button>
                        <span className="w-5 text-center">{qty}</span>
                        <button
                          className="h-6 w-6 rounded border border-slate-300"
                          aria-label="Add one"
                          onClick={() => setBasket((b) => ({ ...b, [slug]: b[slug] + 1 }))}
                        >
                          +
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {basketResult && (
                <ul className="space-y-1.5 border-t border-slate-100 pt-3">
                  {[...basketResult.totals]
                    .sort((a, b) => Number(b.complete) - Number(a.complete) || a.totalPaise - b.totalPaise)
                    .map((t) => (
                      <li
                        key={t.platform.slug}
                        className={`rounded-lg px-2 py-1.5 ${t.platform.slug === basketResult.cheapest ? "bg-brand-50 ring-1 ring-brand-500" : ""}`}
                      >
                        <div className="flex justify-between font-medium">
                          <span>{t.platform.name}</span>
                          <span>{t.complete ? rupees(t.totalPaise) : "incomplete"}</span>
                        </div>
                        {!t.complete && <p className="text-xs text-red-600">Missing: {t.missing.join(", ")}</p>}
                        {t.platform.slug === basketResult.cheapest && <p className="text-xs text-brand-700">Cheapest for this basket</p>}
                      </li>
                    ))}
                </ul>
              )}
              <button className="text-xs text-slate-500 underline" onClick={() => setBasket({})}>
                Clear basket
              </button>
            </div>
          )}
        </div>

        <p className="text-xs text-slate-500">
          {data?.pipeline.demoData && "Demo data from recorded fixtures, not live prices. "}
          Prices last refreshed {timeAgo(data?.pipeline.generatedAt)}.{" "}
          <Link className="underline" href="/compare/pipeline">
            How the data is collected
          </Link>
        </p>
      </aside>

      {/* Results */}
      <section>
        <div className="mb-3 flex items-center justify-between text-sm text-slate-600">
          <span>{loading ? "Searching…" : `${allProducts.length} product${allProducts.length === 1 ? "" : "s"}`}</span>
        </div>
        {error && <p className="card p-4 text-red-700">{error}</p>}
        {!loading && !error && !allProducts.length && (
          <p className="card p-8 text-center text-slate-500">No products match these filters.</p>
        )}
        {/* Each card is a grid: on phones the image and title share the first row and the price table spans the full card width. */}
        <div className="grid gap-4 xl:grid-cols-2 min-[1700px]:grid-cols-3">
          {allProducts.map((p) => (
            <article key={p.slug} className="card grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 p-4 sm:gap-x-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- small local images */}
              <img src={p.imageUrl ?? ""} alt={p.name} className="h-16 w-16 rounded-xl border border-slate-100 object-cover sm:row-span-3 sm:h-24 sm:w-24" />
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold leading-tight">
                    {p.brand !== "Fresh" && `${p.brand} `}
                    {p.name.replace(new RegExp(`^${p.brand}\\s*`, "i"), "")}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {p.quantity} · {p.category}
                  </p>
                </div>
                <button
                  className="btn-secondary shrink-0 px-2.5 py-1 text-xs"
                  onClick={() => setBasket((b) => ({ ...b, [p.slug]: (b[p.slug] ?? 0) + 1 }))}
                >
                  + Basket
                </button>
              </div>
              <table className="col-span-2 mt-3 w-full text-sm sm:col-span-1 sm:col-start-2">
                <tbody>
                  {p.prices.map((price) => (
                    <tr
                      key={price.platform.slug}
                      className={price.isLowest ? "bg-brand-50 font-semibold" : price.inStock ? "" : "text-slate-400"}
                    >
                      <td className="rounded-l-lg py-1 pl-2 whitespace-nowrap">
                        <a
                          href={price.sourceUrl ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          title={`Listed as: ${price.title}`}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: price.platform.color }} />
                          {price.platform.name}
                        </a>
                      </td>
                      <td className="py-1 text-right whitespace-nowrap">
                        {rupees(price.pricePaise)}
                        {price.mrpPaise && price.mrpPaise > price.pricePaise && (
                          <span className="ml-1 hidden text-xs font-normal text-slate-400 line-through min-[420px]:inline">{rupees(price.mrpPaise)}</span>
                        )}
                      </td>
                      <td className="py-1 pl-2 text-right text-xs whitespace-nowrap sm:w-16">
                        {price.discountPct > 0 && <span className="text-emerald-700">{price.discountPct}% off</span>}
                      </td>
                      <td className="rounded-r-lg py-1 pr-2 pl-2 text-right text-xs whitespace-nowrap sm:w-24">
                        {price.inStock ? (
                          <span className="text-slate-600">{price.etaMinutes ? `${price.etaMinutes} min` : "in stock"}</span>
                        ) : (
                          <span className="text-red-600">Out of stock</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="col-span-2 mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 sm:col-span-1 sm:col-start-2">
                <span>
                  {p.lowest ? (
                    <>
                      Lowest: <b className="text-brand-700">{rupees(p.lowest.pricePaise)}</b>
                      {p.savingsPaise > 0 && <> · save up to {rupees(p.savingsPaise)}</>}
                    </>
                  ) : (
                    "Not available anywhere right now"
                  )}
                </span>
                <span>Updated {timeAgo(p.lastUpdated)}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
