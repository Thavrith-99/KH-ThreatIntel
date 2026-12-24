"""Limits how often one address can send. Addresses stay in memory for one hour at most."""

from __future__ import annotations

import hashlib
import os
import threading
import time
from collections import deque

WINDOW = 3600.0
MAX_ADDRESSES = 20_000


class Limiter:
    def __init__(self, per_hour: int) -> None:
        self.per_hour = per_hour
        self._salt = os.urandom(16)
        self._seen: dict[bytes, deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, address: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        # One home or phone often has a whole IPv6 /64, so those count as one address.
        if ":" in address and "." not in address:
            import ipaddress

            address = str(ipaddress.ip_network(f"{address.split('%')[0]}/64", strict=False))
        key = hashlib.sha256(self._salt + address.encode()).digest()
        with self._lock:
            old = [k for k, times in self._seen.items() if times[-1] <= now - WINDOW]
            for k in old:
                del self._seen[k]
            times = self._seen.get(key, deque())
            while times and times[0] <= now - WINDOW:
                times.popleft()
            if len(times) >= self.per_hour or (not times and len(self._seen) >= MAX_ADDRESSES):
                return False
            times.append(now)
            self._seen[key] = times
            return True
