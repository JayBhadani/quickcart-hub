import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCartButton } from "@/components/add-to-cart";
import { rupees } from "@/lib/format";
import { getDb } from "@/server/db";
import { ApiError } from "@/server/errors";
import { getPublicProduct } from "@/server/services/catalog";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return {};
  const product = await getPublicProduct(await getDb(), id).catch(() => null);
  return product ? { title: product.name, description: product.description } : {};
}

export default async function ProductPage({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const product = await getPublicProduct(await getDb(), id).catch((err) => {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  });
  const stock = product.stock ?? 0;
  const off =
    product.mrpPaise && product.mrpPaise > product.pricePaise
      ? Math.round(((product.mrpPaise - product.pricePaise) / product.mrpPaise) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <Link href="/shop" className="text-sm text-brand-700 hover:underline">
        ← Back to marketplace
      </Link>
      <div className="card grid gap-8 p-6 md:grid-cols-2">
        <div className="rounded-2xl bg-slate-50 p-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- local SVGs or vendor URLs */}
          <img src={product.imageUrl || "/img/shop/placeholder.svg"} alt={product.name} className="mx-auto w-full max-w-sm rounded-xl" />
        </div>
        <div className="space-y-4">
          <div>
            <p className="text-sm text-slate-500">{product.category?.name}</p>
            <h1 className="text-3xl font-bold tracking-tight">{product.name}</h1>
            <p className="mt-1 text-sm text-slate-600">
              Sold by <b>{product.vendor.storeName}</b>
              {product.vendor.city && `, ${product.vendor.city}`}
            </p>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold">{rupees(product.pricePaise)}</span>
            {off > 0 && (
              <>
                <span className="text-lg text-slate-400 line-through">{rupees(product.mrpPaise)}</span>
                <span className="badge bg-emerald-100 text-emerald-800">{off}% off</span>
              </>
            )}
          </div>
          <p className={`text-sm font-medium ${stock > 0 ? (stock < 10 ? "text-amber-700" : "text-emerald-700") : "text-red-600"}`}>
            {stock > 0 ? (stock < 10 ? `Only ${stock} left` : "In stock") : "Out of stock"}
          </p>
          <p className="text-slate-700">{product.description}</p>
          <div className="max-w-sm">
            <AddToCartButton
              withQuantity
              product={{
                productId: product.id,
                name: product.name,
                pricePaise: product.pricePaise,
                imageUrl: product.imageUrl,
                vendorName: product.vendor.storeName,
                maxStock: stock,
              }}
            />
          </div>
          <Link href="/shop/cart" className="inline-block text-sm font-semibold text-brand-700 hover:underline">
            Go to cart →
          </Link>
        </div>
      </div>
    </div>
  );
}
