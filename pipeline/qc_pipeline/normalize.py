"""Parsing helpers: prices, pack sizes and product titles.

Every platform formats these differently ("₹34", 3400 paise, "1 Litre",
"1 ltr", "6 pieces"). These functions turn them into one comparable form.
"""

from __future__ import annotations

import re
import unicodedata
from typing import Optional

_PRICE_RE = re.compile(r"(\d+(?:[.,]\d+)*)")

# unit alias -> (base unit, multiplier to base)
_UNITS = {
    "ml": ("ml", 1.0),
    "l": ("ml", 1000.0),
    "ltr": ("ml", 1000.0),
    "litre": ("ml", 1000.0),
    "liter": ("ml", 1000.0),
    "g": ("g", 1.0),
    "gm": ("g", 1.0),
    "gms": ("g", 1.0),
    "gram": ("g", 1.0),
    "grams": ("g", 1.0),
    "kg": ("g", 1000.0),
    "pc": ("pcs", 1.0),
    "pcs": ("pcs", 1.0),
    "piece": ("pcs", 1.0),
    "pieces": ("pcs", 1.0),
    "unit": ("pcs", 1.0),
    "units": ("pcs", 1.0),
}
_QTY_RE = re.compile(r"(\d+(?:\.\d+)?)\s*([a-z]+)")

STOPWORDS = {
    "the", "of", "and", "with", "pack", "pouch", "bottle", "fresh", "new",
    "soft", "drink", "taste",
    "ml", "l", "ltr", "litre", "g", "gm", "kg", "pcs", "pieces",
}
_SYNONYMS = {
    "hand wash": "handwash",
    "iodized": "iodised",
    "pyaz": "onion",
}


def parse_price_text(text: str) -> Optional[int]:
    """'₹1,299.50' -> 129950 paise. Returns None if no number is present."""
    if text is None:
        return None
    match = _PRICE_RE.search(str(text).replace(" ", " "))
    if not match:
        return None
    raw = match.group(1).replace(",", "")
    try:
        return int(round(float(raw) * 100))
    except ValueError:
        return None


def parse_quantity(text: str) -> Optional[tuple[float, str]]:
    """'1 Litre' -> (1000.0, 'ml'); '6 pieces' -> (6.0, 'pcs')."""
    if not text:
        return None
    match = _QTY_RE.search(text.lower())
    if not match:
        return None
    value, unit = float(match.group(1)), match.group(2)
    if unit not in _UNITS:
        return None
    base, mult = _UNITS[unit]
    return value * mult, base


def same_quantity(a: str, b: str, tolerance: float = 0.01) -> bool:
    qa, qb = parse_quantity(a), parse_quantity(b)
    if not qa or not qb or qa[1] != qb[1]:
        return False
    return abs(qa[0] - qb[0]) <= tolerance * max(qa[0], qb[0])


def normalize_title(title: str) -> str:
    text = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    text = text.lower().replace("'", "")
    text = re.sub(r"[^a-z0-9]+", " ", text).strip()
    for src, dst in _SYNONYMS.items():
        text = re.sub(rf"\b{src}\b", dst, text)
    return re.sub(r"\s+", " ", text)


def title_tokens(title: str) -> set[str]:
    return {t for t in normalize_title(title).split() if t not in STOPWORDS}


def price_is_sane(price_paise: int, mrp_paise: Optional[int]) -> bool:
    """Reject obviously broken rows, e.g. a price sent in rupees instead of paise.

    Rules: price must be positive, must not exceed MRP, and must not be a
    more-than-90% discount (which in grocery almost always means a unit bug).
    """
    if price_paise is None or price_paise <= 0:
        return False
    if mrp_paise:
        if price_paise > mrp_paise:
            return False
        if price_paise < 0.1 * mrp_paise:
            return False
    return True
