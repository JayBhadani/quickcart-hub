"""Blinkit source: JSON search responses with text prices ("₹34")."""

from __future__ import annotations

import json
import re
from typing import Iterable
from urllib.parse import quote_plus

from ..models import RawListing
from ..normalize import parse_price_text
from .base import FIXTURES, Source

SEARCH_URL = "https://blinkit.com/s/?q={query}"


class BlinkitSource(Source):
    platform = "blinkit"
    search_url_template = SEARCH_URL

    def payloads(self, query: str) -> Iterable[object]:
        if self.mode == "fixture":
            # Follow the 'next_page' pointer exactly like a live client would.
            page = 1
            while page:
                path = FIXTURES / f"blinkit_search_page{page}.json"
                payload = json.loads(path.read_text(encoding="utf-8"))
                yield payload
                page = (payload.get("pagination") or {}).get("next_page")
            return

        from .browser import capture_json_responses

        url = SEARCH_URL.format(query=quote_plus(query or "grocery"))
        yield from capture_json_responses(url, lambda u: "/search" in u or "/listing" in u)

    def parse(self, payload: object, scraped_at: str) -> list[RawListing]:
        rows: list[RawListing] = []
        snippets = ((payload or {}).get("response") or {}).get("snippets") or []
        for snippet in snippets:
            data = snippet.get("data") or {}
            name = (data.get("name") or {}).get("text")
            price = parse_price_text((data.get("normal_price") or {}).get("text"))
            if not name or price is None:
                continue  # not a product card (banner, header, ad)
            eta_text = (data.get("eta") or {}).get("text") or ""
            eta = re.search(r"\d+", eta_text)
            rows.append(
                RawListing(
                    platform=self.platform,
                    platform_item_id=str(data.get("product_id")),
                    title=name,
                    quantity_text=(data.get("variant") or {}).get("text") or "",
                    price_paise=price,
                    mrp_paise=parse_price_text((data.get("mrp") or {}).get("text")),
                    in_stock=(data.get("inventory") or 0) > 0,
                    eta_minutes=int(eta.group()) if eta else None,
                    source_url=self.search_url(name),
                    scraped_at=scraped_at,
                )
            )
        return rows
