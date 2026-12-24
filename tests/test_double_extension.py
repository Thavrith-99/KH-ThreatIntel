"""The double extension rules, tested on made-up names. Not a real-world accuracy test."""

import csv
import re
from pathlib import Path
from typing import Any

import pytest
import yaml

ROOT = Path(__file__).parents[1]
FOLDER = "C:\\Users\\test\\Downloads\\"
# Every row is a made-up name. The columns are the same as in a real list of public samples.
with (ROOT / "tests/sample-data/disguised_samples.csv").open(encoding="utf-8") as f:
    ROWS = list(csv.DictReader(f))
PROGRAMS = {"exe", "scr", "com", "pif"}
# Scripts are started by another program, so a rule about program names cannot see them.
# Archives such as photos.zip.exe are left out, because real self-extracting files use such names.
DISGUISED = [
    r["file_name"]
    for r in ROWS
    if r["real_ending"] in PROGRAMS and r["fake_ending"] not in {"zip", "rar"}
]
NORMAL = [
    "Salary Schedule.exe",
    "Q4.report.exe",
    "python3.12.exe",
    "pdf.exe",
    "pdf_viewer.exe",
    "setup.1.2.com",
    "Invoice.pdf",
    "Invoice.exe.pdf",
]
NAMES = [(n, True) for n in DISGUISED] + [(n, False) for n in NORMAL]


def test_the_sample_list_is_marked() -> None:
    assert len(ROWS) == 30
    assert all(r["family"] == "SAMPLE" and r["page"].startswith("SAMPLE") for r in ROWS)


def _sigma(path: str) -> bool:
    """Only the parts of Sigma that this rule uses: endswith ignores capital letters."""
    rule = yaml.safe_load((ROOT / "rules/sigma/double_extension_execution.yml").read_text("utf-8"))
    detection: dict[str, Any] = dict(rule["detection"])
    assert detection.pop("condition") == "1 of selection_*"
    found = []
    for selection in detection.values():
        for field, wanted in selection.items():
            values = wanted if isinstance(wanted, list) else [wanted]
            if field == "Image|endswith":
                found.append(path.lower().endswith(tuple(v.lower() for v in values)))
            else:
                assert field == "Image|re"
                found.append(any(re.search(v, path) for v in values))
    return any(found)


def _wazuh(path: str) -> bool:
    text = (ROOT / "rules/wazuh/khti_rules.xml").read_text("utf-8")
    match = re.search(r'id="100500".*?type="pcre2">(.*?)</field>', text, re.S)
    assert match
    return bool(re.search(match[1], path))


@pytest.mark.parametrize(("name", "expected"), NAMES)
@pytest.mark.parametrize("rule", [_sigma, _wazuh])
def test_double_extension(rule: Any, name: str, expected: bool) -> None:
    assert rule(FOLDER + name) is expected


def test_a_very_long_name_is_not_slow() -> None:
    assert not _sigma(FOLDER + ".pdf" + "_. " * 5000 + "x")
    assert not _wazuh(FOLDER + ".pdf" + "_. " * 5000 + "x")
