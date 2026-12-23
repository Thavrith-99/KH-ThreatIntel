"""Read report metadata: reports/<id>/meta.yml."""

from __future__ import annotations

from pathlib import Path

import yaml
from pydantic import ValidationError

from khti.models import Report


def load_reports(reports_dir: Path) -> tuple[list[Report], list[str]]:
    reports: list[Report] = []
    errors: list[str] = []
    for path in sorted(reports_dir.glob("*/meta.yml")):
        try:
            report = Report.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
            if report.id != path.parent.name:
                errors.append(f"{path.parent.name}: id does not match folder name")
            reports.append(report)
        except (yaml.YAMLError, ValidationError, OSError, UnicodeDecodeError) as exc:
            errors.append(f"{path.parent.name}: {exc}")
    return reports, errors
