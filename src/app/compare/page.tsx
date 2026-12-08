import type { Metadata } from "next";
import { CompareClient } from "./compare-client";

export const metadata: Metadata = { title: "Compare prices" };

export default function ComparePage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Task 1</p>
        <h1 className="text-3xl font-bold tracking-tight">Compare grocery prices</h1>
        <p className="mt-1 text-slate-600">
          Blinkit vs Zepto vs Swiggy Instamart: price, discount, stock and delivery time side by side.
        </p>
      </div>
      <CompareClient />
    </div>
  );
}
