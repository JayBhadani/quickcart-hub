"""Run from the pipeline folder:  python -m unittest discover -s tests -v"""

import json
import tempfile
import unittest
from pathlib import Path

from qc_pipeline.matching import best_match, match_all
from qc_pipeline.models import CatalogItem, RawListing
from qc_pipeline.normalize import (
    parse_price_text, parse_quantity, price_is_sane, same_quantity, title_tokens,
)
from qc_pipeline.run import load_catalog, main
from qc_pipeline.sources import BlinkitSource, InstamartSource, ZeptoSource


def listing(title, qty, price=1000, platform="test"):
    return RawListing(platform, "id", title, qty, price, None, True, 10)


class NormalizeTests(unittest.TestCase):
    def test_price_text(self):
        self.assertEqual(parse_price_text("₹34"), 3400)
        self.assertEqual(parse_price_text("₹1,299.50"), 129950)
        self.assertIsNone(parse_price_text("free"))

    def test_quantity_units(self):
        self.assertEqual(parse_quantity("1 Litre"), (1000.0, "ml"))
        self.assertEqual(parse_quantity("1 ltr"), (1000.0, "ml"))
        self.assertEqual(parse_quantity("5 kg"), (5000.0, "g"))
        self.assertEqual(parse_quantity("6 pieces"), (6.0, "pcs"))
        self.assertTrue(same_quantity("500 ml", "0.5 l"))
        self.assertFalse(same_quantity("100 g", "200 g"))
        self.assertFalse(same_quantity("500 ml", "500 g"))

    def test_title_tokens(self):
        self.assertEqual(title_tokens("Lay's Classic"), {"lays", "classic"})
        self.assertIn("handwash", title_tokens("Dettol Hand Wash"))

    def test_price_sanity(self):
        self.assertTrue(price_is_sane(3200, 3400))
        self.assertFalse(price_is_sane(279, 32000))  # rupees sent as paise
        self.assertFalse(price_is_sane(5000, 4000))  # above MRP
        self.assertFalse(price_is_sane(0, None))


class MatchingTests(unittest.TestCase):
    catalog = [
        CatalogItem("lays-classic", "Lay's Classic Salted Chips", "Lay's", "52 g", "Snacks"),
        CatalogItem("colgate-200", "Colgate Strong Teeth Toothpaste", "Colgate", "200 g", "Care"),
        CatalogItem("onion", "Onion (Fresh)", "Fresh", "1 kg", "Veg"),
    ]

    def test_matches_reworded_title(self):
        item, score = best_match(listing("Lays Classic Salted Potato Chips", "52 g"), self.catalog)
        self.assertEqual(item.slug, "lays-classic")
        self.assertGreater(score, 0.7)

    def test_rejects_other_flavour(self):
        item, _ = best_match(listing("Lay's Magic Masala Potato Chips", "52 g"), self.catalog)
        self.assertIsNone(item)

    def test_rejects_other_pack_size(self):
        item, _ = best_match(listing("Colgate Strong Teeth Toothpaste", "100 g"), self.catalog)
        self.assertIsNone(item)

    def test_unbranded_produce(self):
        item, _ = best_match(listing("Onion (Pyaz)", "1 kg"), self.catalog)
        self.assertEqual(item.slug, "onion")

    def test_one_listing_per_platform(self):
        rows = [
            listing("Lays Classic Chips", "52 g", 2000),
            listing("Lay's Classic Salted Chips", "52 g", 2100),
        ]
        matches, unmatched = match_all(rows, self.catalog)
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches[0].listing.price_paise, 2100)  # exact title wins
        self.assertEqual(len(unmatched), 1)


class SourceTests(unittest.TestCase):
    def test_blinkit_follows_pagination(self):
        rows, report = BlinkitSource().run()
        self.assertEqual(report.pages, 2)
        self.assertEqual(report.status, "ok")
        milk = next(r for r in rows if "Milk" in r.title)
        self.assertEqual(milk.price_paise, 3400)
        self.assertFalse(next(r for r in rows if "Coca" in r.title).in_stock)

    def test_zepto_rejects_bad_price(self):
        rows, report = ZeptoSource().run()
        self.assertEqual(report.rejected, 1)
        self.assertNotIn("zp-009", {r.platform_item_id for r in rows})

    def test_instamart_html(self):
        rows, _ = InstamartSource().run()
        atta = next(r for r in rows if "Atta" in r.title)
        self.assertFalse(atta.in_stock)
        self.assertEqual(atta.price_paise, 26200)

    def test_sample_data_from_brief(self):
        """Prices from the assignment's sample table must come through unchanged."""
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "prices.json"
            self.assertEqual(main(["--out", str(out)]), 0)
            data = json.loads(out.read_text(encoding="utf-8"))
        by_slug = {p["slug"]: {x["platform"]: x["price_paise"] // 100 for x in p["prices"]}
                   for p in data["products"]}
        expected = {
            "amul-taaza-toned-milk-500ml": (34, 32),
            "tata-salt-1kg": (28, 26),
            "aashirvaad-atta-5kg": (265, 259),
            "fortune-sunflower-oil-1l": (145, 149),
            "maggi-masala-noodles-70g": (14, 15),
        }
        for slug, (blinkit, zepto) in expected.items():
            self.assertEqual(by_slug[slug]["blinkit"], blinkit, slug)
            self.assertEqual(by_slug[slug]["zepto"], zepto, slug)
        self.assertEqual(len(load_catalog()), len(data["products"]))


if __name__ == "__main__":
    unittest.main()
