"""Source interface.

Each platform source is split in two parts:

* a **transport** that gets raw payloads (a local fixture file, or a live
  page loaded in a real browser), and
* a **parser** that turns one payload into RawListing rows.

The parser is the same in both modes, so the fixture tests also cover the
code that would run against live responses.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

from ..models import RawListing, SourceReport
from ..normalize import price_is_sane

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class Source(ABC):
    platform: str = ""
    search_url_template: str = ""

    def __init__(self, mode: str = "fixture"):
        if mode not in ("fixture", "live"):
            raise ValueError("mode must be 'fixture' or 'live'")
        self.mode = mode

    def search_url(self, title: str) -> str:
        """Public search link for a product title (works for fixture rows too,
        instead of inventing product-page ids that do not exist)."""
        from urllib.parse import quote_plus

        return self.search_url_template.format(query=quote_plus(title))

    @abstractmethod
    def payloads(self, query: str) -> Iterable[object]:
        """Yield raw payloads (one per page) for a search query."""

    @abstractmethod
    def parse(self, payload: object, scraped_at: str) -> list[RawListing]:
        """Turn one payload into listings."""

    def run(self, query: str = "") -> tuple[list[RawListing], SourceReport]:
        report = SourceReport(platform=self.platform, mode=self.mode)
        started = time.monotonic()
        listings: list[RawListing] = []
        try:
            for payload in self.payloads(query):
                report.pages += 1
                for row in self.parse(payload, utc_now()):
                    if price_is_sane(row.price_paise, row.mrp_paise):
                        listings.append(row)
                    else:
                        report.rejected += 1
                        report.errors.append(
                            f"rejected {row.platform_item_id}: price {row.price_paise} vs mrp {row.mrp_paise}"
                        )
        except Exception as exc:  # one broken source must not stop the others
            from ..http import SourceBlocked

            report.status = "blocked" if isinstance(exc, SourceBlocked) else "error"
            report.errors.append(f"{type(exc).__name__}: {exc}")
        report.listings = len(listings)
        report.duration_ms = int((time.monotonic() - started) * 1000)
        return listings, report
