import time

import pytest
from khti_server import text
from khti_server.limits import Limiter


@pytest.mark.parametrize(
    ("value", "kind"),
    [
        ("https://bad.example/a", "link"),
        ("bad.example", "link"),
        ("t.me/aba_gift", "telegram"),
        ("https://t.me/aba_gift", "telegram"),
        ("@aba_gift", "telegram"),
        ("Salary Schedule.pdf.exe", "file"),
        ("Bank_Update.apk", "file"),
        ("https://bad.example/a.apk", "link"),
        ("Send me money now", "message"),
        ("log in at bad.example today", "message"),
        ("សូមផ្ញើលុយ", "message"),
    ],
)
def test_kind(value, kind):
    assert text.kind_of(value) == kind


@pytest.mark.parametrize(
    "value",
    ["call 012 345 678", "code 493817", "០១២៣៤៥៦៧៨", "+855-12-345-678", "me@mail.example"],
)
def test_private_text(value):
    assert text.looks_private(value)


@pytest.mark.parametrize("value", ["code 000000", "on 2026-12-23", "pay 500 dollars", "2000000"])
def test_text_that_is_not_private(value):
    assert not text.looks_private(value)


def test_only_the_name_of_a_link_may_hold_a_number():
    def private(value):
        return text.looks_private(text.private_part("link", value))

    assert not private("https://bank-849201.example/login")
    assert private("https://bank.example/?phone=012345678")
    assert private("https://012345678@bank.example/")


def test_the_same_thing_gets_the_same_hash():
    def same(kind, *values):
        return len({text.value_hash(kind, v) for v in values}) == 1

    assert same("link", "https://Bad.example/A", "http://bad.example/A/", "bad.example/A")
    assert not same("link", "https://bad.example/A", "https://bad.example/a")
    assert not same("link", "https://bad.example/a?x=1", "https://bad.example/a?x=2")
    assert same("message", "Send  money\nnow", "send money NOW")
    assert not same("message", "a b", "ab")
    assert text.value_hash("link", "https://[bad/") and text.value_hash("link", "http://")


def test_shown_text_cannot_be_tapped_or_hide_anything():
    assert text.shown("link", "https://bad.example/a.apk") == "hxxps://bad[.]example/a[.]apk"
    assert (
        text.shown("message", "Go to HTTP://bad.example. Now.")
        == "Go to hxxp://bad[.]example. Now."
    )
    assert text.shown("file", "Salary\u202efdp.exe") == "Salary\\u202efdp.exe"


@pytest.mark.parametrize(
    "value",
    ["a" * 2000, "a." * 1000, "1 " * 1000, "a@" * 1000, "://" * 600, ".pdf" * 500, "@" * 2000],
)
def test_hostile_text_is_not_slow(value):
    start = time.perf_counter()
    kind = text.kind_of(value)
    text.looks_private(text.private_part(kind, value))
    text.value_hash(kind, value)
    text.shown(kind, value)
    assert time.perf_counter() - start < 0.5


def test_limit_for_each_address():
    limit = Limiter(2)
    assert [limit.allow("192.0.2.1", t) for t in (0, 1, 2)] == [True, True, False]
    assert limit.allow("192.0.2.2", 2)
    assert limit.allow("192.0.2.1", 3601)
    # One /64 counts as one address.
    assert [limit.allow(f"2001:db8::{i}", 5000) for i in (1, 2, 3)] == [True, True, False]
    # Old addresses are forgotten.
    limit.allow("192.0.2.9", 99_999)
    assert len(limit._seen) == 1
    assert b"192.0.2.9" not in next(iter(limit._seen))
