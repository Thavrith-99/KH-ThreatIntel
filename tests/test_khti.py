import csv
import json
import re
import shutil
import time
import tracemalloc
import zipfile
from pathlib import Path

import pytest
import yaml
from pydantic import ValidationError
from stix2 import parse
from typer.testing import CliRunner

from khti.cli import app
from khti.csv_io import load_indicators
from khti.evaluate import evaluate
from khti.export import to_stix
from khti.models import Indicator
from khti.samples import SAMPLES, fake_pe
from khti.scan import compile_rules, scan_path
from khti.validate import load_all

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_DATA = ROOT / "tests" / "sample-data"
RULES = compile_rules(ROOT / "rules" / "yara")
run = CliRunner().invoke


def make(**kw):
    base = dict(
        type="domain",
        value="bad.example",
        first_seen="2026-01-01",
        last_seen="2026-01-02",
        source="test",
        confidence="low",
        report_id="SAMPLE-0001",
        status="active",
        origin="sample",
    )
    return Indicator.model_validate({**base, **kw})


@pytest.fixture
def repo(tmp_path):
    for name in ("indicators", "rules", "reports"):
        shutil.copytree(ROOT / name, tmp_path / name)
    shutil.copytree(SAMPLE_DATA, tmp_path / "tests" / "sample-data")
    return tmp_path


def test_repo_data_is_valid():
    assert load_all(ROOT).problems == []
    assert load_all(ROOT, samples=True).problems == []


def test_samples_never_reach_the_public_export(repo):
    root = ["--root", str(repo)]
    downloads = repo / "web/public/downloads"
    downloads.mkdir(parents=True)
    for old in ("indicators.csv", "indicators.json", "indicators.stix.json"):
        (downloads / old).write_text("SAMPLE from an older export")
    (repo / "indicators/indicators.csv").write_bytes(
        (SAMPLE_DATA / "indicators/indicators.csv").read_bytes().splitlines(keepends=True)[0]
    )
    assert run(app, ["export", *root]).exit_code == 0
    assert not list(downloads.glob("indicators.*"))
    text = "".join(f.read_text(encoding="utf-8") for f in (repo / "web").rglob("*.json"))
    assert "SAMPLE" not in text
    # Sample rows in the real list stop the export.
    shutil.copy(SAMPLE_DATA / "indicators/indicators.csv", repo / "indicators/indicators.csv")
    shutil.copytree(SAMPLE_DATA / "reports/SAMPLE-0001", repo / "reports/SAMPLE-0001")
    result = run(app, ["export", *root])
    assert result.exit_code == 1 and "belongs in tests/sample-data" in result.output


@pytest.mark.parametrize(
    "kw",
    [
        {"type": "sha256", "value": "a" * 63},
        {"type": "sha256", "value": "g" * 64},
        {"value": "no-dot"},
        {"value": "-bad.example"},
        {"value": "UPPER.example"},
        {"value": "b\u0430d.example"},
        {"value": "bad\u202e.example"},
        {"type": "ip", "value": "999.1.1.1"},
        {"type": "url", "value": "javascript:alert(1)"},
        {"type": "url", "value": "https://bad.example/' OR url:value = 'x"},
        {"type": "url", "value": "https://bad.example/<script>"},
        {"last_seen": "2025-01-01"},
        {"source": "=HYPERLINK(1)"},
        {"source": "@SUM(1)"},
        {"report_id": "../../etc"},
        {"origin": "invented"},
        {"extra": "x"},
    ],
)
def test_bad_indicators_rejected(kw):
    with pytest.raises(ValidationError):
        make(**kw)


def test_defang():
    url = make(type="url", value="https://bad.example/a.exe")
    assert url.defanged() == "hxxps[:]//bad[.]example/a[.]exe"


def test_duplicates_and_bad_files(tmp_path):
    rows = list(csv.reader((SAMPLE_DATA / "indicators/indicators.csv").open(encoding="utf-8")))
    f = tmp_path / "i.csv"
    with f.open("w", newline="", encoding="utf-8") as out:
        csv.writer(out).writerows([*rows, rows[1], [*rows[1], "extra"], ["domain"]])
    good, errors = load_indicators(f)
    assert len(good) == len(rows) - 1 and len(errors) == 3
    f.write_bytes(b"type\n\xff\xfe")
    assert load_indicators(f)[1]


def test_unknown_report_rejected(repo):
    shutil.rmtree(repo / "tests/sample-data/reports/SAMPLE-0001")
    assert any("does not exist" in p for p in load_all(repo, samples=True).problems)


def test_every_yara_rule_has_samples_and_scores():
    ids = {r.identifier for r in RULES}
    assert ids == set(SAMPLES)
    assert all(good and bad for good, bad in SAMPLES.values())
    for score in evaluate(RULES):
        assert (score.fn, score.fp) == (0, 0), score


def test_yara_is_not_slow():
    hostile = b"PK\x03\x04" * 500_000 + b".pdf" * 500_000
    start = time.perf_counter()
    RULES.match(data=hostile, timeout=30)
    assert time.perf_counter() - start < 10


# The Sigma and Wazuh checks use a small matcher for the modifiers our rules use.
IMAGES = {
    "6d0b2c52-6c1e-4b0e-9d5c-0a4f3c1f7b21": (
        r"C:\Users\a\Salary.PDF.exe",
        r"C:\Program Files\pdf.exe",
        "100500",
    ),
    "0f3f4a0a-3c55-4f0e-8a1e-6a2d8a5b9c34": (
        r"C:\Users\a\Downloads\Telegram Desktop\Plan.exe",
        r"C:\Users\a\Downloads\Plan.exe",
        "100501",
    ),
    "5b1f7c0e-93d4-4c57-8a86-2f0f6f1f7d3a": (
        r"C:\Users\a\Downloads\BANK_SWIFT_MT103.exe",
        r"C:\Program Files\Payroll\payroll.exe",
        "100502",
    ),
}


def sigma_match(rule, image):
    ops = {
        "endswith": lambda text, v: text.lower().endswith(v.lower()),
        "contains": lambda text, v: v.lower() in text.lower(),
        "re": lambda text, v: re.search(v, text) is not None,
    }
    detection = dict(rule["detection"])
    condition = detection.pop("condition")
    assert condition == "1 of selection_*" or (condition == "selection" and len(detection) == 1)

    def matches(selection):
        for key, values in selection.items():
            field, op = key.split("|")
            assert field == "Image"
            values = [values] if isinstance(values, str) else values
            if not any(ops[op](image, v) for v in values):
                return False
        return True

    return any(matches(selection) for selection in detection.values())


def test_sigma_and_wazuh_rules():
    wazuh = (ROOT / "rules/wazuh/khti_rules.xml").read_text(encoding="utf-8")
    seen = set()
    for path in (ROOT / "rules" / "sigma").glob("*.yml"):
        rule = yaml.safe_load(path.read_text(encoding="utf-8"))
        good, bad, wazuh_id = IMAGES[rule["id"]]
        seen.add(rule["id"])
        assert sigma_match(rule, good) and not sigma_match(rule, bad)
        block = wazuh.split(f'id="{wazuh_id}"')[1].split("</rule>")[0]
        pattern = re.search(r'type="pcre2">(.*?)</field>', block).group(1)
        assert re.search(pattern, good) and not re.search(pattern, bad)
    assert seen == set(IMAGES)


def test_scan_reports_what_it_skips(tmp_path):
    (tmp_path / "bad.bin").write_bytes(fake_pe("Salary Schedule.exe"))
    (tmp_path / "big.bin").write_bytes(b"x" * 5000)
    result = scan_path(tmp_path, RULES, max_bytes=1000)
    assert [m[1] for m in result.matches] == ["KHTI_PE_Business_Document_Name"]
    assert [s[1] for s in result.skipped] == ["too large"]


def test_scan_does_not_follow_links(tmp_path):
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "bad.bin").write_bytes(fake_pe("Salary Schedule.exe"))
    inside = tmp_path / "inside"
    inside.mkdir()
    try:
        (inside / "link").symlink_to(outside, target_is_directory=True)
    except OSError:
        import _winapi

        _winapi.CreateJunction(str(outside), str(inside / "link"))
    result = scan_path(inside, RULES)
    assert not result.matches and result.skipped[0][1] == "link"


def test_stix_is_valid_and_stable():
    data = load_all(ROOT, samples=True).indicators
    assert data
    text = to_stix(data)
    assert text == to_stix(data)
    bundle = parse(text)
    assert len(bundle.objects) == len(data)
    # Made-up entries always have the label, and real entries never have it.
    made_up = [o for o in bundle.objects if "sample-data-not-a-real-threat" in o.labels]
    assert len(made_up) == sum(i.origin == "sample" for i in data) == 3
    assert all(o.labels[0] == "sample" for o in made_up)


def test_cli(repo):
    root = ["--root", str(repo)]
    assert run(app, ["validate", *root]).exit_code == 0
    result = run(app, ["export", "--samples", *root])
    assert result.exit_code == 0, result.output
    out = json.loads((repo / "web/.samples/indicators.json").read_text(encoding="utf-8"))
    assert sum(i["origin"] == "sample" for i in out) == 3
    # A real entry is offered for download in every format.
    row = "domain,bad.example,2026-01-01,2026-01-02,test,low,R-1,active,our-finding"
    header = (repo / "indicators/indicators.csv").read_text(encoding="utf-8").splitlines()[0]
    (repo / "indicators/indicators.csv").write_text(f"{header}\n{row}\n", encoding="utf-8")
    shutil.copytree(repo / "tests/sample-data/reports/SAMPLE-0001", repo / "reports/R-1")
    meta = repo / "reports/R-1/meta.yml"
    text = meta.read_text(encoding="utf-8").replace("id: SAMPLE-0001", "id: R-1")
    meta.write_text(text.replace("origin: sample", "origin: our-finding"), encoding="utf-8")
    result = run(app, ["export", *root])
    assert result.exit_code == 0, result.output
    downloads = repo / "web/public/downloads"
    assert len(json.loads((downloads / "indicators.json").read_text(encoding="utf-8"))) == 1
    assert (downloads / "indicators.stix.json").exists() and (downloads / "indicators.csv").exists()
    assert run(app, ["eval", *root]).exit_code == 0
    target = repo / "x"
    target.mkdir()
    (target / "ok.txt").write_text("hello")
    assert run(app, ["scan", str(target), *root]).exit_code == 0
    (target / "bad\u202e.bin").write_bytes(fake_pe("Business Plan.exe"))
    result = run(app, ["scan", str(target), *root])
    assert result.exit_code == 1 and "\u202e" not in result.output
    assert run(app, ["scan", str(repo / "missing"), *root]).exit_code == 2
    (repo / "indicators/indicators.csv").write_text("type\nnope\n")
    assert run(app, ["validate", *root]).exit_code == 1
    assert run(app, ["export", *root]).exit_code == 1


def test_zip_bomb_is_never_unpacked(tmp_path):
    bomb = tmp_path / "bomb.zip"
    with zipfile.ZipFile(bomb, "w", zipfile.ZIP_DEFLATED) as z, z.open("zeros.txt", "w") as f:
        for _ in range(200):
            f.write(bytes(1024 * 1024))
    tracemalloc.start()
    result = scan_path(tmp_path, RULES)
    peak = tracemalloc.get_traced_memory()[1]
    tracemalloc.stop()
    assert result.scanned == 1 and not result.matches
    assert peak < 20 * 1024 * 1024
    assert [p.name for p in tmp_path.iterdir()] == ["bomb.zip"]
