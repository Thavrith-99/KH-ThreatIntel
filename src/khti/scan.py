"""Static YARA scan. Files are read as bytes and never run or unpacked."""

from __future__ import annotations

import os
import stat
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path

import yara

MAX_BYTES = 100 * 1024 * 1024
TIMEOUT_SECONDS = 30


@dataclass
class ScanResult:
    scanned: int = 0
    matches: list[tuple[Path, str]] = field(default_factory=list)
    skipped: list[tuple[Path, str]] = field(default_factory=list)


def compile_rules(yara_dir: Path) -> yara.Rules:
    paths = {p.stem: str(p) for p in sorted(yara_dir.glob("*.yar"))}
    if not paths:
        raise ValueError(f"no .yar rules in {yara_dir}")
    return yara.compile(filepaths=paths, includes=False)


def _is_link(path: Path) -> bool:
    return path.is_symlink() or path.is_junction()


def _walk(target: Path, result: ScanResult) -> Iterator[Path]:
    if _is_link(target):
        result.skipped.append((target, "link"))
    elif target.is_dir():
        try:
            children = sorted(target.iterdir())
        except OSError as exc:
            result.skipped.append((target, f"unreadable: {exc.strerror}"))
            return
        for child in children:
            yield from _walk(child, result)
    else:
        yield target


def scan_path(target: Path, rules: yara.Rules, max_bytes: int = MAX_BYTES) -> ScanResult:
    """Every file that could not be checked is listed in `skipped`, never dropped silently."""
    if not os.path.lexists(target):
        raise FileNotFoundError(target)
    result = ScanResult()
    for path in _walk(target, result):
        try:
            if not stat.S_ISREG(path.lstat().st_mode):
                result.skipped.append((path, "not a regular file"))
                continue
            with path.open("rb") as f:
                size = os.fstat(f.fileno()).st_size
                if size > max_bytes:
                    result.skipped.append((path, "too large"))
                    continue
                data = f.read(size + 1)
            if len(data) != size:
                result.skipped.append((path, "changed while reading"))
                continue
            found = rules.match(data=data, timeout=TIMEOUT_SECONDS)
        except OSError as exc:
            result.skipped.append((path, f"unreadable: {exc.strerror}"))
            continue
        except yara.Error as exc:
            result.skipped.append((path, f"scan error: {exc}"))
            continue
        result.scanned += 1
        result.matches.extend((path, m.rule) for m in found)
    return result
