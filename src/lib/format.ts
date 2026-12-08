const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

/** 3450 paise -> "₹34.50"; whole rupees drop the decimals. */
export function rupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "–";
  const value = paise / 100;
  return Number.isInteger(value) ? inr.format(value).replace(/\.00$/, "") : inr.format(value);
}

export function timeAgo(iso: string | Date | null | undefined): string {
  if (!iso) return "never";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const sec = Math.round((Date.now() - date.getTime()) / 1000);
  if (sec < 60) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} h ago`;
  return `${Math.round(hr / 24)} d ago`;
}

export function dateTime(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

export const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  placed: "bg-amber-100 text-amber-800",
  accepted: "bg-sky-100 text-sky-800",
  processing: "bg-sky-100 text-sky-800",
  shipped: "bg-indigo-100 text-indigo-800",
  delivered: "bg-emerald-100 text-emerald-800",
  completed: "bg-emerald-100 text-emerald-800",
  approved: "bg-emerald-100 text-emerald-800",
  paid: "bg-emerald-100 text-emerald-800",
  settled: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-slate-200 text-slate-700",
  rejected: "bg-red-100 text-red-700",
  failed: "bg-red-100 text-red-700",
};
