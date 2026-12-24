"""The numbers in report KHTI-2026-001 must stay true for its own data."""

import csv
import re
from pathlib import Path

import yaml
from test_khti import sigma_match

ROOT = Path(__file__).parents[1]
REPORT = ROOT / "reports/KHTI-2026-001"
with (REPORT / "names.csv").open(encoding="utf-8") as f:
    ROWS = list(csv.DictReader(f))


def _found(rule: str) -> list[str]:
    data = yaml.safe_load((ROOT / "rules/sigma" / rule).read_text(encoding="utf-8"))
    folder = "C:\\Users\\a\\Downloads\\"
    return sorted(r["file_name"] for r in ROWS if sigma_match(data, folder + r["file_name"]))


def test_rules_find_what_the_report_says() -> None:
    assert len(ROWS) == len({r["sha256"] for r in ROWS}) == 11
    assert _found("double_extension_execution.yml") == []
    assert _found("business_name_from_user_folder.yml") == [
        "BANK_SWIFT_MT103.exe",
        "Informe_de_Nomina_Diciembre_2026.exe",
        "invoiceno.1360930938472838.exe",
    ]


def test_only_confirmed_families_are_on_the_list() -> None:
    with (ROOT / "indicators/indicators.csv").open(encoding="utf-8") as f:
        listed = {r["value"] for r in csv.DictReader(f) if r["report_id"] == REPORT.name}
    assert listed == {r["sha256"] for r in ROWS if r["family"] != "ConnectWise"}


def test_the_report_has_no_links_to_malware_pages() -> None:
    text = (REPORT / "report.md").read_text(encoding="utf-8")
    assert not re.search(r"bazaar\.abuse\.ch/(sample|download)", text)
    assert "TODO" not in text
