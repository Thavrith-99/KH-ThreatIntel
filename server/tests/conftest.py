import base64
import hashlib
import json
import os
from pathlib import Path

import cbor2
import psycopg
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[2]
ORIGIN = "https://testserver"
os.environ["KHTI_HOSTS"] = "testserver"
os.environ["KHTI_ORIGIN"] = ORIGIN


def connect(user):
    return psycopg.connect(user=user, autocommit=True, row_factory=dict_row)


@pytest.fixture(autouse=True)
def empty_database():
    """Only the superuser of the test database can switch the protection off."""
    with connect("postgres") as db:
        db.execute("SET session_replication_role = replica")
        for table in (
            "decision",
            "report",
            "item",
            "session",
            "passkey",
            "setup_code",
            "account_log",
        ):
            db.execute(f"DELETE FROM khti.{table}")
        db.execute("DELETE FROM khti.reviewer WHERE name <> 'Owner'")
        db.execute("UPDATE khti.reviewer SET active = true")


@pytest.fixture
def public(monkeypatch):
    monkeypatch.setenv("PGUSER", "khti_public")
    monkeypatch.setenv("KHTI_DATA", str(ROOT / "tests" / "sample-data"))
    from khti_server.public import app

    with TestClient(app) as client:
        yield client


@pytest.fixture
def visitor(monkeypatch):
    """The reviewer API, for somebody who is not logged in."""
    monkeypatch.setenv("PGUSER", "khti_reviewer")
    from khti_server.reviewer import app

    with TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN}) as client:
        yield client


def start_session(name="Owner", token="test-session"):
    with connect("postgres") as db:
        db.execute(
            "INSERT INTO khti.session (token_hash, reviewer_id) "
            "SELECT sha256(%s::bytea), id FROM khti.reviewer WHERE name = %s",
            (token.encode(), name),
        )
    return token


@pytest.fixture
def reviewer(visitor):
    """Logged in as the owner."""
    visitor.cookies.set("__Host-khti", start_session())
    return visitor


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


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


class Device:
    """A passkey made in software, so the tests can also do things that a real device refuses."""

    def __init__(self):
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.id = os.urandom(32)
        self.count = 0

    def _answer(self, kind, options, response, origin):
        client = {"type": kind, "challenge": options["challenge"], "origin": origin}
        raw = json.dumps(client).encode()
        return raw, {
            "id": b64(self.id),
            "rawId": b64(self.id),
            "type": "public-key",
            "response": {"clientDataJSON": b64(raw), **response},
        }

    def _data(self, flags, rp_id):
        return (
            hashlib.sha256(rp_id.encode()).digest() + bytes([flags]) + self.count.to_bytes(4, "big")
        )

    def create(self, options, origin=ORIGIN, flags=0x45, rp_id="testserver"):
        numbers = self.key.public_key().public_numbers()
        key = {
            1: 2,
            3: -7,
            -1: 1,
            -2: numbers.x.to_bytes(32, "big"),
            -3: numbers.y.to_bytes(32, "big"),
        }
        data = (
            self._data(flags, rp_id)
            + bytes(16)
            + len(self.id).to_bytes(2, "big")
            + self.id
            + cbor2.dumps(key)
        )
        sealed = cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": data})
        return self._answer("webauthn.create", options, {"attestationObject": b64(sealed)}, origin)[
            1
        ]

    def get(self, options, origin=ORIGIN, flags=0x05, rp_id="testserver", step=1, key=None):
        self.count += step
        data = self._data(flags, rp_id)
        raw, answer = self._answer(
            "webauthn.get", options, {"authenticatorData": b64(data)}, origin
        )
        signed = (key or self.key).sign(
            data + hashlib.sha256(raw).digest(), ec.ECDSA(hashes.SHA256())
        )
        answer["response"]["signature"] = b64(signed)
        return answer
