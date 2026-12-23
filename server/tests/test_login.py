import pytest
from conftest import Device, connect, start_session
from cryptography.hazmat.primitives.asymmetric import ec


def owner_code():
    with connect("postgres") as db:
        return db.execute("SELECT khti.owner_code() AS code").fetchone()["code"]


def register(client, code, device=None, **changes):
    device = device or Device()
    options = client.post("/v1/passkeys/options", json={"code": code})
    if options.status_code != 200:
        return device, options
    credential = device.create(options.json(), **changes)
    return device, client.post("/v1/passkeys", json={"code": code, "credential": credential})


def login(client, device, **changes):
    options = client.post("/v1/login/options").json()
    return client.post("/v1/login", json={"credential": device.get(options, **changes)})


@pytest.fixture
def device(visitor):
    device, response = register(visitor, owner_code())
    assert response.status_code == 201, response.text
    visitor.cookies.clear()
    return device


def test_first_passkey_login_and_logout(visitor):
    device, response = register(visitor, owner_code())
    assert response.status_code == 201
    assert visitor.get("/v1/me").json()["role"] == "owner"
    token = visitor.cookies["__Host-khti"]
    assert visitor.post("/v1/logout").status_code == 200
    # The old cookie is dead on the server too, not only deleted in the browser.
    visitor.cookies.set("__Host-khti", token)
    assert visitor.get("/v1/me").status_code == 401
    visitor.cookies.clear()
    assert login(visitor, device).status_code == 200
    assert visitor.get("/v1/items").status_code == 200
    assert visitor.cookies["__Host-khti"] != token


def test_the_cookie_is_protected(visitor, device):
    cookie = login(visitor, device).headers["set-cookie"].lower()
    for part in ("__host-khti=", "httponly", "secure", "samesite=strict", "path=/"):
        assert part in cookie
    assert "domain" not in cookie


def test_the_options_ask_for_a_fingerprint_or_pin(visitor):
    assert visitor.post("/v1/login/options").json()["userVerification"] == "required"
    options = visitor.post("/v1/passkeys/options", json={"code": owner_code()}).json()
    assert options["authenticatorSelection"]["userVerification"] == "required"
    assert options["authenticatorSelection"]["residentKey"] == "required"


@pytest.mark.parametrize(
    "changes",
    [
        {"origin": "https://evil.example"},
        {"origin": "https://testserver.evil.example"},
        {"rp_id": "evil.example"},
        {"flags": 0x01},  # touched, but no fingerprint or PIN
        {"key": ec.generate_private_key(ec.SECP256R1())},
        {"step": 0, "flags": 0x04},
    ],
)
def test_a_false_login_is_refused(visitor, device, changes):
    response = login(visitor, device, **changes)
    assert response.status_code == 401 and "set-cookie" not in response.headers
    assert visitor.get("/v1/me").status_code == 401


@pytest.mark.parametrize(
    "changes", [{"origin": "https://evil.example"}, {"flags": 0x41}, {"rp_id": "x.example"}]
)
def test_a_false_new_passkey_is_refused(visitor, changes):
    code = owner_code()
    assert register(visitor, code, **changes)[1].status_code == 401
    # The code was not used up by the failed try.
    assert register(visitor, code)[1].status_code == 201


def test_an_answer_works_only_once(visitor, device):
    options = visitor.post("/v1/login/options").json()
    credential = device.get(options)
    assert visitor.post("/v1/login", json={"credential": credential}).status_code == 200
    assert visitor.post("/v1/login", json={"credential": credential}).status_code == 401


def test_answers_cannot_be_swapped_or_invented(visitor, device):
    made_up = {"challenge": "A" * 43}
    assert visitor.post("/v1/login", json={"credential": device.get(made_up)}).status_code == 401
    for_adding = visitor.post("/v1/passkeys/options", json={"code": owner_code()}).json()
    assert visitor.post("/v1/login", json={"credential": device.get(for_adding)}).status_code == 401


def test_an_old_challenge_does_not_work(visitor, device, monkeypatch):
    options = visitor.post("/v1/login/options").json()
    monkeypatch.setattr("khti_server.login.WAIT", 0.0)
    assert visitor.post("/v1/login", json={"credential": device.get(options)}).status_code == 401


def test_a_copied_passkey_is_noticed(visitor, device):
    assert login(visitor, device, step=5).status_code == 200
    assert login(visitor, device, step=-3).status_code == 401


def test_an_unknown_device_cannot_log_in(visitor, device):
    assert login(visitor, Device()).status_code == 401


@pytest.mark.parametrize(
    "credential",
    [
        {},
        {"response": None},
        {"response": {"clientDataJSON": "%%%"}},
        {"response": {"clientDataJSON": "e30"}},
        {"response": {"clientDataJSON": 5}},
    ],
)
def test_broken_answers_are_refused_calmly(visitor, credential):
    assert visitor.post("/v1/login", json={"credential": credential}).status_code == 401
    body = {"code": "x" * 30, "credential": credential}
    assert visitor.post("/v1/passkeys", json=body).status_code == 401


def test_setup_codes_work_once_and_expire(visitor):
    code = owner_code()
    assert register(visitor, "x" * 64)[1].status_code == 401
    assert register(visitor, code)[1].status_code == 201
    assert register(visitor, code)[1].status_code == 401
    old, new = owner_code(), owner_code()
    assert register(visitor, old)[1].status_code == 401
    with connect("postgres") as db:
        db.execute("UPDATE khti.setup_code SET expires_at = now()")
    assert register(visitor, new)[1].status_code == 401


def test_one_code_cannot_add_two_passkeys(visitor):
    code = owner_code()
    first, second = Device(), Device()
    a = first.create(visitor.post("/v1/passkeys/options", json={"code": code}).json())
    b = second.create(visitor.post("/v1/passkeys/options", json={"code": code}).json())
    assert visitor.post("/v1/passkeys", json={"code": code, "credential": a}).status_code == 201
    assert visitor.post("/v1/passkeys", json={"code": code, "credential": b}).status_code == 401


@pytest.mark.parametrize(
    "change",
    ["last_seen = now() - interval '31 minutes'", "started_at = now() - interval '13 hours'"],
)
def test_a_session_ends(reviewer, change):
    assert reviewer.get("/v1/me").status_code == 200
    with connect("postgres") as db:
        db.execute(f"UPDATE khti.session SET {change}")
    assert reviewer.get("/v1/me").status_code == 401


@pytest.mark.parametrize(
    "origin",
    [None, "null", "http://localhost:4321", "https://testserver.evil.example", "http://testserver"],
)
def test_other_websites_cannot_make_changes(reviewer, add, origin):
    item = add("https://a.example/")
    del reviewer.headers["origin"]
    headers = {"Origin": origin} if origin else {}
    body = {"action": "rejected", "reason": "test"}
    for path in (f"items/{item}/decisions", "logout", "login/options", "reviewers"):
        assert reviewer.post(f"/v1/{path}", json=body, headers=headers).status_code == 403
    assert reviewer.get(f"/v1/items/{item}").json()["status"] == "waiting"


def test_too_many_tries(visitor):
    codes = [visitor.post("/v1/login/options").status_code for _ in range(61)]
    assert codes == [200] * 60 + [429]


def test_an_owner_manages_people(visitor, reviewer, add):
    made = reviewer.post("/v1/reviewers", json={"name": "Dara (test)", "role": "reviewer"}).json()
    again = reviewer.post("/v1/reviewers", json={"name": "Dara (test)", "role": "reviewer"})
    assert again.status_code == 409
    owner = dict(reviewer.cookies)
    visitor.cookies.clear()
    device, response = register(visitor, made["setup_code"])
    assert response.status_code == 201
    dara = visitor.cookies["__Host-khti"]

    # A reviewer can decide under their own name, but cannot manage people.
    item = add("https://a.example/")
    body = {"action": "rejected", "reason": "test"}
    assert visitor.post(f"/v1/items/{item}/decisions", json=body).status_code == 201
    assert visitor.get("/v1/decisions").json()[0]["reviewer"] == "Dara (test)"
    for method, path in (
        ("GET", "reviewers"),
        ("POST", "reviewers"),
        ("GET", "account-log"),
        ("POST", "reviewers/1/reset"),
        ("POST", "reviewers/1/active"),
    ):
        json = {"name": "x", "role": "owner"} if path == "reviewers" else {"active": False}
        assert visitor.request(method, f"/v1/{path}", json=json).status_code == 403, path

    # Turned off: the open session and the passkey stop at once.
    visitor.cookies.clear()
    visitor.cookies.update(owner)
    url = f"/v1/reviewers/{made['id']}"
    assert visitor.post(f"{url}/active", json={"active": False}).status_code == 200
    visitor.cookies.clear()
    visitor.cookies.set("__Host-khti", dara)
    assert visitor.get("/v1/me").status_code == 401
    visitor.cookies.clear()
    assert login(visitor, device).status_code == 401

    # Turned on and reset: the old passkey is gone, and the new code works.
    visitor.cookies.update(owner)
    assert visitor.post(f"{url}/active", json={"active": True}).status_code == 200
    code = visitor.post(f"{url}/reset").json()["setup_code"]
    events = [e["event"] for e in visitor.get("/v1/account-log").json()]
    assert events == ["reset", "turned_on", "turned_off", "passkey_added", "added"]
    visitor.cookies.clear()
    assert login(visitor, device).status_code == 401
    assert register(visitor, code)[1].status_code == 201


def test_owners_cannot_lock_themselves_out(reviewer):
    me = reviewer.get("/v1/me").json()["id"]
    assert reviewer.post(f"/v1/reviewers/{me}/active", json={"active": False}).status_code == 404
    assert reviewer.post(f"/v1/reviewers/{me}/reset").status_code == 404


def test_the_database_checks_the_login_too(add):
    """Even an API that is broken into cannot act without a real session."""
    from psycopg.errors import InsufficientPrivilege

    item = add("https://a.example/")
    with connect("postgres") as db:
        db.execute("INSERT INTO khti.reviewer (name, role) VALUES ('Dara', 'reviewer')")
    start_session("Dara", "dara")
    with connect("khti_reviewer") as db:
        for query in (
            "SELECT khti.owner_code()",
            "SELECT * FROM khti.session",
            "SELECT * FROM khti.passkey",
            "SELECT * FROM khti.setup_code",
            "SELECT khti.start_session(1, sha256('x'))",
            "DELETE FROM khti.account_log",
            f"SELECT khti.decide(sha256('wrong'), {item}, 'approved', 'test', 'low')",
            "SELECT * FROM khti.team(sha256('dara'))",
            "SELECT khti.add_reviewer(sha256('dara'), 'x', 'owner', sha256('x'))",
            "SELECT khti.set_active(sha256('dara'), 1, false)",
            "SELECT khti.reset_reviewer(sha256('dara'), 1, sha256('x'))",
        ):
            with pytest.raises(InsufficientPrivilege):
                db.execute(query)


def test_secrets_are_stored_only_as_hashes(visitor):
    code = owner_code()
    with connect("postgres") as db:
        assert code not in str(db.execute("SELECT * FROM khti.setup_code").fetchall())
        register(visitor, code)
        assert visitor.cookies["__Host-khti"] not in str(
            db.execute("SELECT * FROM khti.session").fetchall()
        )


@pytest.fixture
def no_login(monkeypatch):
    from conftest import ROOT
    from fastapi.testclient import TestClient
    from khti_server.reviewer import app

    sql = (ROOT / "server/db/local_no_login.sql").read_text(encoding="utf-8")
    monkeypatch.setenv("PGUSER", "khti_reviewer")
    monkeypatch.setenv("KHTI_NO_LOGIN", "1")
    monkeypatch.setenv("KHTI_ORIGIN", "http://localhost:8001")
    with connect("postgres") as db:
        db.execute("\n".join(x for x in sql.splitlines() if not x.startswith("\\")))
        with TestClient(app, headers={"Origin": "http://localhost:8001"}) as client:
            yield client
        db.execute("DROP FUNCTION khti.local_session(bytea)")


def test_no_login_mode_opens_the_dashboard(no_login, add):
    item = add("https://a.example/")
    me = no_login.get("/v1/me").json()
    assert (me["name"], me["needs_login"]) == ("Owner", False)
    url = f"/v1/items/{item}/decisions"
    body = {"action": "rejected", "reason": "test"}
    assert no_login.post(url, json=body).status_code == 201
    # Other websites still cannot make changes, and a pause does not lock you out.
    assert (
        no_login.post(url, json=body, headers={"Origin": "https://evil.example"}).status_code == 403
    )
    with connect("postgres") as db:
        db.execute("UPDATE khti.session SET started_at = now() - interval '2 days'")
    assert no_login.get("/v1/items").status_code == 200


@pytest.mark.parametrize(
    "origin", ["https://khti.example", "http://localhost.evil.example:80", "https://localhost"]
)
def test_no_login_mode_refuses_other_addresses(monkeypatch, origin):
    from khti_server.login import local_token

    monkeypatch.setenv("KHTI_NO_LOGIN", "1")
    monkeypatch.setenv("KHTI_ORIGIN", origin)
    with pytest.raises(RuntimeError):
        local_token()


def test_the_login_is_on_by_default(visitor):
    assert visitor.get("/v1/me").status_code == 401
    with connect("khti_reviewer") as db, pytest.raises(Exception, match="does not exist"):
        db.execute("SELECT khti.local_session(sha256('x'))")
