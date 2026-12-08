"""Live transport for JavaScript-rendered sites, using Playwright.

Quick-commerce web apps render the page in the browser and load products
through JSON (XHR) calls. Instead of parsing the rendered HTML, we open the
public search page in a normal browser and read those JSON responses, which
is far more stable than CSS selectors.

Rules this transport follows (and will not break):
* robots.txt is checked first; disallowed URLs are skipped.
* One page at a time, with a delay between requests.
* No CAPTCHA solving, no stealth plugins, no proxy rotation. If a challenge
  or block page appears, the source stops and reports 'blocked'.
* Live mode is off by default and should only be enabled where the
  platform's terms allow it (or with a partner/affiliate data feed).
"""

from __future__ import annotations

import json
from typing import Callable, Iterator

from ..http import USER_AGENT, RateLimiter, SourceBlocked, allowed_by_robots

CHALLENGE_MARKERS = ("captcha", "verify you are human", "cf-challenge", "access denied")


def capture_json_responses(
    url: str,
    is_wanted: Callable[[str], bool],
    *,
    scrolls: int = 3,
    limiter: RateLimiter | None = None,
) -> Iterator[dict]:
    """Open ``url`` and yield JSON bodies of responses whose URL passes ``is_wanted``.

    Scrolling triggers the site's own infinite-scroll pagination calls.
    """
    if not allowed_by_robots(url):
        raise SourceBlocked(f"robots.txt disallows {url}")

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:  # optional dependency
        raise RuntimeError("live mode needs: pip install playwright && playwright install chromium") from exc

    limiter = limiter or RateLimiter(3.0)
    captured: list[dict] = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(user_agent=USER_AGENT)

        def on_response(response):
            if is_wanted(response.url) and "json" in (response.headers.get("content-type") or ""):
                try:
                    captured.append(response.json())
                except (json.JSONDecodeError, Exception):
                    pass

        page.on("response", on_response)
        limiter.wait()
        page.goto(url, wait_until="networkidle", timeout=45_000)

        body = page.content().lower()
        if any(marker in body for marker in CHALLENGE_MARKERS):
            browser.close()
            raise SourceBlocked(f"challenge page at {url}; stopping (no bypass)")

        for _ in range(scrolls):
            limiter.wait()
            page.mouse.wheel(0, 4000)
            page.wait_for_load_state("networkidle")

        browser.close()

    yield from captured
