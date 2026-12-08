"use client";

import { useState } from "react";
import { type CartLine, useCart } from "./cart";

export function AddToCartButton({
  product,
  withQuantity = false,
}: {
  product: Omit<CartLine, "quantity">;
  withQuantity?: boolean;
}) {
  const { add, lines } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const inCart = lines.find((l) => l.productId === product.productId)?.quantity ?? 0;

  if (product.maxStock <= 0) {
    return (
      <button className="btn-secondary w-full" disabled>
        Out of stock
      </button>
    );
  }
  const canAdd = inCart < product.maxStock;

  return (
    <div className="flex gap-2">
      {withQuantity && (
        <select className="input w-20" value={qty} onChange={(e) => setQty(Number(e.target.value))} aria-label="Quantity">
          {Array.from({ length: Math.min(10, product.maxStock) }, (_, i) => i + 1).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      )}
      <button
        className="btn-primary w-full"
        disabled={!canAdd}
        onClick={() => {
          add(product, qty);
          setAdded(true);
          setTimeout(() => setAdded(false), 1200);
        }}
      >
        {!canAdd ? "Max stock in cart" : added ? "Added ✓" : inCart ? `Add more (${inCart} in cart)` : "Add to cart"}
      </button>
    </div>
  );
}
