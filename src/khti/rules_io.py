"""Read rule metadata from YARA and Sigma files."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
import yara
from pydantic import ValidationError

from khti.models import Rule

_FIELDS = ("author", "date", "description", "reference", "attack_id", "known_false_positives")


def _yara(path: Path) -> list[dict[str, Any]]:
    compiled = yara.compile(filepath=str(path), includes=False)
    return [
        {"id": r.identifier, "rule_type": "yara", **{k: r.meta.get(k) for k in _FIELDS}}
        for r in compiled
    ]


def _sigma(path: Path) -> list[dict[str, Any]]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("not a Sigma rule")
    for key in ("title", "logsource", "detection", "level"):
        if not data.get(key):
            raise ValueError(f"missing {key}")
    if "condition" not in data["detection"]:
        raise ValueError("missing detection.condition")
    tags = [str(t)[7:].upper() for t in data.get("tags", []) if str(t).startswith("attack.t")]
    return [
        {
            "id": data.get("id"),
            "rule_type": "sigma",
            "author": data.get("author"),
            "date": data.get("date"),
            "description": data.get("description"),
            "reference": "; ".join(data.get("references", [])),
            "attack_id": tags[0] if tags else None,
            "known_false_positives": "; ".join(data.get("falsepositives", [])),
        }
    ]


def load_rules(yara_dir: Path, sigma_dir: Path) -> tuple[list[Rule], list[str]]:
    rules: list[Rule] = []
    errors: list[str] = []
    seen: set[str] = set()
    files = [(p, _yara) for p in sorted(yara_dir.glob("*.yar"))]
    files += [(p, _sigma) for p in sorted(sigma_dir.glob("*.yml"))]
    for path, reader in files:
        try:
            for raw in reader(path):
                rule = Rule.model_validate(raw)
                if rule.id in seen:
                    errors.append(f"{path.name}: duplicate rule id {rule.id}")
                seen.add(rule.id)
                rules.append(rule)
        except (yara.Error, yaml.YAMLError, ValidationError, ValueError, TypeError, OSError) as exc:
            errors.append(f"{path.name}: {exc}")
    return rules, errors
