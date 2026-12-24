"""Look up a link, domain, IP address or hash in the published list. Nothing is fetched."""

from __future__ import annotations

import re
from urllib.parse import urlsplit

from khti.models import Indicator, IndicatorType

_HASH = re.compile(r"[a-f0-9]{64}")


def _host(text: str) -> str:
    try:
        host = urlsplit(text if "://" in text else f"http://{text}").hostname or ""
        return host.rstrip(".").encode("idna").decode()
    except (ValueError, UnicodeError):
        return ""


def _url(text: str) -> str:
    """The scheme, the part after # and a last slash do not make a link different."""
    try:
        parts = urlsplit(text if "://" in text else f"http://{text}")
    except ValueError:
        return ""
    query = f"?{parts.query}" if parts.query else ""
    return f"{_host(text)}{parts.path.rstrip('/')}{query}"


def find(text: str, listed: list[Indicator]) -> list[Indicator]:
    text = text.strip().replace("[.]", ".").replace("[:]", ":")
    text = re.sub(r"^hxxp", "http", text, flags=re.I)
    if _HASH.fullmatch(text.lower()):
        return [i for i in listed if i.type is IndicatorType.SHA256 and i.value == text.lower()]
    host, url = _host(text), _url(text)
    if not host:
        return []
    return [
        i
        for i in listed
        if (i.type is IndicatorType.DOMAIN and (host == i.value or host.endswith(f".{i.value}")))
        or (i.type is IndicatorType.IP and host == i.value)
        or (i.type is IndicatorType.URL and url == _url(i.value))
    ]
