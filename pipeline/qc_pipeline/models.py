from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Optional


@dataclass
class RawListing:
    """One product exactly as a platform shows it, after field extraction.

    Prices are stored in paise (integer) so that no float rounding ever
    touches money. ``quantity_text`` is kept raw; normalisation parses it.
    """

    platform: str
    platform_item_id: str
    title: str
    quantity_text: str
    price_paise: int
    mrp_paise: Optional[int]
    in_stock: bool
    eta_minutes: Optional[int]
    source_url: Optional[str] = None
    scraped_at: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class CatalogItem:
    slug: str
    name: str
    brand: str
    quantity: str
    category: str


@dataclass
class Match:
    catalog_slug: str
    listing: RawListing
    score: float


@dataclass
class SourceReport:
    platform: str
    mode: str
    status: str = "ok"  # ok | blocked | error
    listings: int = 0
    rejected: int = 0
    pages: int = 0
    duration_ms: int = 0
    errors: list[str] = field(default_factory=list)
