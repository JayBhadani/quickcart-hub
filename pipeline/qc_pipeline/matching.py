"""Match platform listings to canonical catalog items.

The same product has a different title on every platform:
  "Amul Taaza Toned Fresh Milk" / "Amul Taaza Homogenised Toned Milk" /
  "Amul Taaza Toned Milk Pouch"

Matching rules, in order:
1. Pack size must be the same (500 ml == 0.5 l). A 100 g toothpaste is never
   the same product as a 200 g one.
2. The brand must appear in the title (skipped for unbranded fresh produce).
3. Title similarity = 0.7 * token overlap (Jaccard) + 0.3 * character
   similarity (difflib). Best candidate wins if it scores >= THRESHOLD.
4. One listing per platform per catalog item: if two listings claim the same
   item, the higher score keeps it.
"""

from __future__ import annotations

from difflib import SequenceMatcher

from .models import CatalogItem, Match, RawListing
from .normalize import normalize_title, same_quantity, title_tokens

THRESHOLD = 0.5
UNBRANDED = {"fresh"}


def similarity(a: str, b: str) -> float:
    ta, tb = title_tokens(a), title_tokens(b)
    if not ta or not tb:
        return 0.0
    jaccard = len(ta & tb) / len(ta | tb)
    chars = SequenceMatcher(None, normalize_title(a), normalize_title(b)).ratio()
    return round(0.7 * jaccard + 0.3 * chars, 3)


def brand_present(brand: str, title: str) -> bool:
    if brand.lower() in UNBRANDED:
        return True
    return title_tokens(brand) <= title_tokens(title)


def best_match(listing: RawListing, catalog: list[CatalogItem]) -> tuple[CatalogItem | None, float]:
    best, best_score = None, 0.0
    for item in catalog:
        if not same_quantity(listing.quantity_text, item.quantity):
            continue
        if not brand_present(item.brand, listing.title):
            continue
        # Compare with the brand included on both sides.
        score = similarity(listing.title, f"{item.brand} {item.name}")
        if score > best_score:
            best, best_score = item, score
    if best_score < THRESHOLD:
        return None, best_score
    return best, best_score


def match_all(
    listings: list[RawListing], catalog: list[CatalogItem]
) -> tuple[list[Match], list[dict]]:
    chosen: dict[tuple[str, str], Match] = {}
    unmatched: list[dict] = []
    for listing in listings:
        item, score = best_match(listing, catalog)
        if item is None:
            unmatched.append(
                {"platform": listing.platform, "title": listing.title,
                 "quantity": listing.quantity_text, "best_score": score}
            )
            continue
        key = (item.slug, listing.platform)
        current = chosen.get(key)
        if current is None or score > current.score:
            if current is not None:
                unmatched.append(
                    {"platform": current.listing.platform, "title": current.listing.title,
                     "quantity": current.listing.quantity_text, "best_score": current.score,
                     "reason": "a better listing on the same platform matched this item"}
                )
            chosen[key] = Match(item.slug, listing, score)
        else:
            unmatched.append(
                {"platform": listing.platform, "title": listing.title,
                 "quantity": listing.quantity_text, "best_score": score,
                 "reason": "a better listing on the same platform matched this item"}
            )
    return list(chosen.values()), unmatched
