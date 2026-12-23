"""Rules for text that people send. It is untrusted, and nothing here opens or fetches it."""

from __future__ import annotations

import hashlib
import re
from urllib.parse import urlsplit

_KHMER_DIGITS = {0x17E0 + i: str(i) for i in range(10)}
_EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[a-z]{2,}", re.I)
_URL = re.compile(r"\S*://\S*")
_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
_NUMBER = re.compile(r"\d(?:[ .-]?\d){5,}")
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]")
# Characters that change the direction of text can hide the end of a file name.
_DIRECTION = re.compile(r"[\u200e\u200f\u202a-\u202e\u2066-\u2069]")
_TELEGRAM = re.compile(r"(?:https?://)?(?:t\.me|telegram\.me)/\S+|@\w{4,32}", re.I)
_LINK = re.compile(r"https?://\S+|(?:[^\s/.]{1,63}\.)+[^\s/.\d]{2,63}\.?(?:[/:?#]\S*)?", re.I)
_FILE = re.compile(
    r"[^/\\\n]{1,200}\.(?:exe|scr|bat|cmd|pif|vbs|vbe|jse?|wsf|hta|ps1|msi|lnk|apks?|xapk|jar|html?"
    r"|svg|pdf|docx?|xlsx?|zip|rar|7z|iso)",
    re.I,
)


def has_bad_characters(text: str) -> bool:
    return bool(_CONTROL.search(text))


def looks_private(text: str) -> bool:
    """Likely phone, account and card numbers, codes and email addresses. It cannot find names."""
    plain = _DATE.sub(" ", text.translate(_KHMER_DIGITS))
    if _EMAIL.search(_URL.sub(" ", plain)):
        return True
    return any(re.search(r"[1-9]", n.rstrip("0")[1:]) for n in _NUMBER.findall(plain))


def kind_of(text: str) -> str:
    if _TELEGRAM.fullmatch(text):
        return "telegram"
    if "://" not in text and _FILE.fullmatch(text):
        return "file"
    return "link" if _LINK.fullmatch(text) else "message"


def private_part(kind: str, text: str) -> str:
    """The name of a fake website may hold a long number, so it is left out of the private check."""
    if kind != "link":
        return text
    rest = re.sub(r"^https?://", "", text, flags=re.I)
    return re.sub(r"^[^/?#]*", "", rest) if "@" not in rest.split("/")[0] else rest


def language_of(text: str) -> str:
    return "km" if re.search(r"[\u1780-\u17ff]", text) else "en"


def value_hash(kind: str, text: str) -> bytes:
    """The same thing sent twice gets the same hash. Only the path of a link keeps its capitals."""
    same = " ".join(text.split())
    if kind == "link":
        full = same if "://" in same else f"http://{same}"
        try:
            parts = urlsplit(full)
            host = parts.netloc.lower().rstrip(".")
            query = f"?{parts.query}" if parts.query else ""
            same = f"{host}{parts.path.rstrip('/')}{query}"
        except ValueError:
            pass
    else:
        same = same.casefold()
    return hashlib.sha256(f"{kind}\n{same}".encode()).digest()


def shown(kind: str, text: str) -> str:
    """Safe to display: links cannot be tapped, and hidden direction characters are visible."""
    safe = _DIRECTION.sub(lambda m: f"\\u{ord(m[0]):04x}", text)
    if kind == "file":
        return safe
    safe = re.sub(r"http(?=s?:)", "hxxp", safe, flags=re.I)
    return re.sub(r"\.(?=\w)", "[.]", safe)
