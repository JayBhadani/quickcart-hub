"""Polite HTTP helpers: rate limiting, retries with backoff, robots.txt.

Used by live sources. The pipeline never tries to get around a block:
if a site answers 403/429 or shows a challenge page, the source stops and
reports status 'blocked'.
"""

from __future__ import annotations

import time
import urllib.robotparser
from typing import Any, Optional
from urllib.parse import urlparse

USER_AGENT = "QuickCartHubBot/0.1 (+price-comparison demo; contact via repo)"


class SourceBlocked(Exception):
    """Raised when a site refuses automated access (403/429/challenge page)."""


class RateLimiter:
    """Allows at most one request every ``min_interval`` seconds."""

    def __init__(self, min_interval: float = 2.0):
        self.min_interval = min_interval
        self._last = 0.0

    def wait(self) -> None:
        elapsed = time.monotonic() - self._last
        if elapsed < self.min_interval:
            time.sleep(self.min_interval - elapsed)
        self._last = time.monotonic()


_robots_cache: dict[str, urllib.robotparser.RobotFileParser] = {}


def allowed_by_robots(url: str, user_agent: str = USER_AGENT) -> bool:
    parts = urlparse(url)
    root = f"{parts.scheme}://{parts.netloc}"
    parser = _robots_cache.get(root)
    if parser is None:
        parser = urllib.robotparser.RobotFileParser(root + "/robots.txt")
        try:
            parser.read()
        except Exception:
            # robots.txt unreachable: be conservative and do not crawl.
            return False
        _robots_cache[root] = parser
    return parser.can_fetch(user_agent, url)


def get_with_retry(
    session: Any,
    url: str,
    limiter: RateLimiter,
    *,
    params: Optional[dict] = None,
    retries: int = 3,
    backoff: float = 2.0,
    timeout: float = 20.0,
):
    """GET with exponential backoff on 5xx/network errors.

    403 and 429 are treated as "stop", not "retry harder".
    """
    last_error: Optional[Exception] = None
    for attempt in range(retries):
        limiter.wait()
        try:
            response = session.get(
                url, params=params, timeout=timeout, headers={"User-Agent": USER_AGENT}
            )
        except Exception as exc:  # network error
            last_error = exc
        else:
            if response.status_code in (403, 429):
                raise SourceBlocked(f"{url} answered {response.status_code}")
            if response.status_code < 500:
                response.raise_for_status()
                return response
            last_error = RuntimeError(f"{url} answered {response.status_code}")
        time.sleep(backoff ** attempt)
    raise RuntimeError(f"giving up on {url}: {last_error}")
