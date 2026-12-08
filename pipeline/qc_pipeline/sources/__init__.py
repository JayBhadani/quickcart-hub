from .blinkit import BlinkitSource
from .instamart import InstamartSource
from .zepto import ZeptoSource

SOURCES = {
    "blinkit": BlinkitSource,
    "zepto": ZeptoSource,
    "instamart": InstamartSource,
}

__all__ = ["SOURCES", "BlinkitSource", "ZeptoSource", "InstamartSource"]
