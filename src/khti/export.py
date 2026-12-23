"""Export validated data to JSON, STIX 2.1 and the website."""

from __future__ import annotations

import json
import shutil
import uuid
from datetime import UTC, datetime, time
from pathlib import Path
from typing import Any

from stix2 import Bundle
from stix2 import Indicator as StixIndicator

from khti.models import Indicator, IndicatorType, Origin, Status
from khti.validate import DataSet

_NAMESPACE = uuid.UUID("5b0f7c1e-6f0e-4b52-9b53-0f7f6a3f2c11")
_CONFIDENCE = {"low": 15, "medium": 50, "high": 85}


def _pattern(ind: Indicator) -> str:
    ip = "ipv6-addr" if ":" in ind.value else "ipv4-addr"
    path = {
        IndicatorType.DOMAIN: "domain-name:value",
        IndicatorType.URL: "url:value",
        IndicatorType.SHA256: "file:hashes.'SHA-256'",
        IndicatorType.IP: f"{ip}:value",
    }[ind.type]
    return f"[{path} = '{ind.value}']"


def to_stix(indicators: list[Indicator]) -> str:
    """IDs and times come from the data, so the same input gives the same file."""
    objects = []
    for ind in indicators:
        key = f"{ind.type.value}:{ind.value}"
        seen = datetime.combine(ind.first_seen, time(), UTC)
        labels = [ind.origin.value]
        if ind.origin is Origin.SAMPLE:
            labels.append("sample-data-not-a-real-threat")
        objects.append(
            StixIndicator(
                id=f"indicator--{uuid.uuid5(_NAMESPACE, key)}",
                created=seen,
                modified=max(seen, datetime.combine(ind.last_seen, time(), UTC)),
                name=f"{ind.type.value} {ind.defanged()}",
                description=f"Source: {ind.source}. Report: {ind.report_id}.",
                pattern=_pattern(ind),
                pattern_type="stix",
                valid_from=seen,
                revoked=ind.status is not Status.ACTIVE,
                confidence=_CONFIDENCE[ind.confidence.value],
                labels=labels,
            )
        )
    bundle_id = uuid.uuid5(_NAMESPACE, "|".join(o.id for o in objects))
    return str(Bundle(id=f"bundle--{bundle_id}", objects=objects).serialize(pretty=True)) + "\n"


def _json(data: Any) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def _website_data(data: DataSet, folder: Path) -> dict[Path, str]:
    indicators = [{**i.model_dump(mode="json"), "defanged": i.defanged()} for i in data.indicators]
    return {
        folder / "indicators.json": _json(indicators),
        folder / "rules.json": _json([r.model_dump(mode="json") for r in data.rules]),
        folder / "reports.json": _json([r.model_dump(mode="json") for r in data.reports]),
    }


def _write(texts: dict[Path, str]) -> list[Path]:
    for path, text in texts.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
    return list(texts)


def export_samples(data: DataSet, web: Path) -> list[Path]:
    """Only the browser tests use this folder. The public build never reads it."""
    return _write(_website_data(data, web / ".samples"))


def export_all(data: DataSet, root: Path, web: Path) -> list[Path]:
    downloads = web / "public" / "downloads"
    texts = _website_data(data, web / "src" / "data" / "generated")
    copies = sorted((root / "rules" / "yara").glob("*.yar"))
    copies += sorted((root / "rules" / "sigma").glob("*.yml"))
    source = root / "indicators" / "indicators.csv"
    listed = [downloads / f"indicators.{kind}" for kind in ("json", "stix.json", "csv")]
    if data.indicators:
        texts[listed[0]] = texts[web / "src" / "data" / "generated" / "indicators.json"]
        texts[listed[1]] = to_stix(data.indicators)
        copies.insert(0, source)
    else:
        # Do not offer empty files, or files from an older export.
        for old in listed:
            old.unlink(missing_ok=True)
    written = _write(texts)
    downloads.mkdir(parents=True, exist_ok=True)
    for src in copies:
        shutil.copyfile(src, downloads / src.name)
    return [*written, *(downloads / c.name for c in copies)]
