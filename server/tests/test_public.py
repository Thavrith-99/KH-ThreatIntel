import pytest
from conftest import connect

GOOD = {
    "value": "https://aba-bank-verify.example/login",
    "category": "bank",
    "source_app": "telegram",
    "agree": True,
}


def count(table="report"):
    with connect("postgres") as db:
        return db.execute(f"SELECT count(*) AS n FROM khti.{table}").fetchone()["n"]


def test_equal_reports_are_joined(public):
    for value in (GOOD["value"], "http://ABA-bank-verify.example/login/"):
        response = public.post("/v1/scam-reports", json={**GOOD, "value": value})
        assert response.status_code == 202 and response.json() == {"status": "received"}
    assert (count("item"), count()) == (1, 2)


@pytest.mark.parametrize(
    "change",
    [
        {"value": ""},
        {"value": "a" * 2001},
        {"value": "nul \x00 here"},
        {"value": "half \ud800 letter"},
        {"value": "call me on 012 345 678"},
        {"value": "write to me@mail.example"},
        {"value": ["a", "b", "c"]},
        {"category": "x'; DROP TABLE khti.item; --"},
        {"source_app": "whatsapp"},
        {"agree": False},
        {"name": "Dara"},
    ],
)
def test_bad_reports_are_refused_and_not_repeated(public, change):
    import json

    response = public.post(
        "/v1/scam-reports",
        content=json.dumps({**GOOD, **change}),
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 422, response.text
    for private in ("012 345 678", "me@mail", "DROP TABLE", "Dara"):
        assert private not in response.text
    assert count() == 0


def test_a_program_that_fills_the_hidden_field_is_ignored(public):
    response = public.post("/v1/scam-reports", json={**GOOD, "website": "http://spam.example"})
    assert response.status_code == 202 and count() == 0


def test_one_address_cannot_flood_the_list(public):
    codes = [public.post("/v1/scam-reports", json=GOOD).status_code for _ in range(7)]
    assert codes == [202] * 5 + [429] * 2
    # A forged header does not help.
    forged = public.post("/v1/scam-reports", json=GOOD, headers={"X-Forwarded-For": "192.0.2.77"})
    assert forged.status_code == 429


def test_the_daily_limit(public, monkeypatch):
    monkeypatch.setattr("khti_server.public.DAILY_LIMIT", 1)
    assert public.post("/v1/scam-reports", json=GOOD).status_code == 202
    assert public.post("/v1/scam-reports", json=GOOD).status_code == 503


def test_hostile_text_is_stored_as_text(public):
    value = "'); DROP TABLE khti.item; -- <script>alert(1)</script> =HYPERLINK(1)"
    assert public.post("/v1/scam-reports", json={**GOOD, "value": value}).status_code == 202
    with connect("postgres") as db:
        assert db.execute("SELECT value FROM khti.item").fetchone()["value"] == value


def test_large_bodies_and_other_websites_are_refused(public):
    assert public.post("/v1/scam-reports", content=b"x" * 40_000).status_code == 413
    assert (
        public.post("/v1/scam-reports", content=(b"x" * 1000 for _ in range(40))).status_code == 413
    )
    # A page on another website can only send simple types without asking the browser first.
    import json

    for kind in ("text/plain", "application/x-www-form-urlencoded"):
        response = public.post(
            "/v1/scam-reports", content=json.dumps(GOOD), headers={"content-type": kind}
        )
        assert response.status_code == 422
    assert public.get("/health", headers={"host": "evil.example"}).status_code == 400
    assert "access-control-allow-origin" not in public.options("/v1/scam-reports").headers
    assert count() == 0


@pytest.mark.parametrize(
    "value",
    [
        "salary-schedule.example",
        "hxxps://www.salary-schedule[.]example/x",
        "HTTPS://FILES.SALARY-SCHEDULE.EXAMPLE/other",
        "7b60fb39a41b779ffcdc0b00d560c37e76a1c7fe0cf85e6af758f655b4acfc9d",
    ],
)
def test_lookup_finds_listed_values(public, value):
    data = public.post("/v1/lookup", json={"value": value}).json()
    assert data["found"] and data["indicators"][0]["origin"] == "sample"
    assert "salary-schedule.example" not in str(data)
    assert "does not mean it is safe" in data["note"]


@pytest.mark.parametrize(
    "value",
    [
        "news.example",
        "notsalary-schedule.example",
        "salary-schedule.example.other.example",
        "http://[x",
        "a b c",
    ],
)
def test_lookup_finds_nothing_else(public, value):
    response = public.post("/v1/lookup", json={"value": value})
    assert response.status_code == 200 and not response.json()["found"]


def test_reports_can_be_read_but_not_other_files(public):
    assert public.get("/v1/reports").json()[0]["id"] == "SAMPLE-0001"
    assert len(public.get("/v1/reports/SAMPLE-0001").json()["indicators"]) == 3
    for path in ("nope", "..%2f..%2fetc%2fpasswd"):
        assert public.get(f"/v1/reports/{path}").status_code == 404


def test_the_public_api_has_no_way_to_read_what_people_sent(public):
    public.post("/v1/scam-reports", json=GOOD)
    for path in ("/v1/items", "/v1/scam-reports", "/v1/overview", "/v1/decisions", "/docs"):
        assert public.get(path).status_code in (404, 405)


def test_security_headers(public):
    for response in (
        public.get("/health"),
        public.get("/nope"),
        public.post("/v1/lookup", content=b"x" * 40_000),
    ):
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert "default-src 'none'" in response.headers["content-security-policy"]
