import Link from "next/link";
import { rupees } from "@/lib/format";
import { AddToCartButton } from "./add-to-cart";

export type ShopProduct = {
  id: number;
  name: string;
  pricePaise: number;
  mrpPaise: number | null;
  imageUrl: string | null;
  stock: number | null;
  category: { name: string } | null;
  vendor: { storeName: string; city: string | null };
};

export function ProductCard({ p }: { p: ShopProduct }) {
  const stock = p.stock ?? 0;
  const off = p.mrpPaise && p.mrpPaise > p.pricePaise ? Math.round(((p.mrpPaise - p.pricePaise) / p.mrpPaise) * 100) : 0;
  return (
    <article className="card flex flex-col overflow-hidden">
      <Link href={`/shop/products/${p.id}`} className="block bg-slate-50 p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- local SVGs or vendor URLs */}
        <img src={p.imageUrl || "/img/shop/placeholder.svg"} alt={p.name} className="mx-auto aspect-square w-full max-w-48 rounded-xl object-cover" />
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-slate-500">
          {p.vendor.storeName}
          {p.category && <> · {p.category.name}</>}
        </p>
        <Link href={`/shop/products/${p.id}`} className="mt-1 font-semibold leading-snug hover:underline">
          {p.name}
        </Link>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-lg font-bold">{rupees(p.pricePaise)}</span>
          {off > 0 && (
            <>
              <span className="text-sm text-slate-400 line-through">{rupees(p.mrpPaise)}</span>
              <span className="text-xs font-semibold text-emerald-700">{off}% off</span>
            </>
          )}
        </div>
        <div className="mt-auto pt-3">
          <AddToCartButton
            product={{
              productId: p.id,
              name: p.name,
              pricePaise: p.pricePaise,
              imageUrl: p.imageUrl,
              vendorName: p.vendor.storeName,
              maxStock: stock,
            }}
          />
        </div>
      </div>
    </article>
  );
}
