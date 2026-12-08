"""Instamart source: server-rendered HTML, parsed with BeautifulSoup."""

from __future__ import annotations

import re
from typing import Iterable
from urllib.parse import quote_plus

from bs4 import BeautifulSoup

from ..http import RateLimiter, allowed_by_robots, get_with_retry, SourceBlocked
from ..models import RawListing
from ..normalize import parse_price_text
from .base import FIXTURES, Source

SEARCH_URL = "https://www.swiggy.com/instamart/search?query={query}"


class InstamartSource(Source):
    platform = "instamart"
    search_url_template = SEARCH_URL

    def payloads(self, query: str) -> Iterable[object]:
        if self.mode == "fixture":
            yield (FIXTURES / "instamart_search.html").read_text(encoding="utf-8")
            return

        import requests

        url = SEARCH_URL.format(query=quote_plus(query or "grocery"))
        if not allowed_by_robots(url):
            raise SourceBlocked(f"robots.txt disallows {url}")
        with requests.Session() as session:
            yield get_with_retry(session, url, RateLimiter(3.0)).text

    def parse(self, payload: object, scraped_at: str) -> list[RawListing]:
        soup = BeautifulSoup(str(payload), "html.parser")
        rows: list[RawListing] = []
        for card in soup.select('[data-testid="product"]'):
            title = card.select_one(".title")
            selling = card.select_one(".price .selling")
            if not title or not selling:
                continue
            mrp = card.select_one(".price .mrp")
            pack = card.select_one(".pack")
            eta = card.select_one(".eta")
            eta_num = re.search(r"\d+", eta.get_text()) if eta else None
            item_id = card.get("data-item-id", "")
            rows.append(
                RawListing(
                    platform=self.platform,
                    platform_item_id=item_id,
                    title=title.get_text(strip=True),
                    quantity_text=pack.get_text(strip=True) if pack else "",
                    price_paise=parse_price_text(selling.get_text()),
                    mrp_paise=parse_price_text(mrp.get_text()) if mrp else None,
                    in_stock=card.select_one(".sold-out") is None,
                    eta_minutes=int(eta_num.group()) if eta_num else None,
                    source_url=self.search_url(title.get_text(strip=True)),
                    scraped_at=scraped_at,
                )
            )
        return rows
