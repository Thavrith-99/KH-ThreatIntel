"""Validate the whole data set."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from khti.csv_io import load_indicators
from khti.models import Indicator, Origin, Report, Rule
from khti.reports_io import load_reports
from khti.rules_io import load_rules


@dataclass(frozen=True)
class DataSet:
    indicators: list[Indicator]
    rules: list[Rule]
    reports: list[Report]
    problems: list[str]


def load_all(root: Path, samples: bool = False) -> DataSet:
    """`samples` adds the made-up data that the website tests use."""
    indicators, e1 = load_indicators(root / "indicators" / "indicators.csv")
    rules, e2 = load_rules(root / "rules" / "yara", root / "rules" / "sigma")
    reports, e3 = load_reports(root / "reports")
    if samples:
        folder = root / "tests" / "sample-data"
        more_indicators, e5 = load_indicators(folder / "indicators" / "indicators.csv")
        more_reports, e6 = load_reports(folder / "reports")
        indicators, reports = indicators + more_indicators, reports + more_reports
        e1, e3 = e1 + e5, e3 + e6
    else:
        e1 = e1 + [
            f"{name}: sample data belongs in tests/sample-data"
            for name, origin in [(i.defanged(), i.origin) for i in indicators]
            + [(r.id, r.origin) for r in reports]
            if origin is Origin.SAMPLE
        ]
    known = {r.id for r in reports}
    e4 = [
        f"indicator {i.defanged()}: report {i.report_id} does not exist"
        for i in indicators
        if i.report_id not in known
    ]
    if not rules:
        e2.append("no rules found")
    return DataSet(indicators, rules, reports, e1 + e2 + e3 + e4)
