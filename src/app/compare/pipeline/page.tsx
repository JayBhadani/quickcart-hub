import type { Metadata } from "next";
import Link from "next/link";
import { dateTime } from "@/lib/format";
import { pipelineInfo } from "@/server/services/compare";

export const metadata: Metadata = { title: "How price data is collected" };

const STEPS = [
  {
    title: "1. Extract",
    text: "One source class per platform. A transport fetches raw payloads (a recorded fixture, or the live public search page in a real browser via Playwright, reading the site's own JSON/XHR responses). A parser turns each payload into rows: title, pack size, price, MRP, stock, delivery time.",
  },
  {
    title: "2. Handle pages, limits and errors",
    text: "Sources follow the API's next-page pointer or scroll to trigger infinite-scroll calls. Requests go through a rate limiter (one every 2–3 s), retries use exponential backoff on 5xx, and 403/429/CAPTCHA pages stop the source with status 'blocked'. No CAPTCHA solving, no stealth tricks.",
  },
  {
    title: "3. Validate",
    text: "Prices are converted to integer paise. Rows are rejected if price > MRP or the discount is over 90 % (usually a rupees-vs-paise bug in the source).",
  },
  {
    title: "4. Match products across platforms",
    text: "The same item has a different title on every app. A listing matches a catalog item only if the pack size is equal (500 ml = 0.5 L), the brand appears in the title, and title similarity (70 % token overlap + 30 % character similarity) is at least 0.5.",
  },
  {
    title: "5. Load and refresh",
    text: "The pipeline writes data/prices.json; the app upserts it into platforms, compare_products and product_prices. A scheduled GitHub Action re-runs the pipeline every 6 hours.",
  },
];

export default function PipelinePage() {
  const info = pipelineInfo();
  return (
    <div className="space-y-8">
      <div>
        <Link href="/compare" className="text-sm text-brand-700 hover:underline">
          ← Back to comparison
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">How the price data is collected</h1>
        <p className="mt-1 max-w-3xl text-slate-600">
          Python pipeline in <code className="font-mono">/pipeline</code> (requests, BeautifulSoup, Playwright). Live
          scraping only runs where a platform&apos;s terms allow it; the deployed demo uses recorded fixtures shaped like
          real responses, so the parsing, validation and matching code is the same.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.title} className="card p-5">
            <h2 className="font-semibold">{s.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{s.text}</p>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold">Last run</h2>
        <p className="mt-1 text-sm text-slate-600">
          {dateTime(info.generatedAt)} · mode <b>{info.mode}</b>
          {info.demoData && " (demo fixtures)"}
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Status</th>
                <th>Pages</th>
                <th>Listings</th>
                <th>Rejected</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {info.sources.map((s) => (
                <tr key={s.platform}>
                  <td className="font-medium capitalize">{s.platform}</td>
                  <td>{s.status}</td>
                  <td>{s.pages}</td>
                  <td>{s.listings}</td>
                  <td>{s.rejected}</td>
                  <td className="text-xs text-slate-500">{s.errors.join("; ") || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold">Listings that did not match the catalog</h2>
        <p className="mt-1 text-sm text-slate-600">
          Kept out on purpose: a different flavour, a different pack size, or an item we do not track.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Platform</th>
                <th>Listing</th>
                <th>Pack</th>
                <th>Best score</th>
              </tr>
            </thead>
            <tbody>
              {info.unmatched.map((u, i) => (
                <tr key={i}>
                  <td className="capitalize">{u.platform}</td>
                  <td>{u.title}</td>
                  <td>{u.quantity}</td>
                  <td>{u.best_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
