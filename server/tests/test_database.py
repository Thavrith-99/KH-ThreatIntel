"""The database must hold even if somebody controls one of the APIs."""

import threading

import psycopg
import pytest
from conftest import connect, start_session

ADD = "SELECT khti.add_report('message', %s, sha256(%s::bytea), 'en', 'bank', 'sms', %s) AS ok"
DENIED = psycopg.errors.InsufficientPrivilege


@pytest.mark.parametrize("table", ["item", "report", "decision", "reviewer"])
def test_the_public_user_cannot_touch_any_table(table):
    with connect("khti_public") as db:
        for query in (
            f"SELECT * FROM khti.{table}",
            f"DELETE FROM khti.{table}",
            f"TRUNCATE khti.{table} CASCADE",
            f"DROP TABLE khti.{table}",
        ):
            with pytest.raises(DENIED):
                db.execute(query)


@pytest.mark.parametrize("table", ["item", "report", "decision", "reviewer"])
def test_the_reviewer_user_can_only_read_tables(table):
    with connect("khti_reviewer") as db:
        db.execute(f"SELECT * FROM khti.{table}")
        for query in (
            f"UPDATE khti.{table} SET id = DEFAULT",
            f"DELETE FROM khti.{table}",
            f"TRUNCATE khti.{table} CASCADE",
            f"ALTER TABLE khti.{table} DISABLE TRIGGER ALL",
            f"INSERT INTO khti.{table} DEFAULT VALUES",
        ):
            with pytest.raises(DENIED):
                db.execute(query)


def test_each_user_has_only_its_own_functions():
    with connect("khti_public") as db, pytest.raises(DENIED):
        db.execute("SELECT khti.decide(sha256('x'), 1, 'approved', 'test', 'low')")
    with connect("khti_reviewer") as db, pytest.raises(DENIED):
        db.execute(ADD, ("a", b"a", 10))
    for user in ("khti_public", "khti_reviewer"):
        with connect(user) as db:
            for query in ("CREATE TABLE public.x (a int)", "CREATE TABLE khti.x (a int)"):
                with pytest.raises(DENIED):
                    db.execute(query)
            with pytest.raises(DENIED):
                db.execute("SET ROLE khti_owner")


def test_decisions_are_protected_even_from_their_owner(add):
    item = add("https://bad.example/")
    start_session(token="t")
    with connect("khti_reviewer") as db:
        assert db.execute(
            "SELECT khti.decide(sha256('t'), %s, 'rejected', 'test', NULL) AS ok", (item,)
        ).fetchone()["ok"]
    with connect("postgres") as db:
        db.execute("SET ROLE khti_owner")
        for query in (
            "UPDATE khti.decision SET reason = 'other'",
            "DELETE FROM khti.decision",
            "TRUNCATE khti.decision",
        ):
            with pytest.raises(psycopg.errors.RaiseException):
                db.execute(query)


def test_the_daily_limit_holds_when_many_send_together():
    results = []

    def send(i):
        with connect("khti_public") as db:
            results.append(db.execute(ADD, (f"m{i}", b"%d" % i, 5)).fetchone()["ok"])

    threads = [threading.Thread(target=send, args=(i,)) for i in range(12)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(results) == [False] * 7 + [True] * 5


def test_reports_hold_no_personal_columns():
    with connect("postgres") as db:
        rows = db.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_schema = 'khti' "
            "AND table_name IN ('item', 'report')"
        ).fetchall()
    assert {r["column_name"] for r in rows} == {
        "id", "kind", "value", "value_hash", "language", "status", "signs", "created_day",
        "item_id", "category", "source_app", "day",
    }  # fmt: skip
