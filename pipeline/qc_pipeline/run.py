"""Pipeline entry point.

    python -m qc_pipeline.run                      # fixtures -> ../data/prices.json
    python -m qc_pipeline.run --mode live --query atta --sources zepto

Steps: extract (each source) -> validate -> match to catalog -> write JSON.
The Next.js app imports the JSON into the product_prices table.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .matching import match_all
from .models import CatalogItem
from .sources import SOURCES
from .sources.base import utc_now

ROOT = Path(__file__).resolve().parents[2]
CATALOG = Path(__file__).resolve().parents[1] / "catalog.json"
DEFAULT_OUT = ROOT / "data" / "prices.json"

PLATFORMS = {
    "blinkit": {"name": "Blinkit", "color": "#F8CB46"},
    "zepto": {"name": "Zepto", "color": "#5B1E8C"},
    "instamart": {"name": "Swiggy Instamart", "color": "#FC8019"},
}


def load_catalog() -> list[CatalogItem]:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    return [CatalogItem(**p) for p in data["products"]]


def run(sources: list[str], mode: str, query: str) -> dict:
    catalog = load_catalog()
    all_listings, reports = [], []
    for name in sources:
        listings, report = SOURCES[name](mode=mode).run(query)
        all_listings.extend(listings)
        reports.append(report.__dict__)

    matches, unmatched = match_all(all_listings, catalog)

    products = []
    for item in catalog:
        prices = [
            {
                "platform": m.listing.platform,
                "title": m.listing.title,
                "quantity": m.listing.quantity_text,
                "price_paise": m.listing.price_paise,
                "mrp_paise": m.listing.mrp_paise,
                "in_stock": m.listing.in_stock,
                "eta_minutes": m.listing.eta_minutes,
                "source_url": m.listing.source_url,
                "scraped_at": m.listing.scraped_at,
                "match_score": m.score,
            }
            for m in matches
            if m.catalog_slug == item.slug
        ]
        products.append({**item.__dict__, "prices": sorted(prices, key=lambda p: p["platform"])})

    return {
        "generated_at": utc_now(),
        "mode": mode,
        "demo_data": mode == "fixture",
        "platforms": [{"slug": s, **PLATFORMS[s]} for s in sources],
        "products": products,
        "unmatched": unmatched,
        "sources": reports,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="QuickCart Hub price pipeline")
    parser.add_argument("--sources", default=",".join(SOURCES), help="comma list: blinkit,zepto,instamart")
    parser.add_argument("--mode", choices=["fixture", "live"], default="fixture")
    parser.add_argument("--query", default="")
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    args = parser.parse_args(argv)

    sources = [s.strip() for s in args.sources.split(",") if s.strip()]
    unknown = [s for s in sources if s not in SOURCES]
    if unknown:
        parser.error(f"unknown sources: {unknown}")

    result = run(sources, args.mode, args.query)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    matched = sum(len(p["prices"]) for p in result["products"])
    print(f"wrote {out} : {len(result['products'])} products, {matched} prices, "
          f"{len(result['unmatched'])} unmatched")
    for r in result["sources"]:
        print(f"  {r['platform']:<10} {r['status']:<8} listings={r['listings']} "
              f"rejected={r['rejected']} pages={r['pages']} {r['duration_ms']}ms")
        for err in r["errors"]:
            print(f"      ! {err}")
    # A failing source is reported, not fatal, unless every source failed.
    return 0 if any(r["status"] == "ok" for r in result["sources"]) else 1


if __name__ == "__main__":
    sys.exit(main())
