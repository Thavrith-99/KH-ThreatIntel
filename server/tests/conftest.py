import os
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

TOKEN = "test-only-token-" + "x" * 32
ROOT = Path(__file__).resolve().parents[2]
os.environ["KHTI_REVIEWER_TOKEN"] = TOKEN
os.environ["KHTI_HOSTS"] = "testserver"


def connect(user):
    return psycopg.connect(user=user, autocommit=True, row_factory=dict_row)


@pytest.fixture(autouse=True)
def empty_database():
    """Only the superuser of the test database can switch the protection off."""
    with connect("postgres") as db:
        db.execute("SET session_replication_role = replica")
        db.execute("DELETE FROM khti.decision")
        db.execute("DELETE FROM khti.report")
        db.execute("DELETE FROM khti.item")
        db.execute("UPDATE khti.reviewer SET active = true")


@pytest.fixture
def public(monkeypatch):
    monkeypatch.setenv("PGUSER", "khti_public")
    monkeypatch.setenv("KHTI_DATA", str(ROOT / "tests" / "sample-data"))
    from khti_server.public import app

    with TestClient(app) as client:
        yield client


@pytest.fixture
def reviewer(monkeypatch):
    monkeypatch.setenv("PGUSER", "khti_reviewer")
    from khti_server.reviewer import app

    with TestClient(app, headers={"Authorization": f"Bearer {TOKEN}"}) as client:
        yield client


@pytest.fixture
def add():
    """Adds a report directly, on a day in the past."""
    from khti_server import text

    def run(value, category="bank", days=0, times=1):
        kind = text.kind_of(value)
        with connect("postgres") as db:
            for _ in range(times):
                db.execute(
                    "SELECT khti.add_report(%s, %s, %s, 'en', %s, 'telegram', 5000)",
                    (kind, value, text.value_hash(kind, value), category),
                )
            row = db.execute("SELECT id FROM khti.item WHERE value = %s", (value,)).fetchone()
            db.execute(
                "UPDATE khti.report SET day = khti.today() - %s "
                "WHERE item_id = %s AND day = khti.today()",
                (days, row["id"]),
            )
            return row["id"]

    return run
