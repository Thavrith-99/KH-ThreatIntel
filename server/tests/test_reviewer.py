import pytest
from conftest import connect

OPEN = {"/v1/login", "/v1/login/options", "/v1/passkeys", "/v1/passkeys/options", "/v1/logout"}


def test_every_address_needs_a_login(visitor):
    paths = visitor.get("/openapi.json").json()["paths"]
    closed = [(m, p) for p in paths for m in paths[p] if p.startswith("/v1") and p not in OPEN]
    assert len(closed) >= 11
    for method, path in closed:
        for token in ("", "wrong", "x" * 5000):
            visitor.cookies.set("__Host-khti", token)
            url = path.replace("{item_id}", "1").replace("{reviewer_id}", "1")
            assert visitor.request(method, url).status_code == 401, (method, path)


def test_a_blocked_reviewer_cannot_read(reviewer):
    with connect("postgres") as db:
        db.execute("UPDATE khti.reviewer SET active = false")
    assert reviewer.get("/v1/items").status_code == 401


def test_list_filter_and_order(reviewer, add):
    add("https://a.example/", days=1, times=3)
    add("Easy job from home", category="job", days=9, times=5)
    add("Salary.pdf.exe", category="file")

    def names(**query):
        data = reviewer.get("/v1/items", params=query).json()
        assert data["total"] >= len(data["items"])
        return [i["value"] for i in data["items"]]

    a, job, file = "hxxps://a[.]example/", "Easy job from home", "Salary.pdf.exe"
    assert names() == [job, a, file]
    assert names(order="oldest") == [job, a, file]
    assert names(order="newest") == [file, a, job]
    assert names(category="job") == [job]
    assert names(status="approved") == []
    assert names(search="hxxps://A[.]example") == [a]
    assert names(search="%") == []
    assert names(limit=1, offset=1) == [a]
    first = reviewer.get("/v1/items").json()["items"][0]
    assert (first["reports"], first["waiting_days"]) == (5, 9)


@pytest.mark.parametrize(
    "query",
    [
        "order=id;DROP",
        "limit=0",
        "limit=101",
        "offset=-1",
        "status=x",
        "search=%00",
        "search=" + "a" * 201,
    ],
)
def test_bad_queries_are_refused(reviewer, query):
    assert reviewer.get(f"/v1/items?{query}").status_code == 422


def test_a_decision_is_saved_with_its_reason(reviewer, add):
    item = add("https://a.example/")
    url = f"/v1/items/{item}/decisions"
    approve = {"action": "approved", "reason": "Seen in the VM", "confidence": "medium"}
    assert (
        reviewer.post(url, json={"action": "evidence", "reason": "Need the VM result"}).status_code
        == 201
    )
    assert reviewer.post(url, json=approve).json() == {"status": "approved"}
    data = reviewer.get(f"/v1/items/{item}").json()
    assert data["status"] == "approved"
    assert [h["action"] for h in data["history"]] == ["approved", "evidence"]
    assert data["history"][0]["reviewer"] == "Owner"
    log = reviewer.get("/v1/decisions").json()
    assert len(log) == 2
    assert len(reviewer.get("/v1/decisions", params={"before": log[0]["id"]}).json()) == 1


@pytest.mark.parametrize(
    "body",
    [
        {"action": "approved", "reason": "no confidence"},
        {"action": "rejected", "reason": "test", "confidence": "low"},
        {"action": "rejected", "reason": "   "},
        {"action": "rejected"},
        {"action": "published", "reason": "test"},
        {"action": "rejected", "reason": "a\u0000bc"},
    ],
)
def test_incomplete_decisions_are_refused(reviewer, add, body):
    item = add("https://a.example/")
    assert reviewer.post(f"/v1/items/{item}/decisions", json=body).status_code == 422
    assert reviewer.get(f"/v1/items/{item}").json()["status"] == "waiting"


def test_items_that_do_not_exist(reviewer):
    body = {"action": "rejected", "reason": "test"}
    assert reviewer.get("/v1/items/999999").status_code == 404
    assert reviewer.post("/v1/items/999999/decisions", json=body).status_code == 404
    assert reviewer.get("/v1/items/99999999999999999999").status_code == 422
    assert reviewer.get("/v1/decisions").json() == []


def test_overview_numbers_agree(reviewer, add):
    add("https://a.example/", days=0, times=2)
    add("Easy job from home", category="job", days=13)
    add("https://old.example/", days=14, times=4)
    data = reviewer.get("/v1/overview", params={"days": 14}).json()
    assert len(data["per_day"]) == 14
    assert (data["per_day"][0]["reports"], data["per_day"][-1]["reports"]) == (1, 2)
    assert data["reports"] == sum(c["reports"] for c in data["by_category"]) == 3
    assert data["reports_before"] == 4
    assert data["by_status"] == {"waiting": 3}
    assert reviewer.get("/v1/overview", params={"category": "job"}).json()["reports"] == 1
    assert reviewer.get("/v1/overview", params={"days": 0}).status_code == 422


def test_rising_items_and_the_longest_wait(reviewer, add):
    add("https://new.example/", days=0, times=4)
    add("https://few.example/", days=1, times=2)
    add("https://old.example/", days=4, times=9)
    done = add("https://done.example/", days=20)
    data = reviewer.get("/v1/overview").json()
    assert [(r["value"], r["now"], r["was"]) for r in data["rising"]] == [
        ("hxxps://new[.]example/", 4, 0)
    ]
    assert data["longest_wait"] == 20
    body = {"action": "rejected", "reason": "test"}
    assert reviewer.post(f"/v1/items/{done}/decisions", json=body).status_code == 201
    assert reviewer.get("/v1/overview").json()["longest_wait"] == 4


def test_overview_of_an_empty_database(reviewer):
    data = reviewer.get("/v1/overview").json()
    assert (data["reports"], data["rising"], data["longest_wait"]) == (0, [], 0)
    assert reviewer.get("/v1/items").json()["items"] == []


def test_the_checker_gets_the_published_list(monkeypatch, visitor):
    from conftest import ROOT, start_session
    from khti_server.reviewer import app
    from khti_server.web import load_published

    monkeypatch.setenv("KHTI_DATA", str(ROOT / "tests" / "sample-data"))
    app.state.indicators = load_published()[0]
    visitor.cookies.set("__Host-khti", start_session())
    listed = visitor.get("/v1/indicators").json()
    assert len(listed) == 3 and {i["origin"] for i in listed} == {"sample"}
