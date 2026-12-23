"""Load indicators.csv."""

from __future__ import annotations

import csv
from pathlib import Path

from pydantic import ValidationError

from khti.models import Indicator


def load_indicators(path: Path) -> tuple[list[Indicator], list[str]]:
    """Return the valid rows and one message per bad or duplicate row."""
    good: list[Indicator] = []
    errors: list[str] = []
    seen: dict[tuple[str, str], int] = {}
    try:
        with path.open(newline="", encoding="utf-8") as f:
            for n, row in enumerate(csv.DictReader(f, strict=True), start=2):
                try:
                    ind = Indicator.model_validate(row)
                except (ValidationError, TypeError) as exc:
                    errors.append(f"{path.name} row {n}: {exc}")
                    continue
                key = (ind.type.value, ind.value)
                if key in seen:
                    errors.append(f"{path.name} row {n}: duplicate of row {seen[key]}")
                    continue
                seen[key] = n
                good.append(ind)
    except (OSError, UnicodeDecodeError, csv.Error) as exc:
        errors.append(f"{path.name}: {exc}")
    return good, errors
