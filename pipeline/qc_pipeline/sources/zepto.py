"""Zepto source: widget-based JSON layout, prices in paise."""

from __future__ import annotations

import json
from typing import Iterable
from urllib.parse import quote_plus

from ..models import RawListing
from .base import FIXTURES, Source

SEARCH_URL = "https://www.zeptonow.com/search?query={query}"


class ZeptoSource(Source):
    platform = "zepto"
    search_url_template = SEARCH_URL

    def payloads(self, query: str) -> Iterable[object]:
        if self.mode == "fixture":
            yield json.loads((FIXTURES / "zepto_search.json").read_text(encoding="utf-8"))
            return

        from .browser import capture_json_responses

        url = SEARCH_URL.format(query=quote_plus(query or "grocery"))
        yield from capture_json_responses(url, lambda u: "search" in u and "api" in u)

    def parse(self, payload: object, scraped_at: str) -> list[RawListing]:
        rows: list[RawListing] = []
        # The response is a list of UI widgets; only PRODUCT_GRID widgets hold products.
        for widget in (payload or {}).get("layout") or []:
            if widget.get("widgetName") != "PRODUCT_GRID":
                continue
            items = (((widget.get("data") or {}).get("resolver") or {}).get("data") or {}).get("items") or []
            for item in items:
                pr = item.get("productResponse") or {}
                name = (pr.get("product") or {}).get("name")
                if not name or pr.get("sellingPrice") is None:
                    continue
                rows.append(
                    RawListing(
                        platform=self.platform,
                        platform_item_id=str(pr.get("id")),
                        title=name,
                        quantity_text=(pr.get("productVariant") or {}).get("formattedPacksize") or "",
                        price_paise=int(pr["sellingPrice"]),  # already paise
                        mrp_paise=int(pr["mrp"]) if pr.get("mrp") is not None else None,
                        in_stock=not pr.get("outOfStock", False),
                        eta_minutes=pr.get("etaInMinutes"),
                        source_url=self.search_url(name),
                        scraped_at=scraped_at,
                    )
                )
        return rows
