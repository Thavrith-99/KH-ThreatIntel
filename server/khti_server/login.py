"""Passkey login for reviewers. There are no passwords."""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import threading
import time
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Path, Query, Request, Response
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, ConfigDict, Field
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import parse_client_data_json
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from khti_server import text

# The browser sends a __Host- cookie only to exactly this address, over HTTPS or localhost.
COOKIE = "__Host-khti"
WAIT = 300.0
FAILED = HTTPException(401, "This passkey did not work. Try again.")
BAD_CODE = HTTPException(401, "This setup code is wrong, used or too old.")


def _hash(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()


class Settings:
    def __init__(self) -> None:
        self.origin = os.environ.get("KHTI_ORIGIN", "http://localhost:8001")
        self.rp_id = self.origin.split("://")[1].split(":")[0]


def local_token() -> str | None:
    """A session for the no-login mode, or None. That mode works only on this computer."""
    if os.environ.get("KHTI_NO_LOGIN") != "1":
        return None
    if not Settings().origin.startswith("http://localhost:"):
        raise RuntimeError("KHTI_NO_LOGIN is only for http://localhost")
    return secrets.token_urlsafe(32)


class Challenges:
    """Random numbers that a passkey must sign. Each works once, for five minutes."""

    def __init__(self, most: int = 1000) -> None:
        self._most = most
        self._made: dict[tuple[str, bytes], float] = {}
        self._lock = threading.Lock()

    def new(self, use: str) -> bytes:
        challenge = secrets.token_bytes(32)
        now = time.monotonic()
        with self._lock:
            self._made = {k: t for k, t in self._made.items() if t > now - WAIT}
            if len(self._made) >= self._most:
                raise HTTPException(429, "Too many logins at once. Try again in five minutes.")
            self._made[(use, challenge)] = now
        return challenge

    def take(self, use: str, credential: dict[str, Any]) -> bytes:
        """The one that this answer is for, if we made it. After this it does not work again."""
        try:
            data = base64url_to_bytes(credential["response"]["clientDataJSON"])
            challenge = parse_client_data_json(data).challenge
        except Exception:
            raise FAILED from None
        with self._lock:
            made = self._made.pop((use, challenge), None)
        if made is None or made <= time.monotonic() - WAIT:
            raise FAILED
        return challenge


class SameOrigin:
    """Refuses every change that comes from a page on another website, or another local port."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope["method"] not in ("GET", "HEAD"):
            origin = dict(scope["headers"]).get(b"origin", b"").decode("latin-1")
            if origin != Settings().origin:
                await JSONResponse({"detail": "Wrong website"}, 403)(scope, receive, send)
                return
        await self.app(scope, receive, send)


class Person(BaseModel):
    id: int
    name: str
    role: Literal["reviewer", "owner"]
    needs_login: bool = True


Token = Annotated[str | None, Cookie(alias=COOKIE)]


def session(request: Request, token: Token = None) -> bytes:
    return _hash(request.app.state.local_token or token or "")


Session = Annotated[bytes, Depends(session)]


def reviewer(request: Request, who: Session) -> Person:
    with request.app.state.pool.connection() as db:
        row = db.execute("SELECT * FROM khti.me(%s)", (who,)).fetchone()
        if not row and request.app.state.local_token:
            db.execute("SELECT khti.local_session(%s)", (who,))
            row = db.execute("SELECT * FROM khti.me(%s)", (who,)).fetchone()
    if not row:
        raise HTTPException(401, "Login needed")
    return Person(**row, needs_login=request.app.state.local_token is None)


Reviewer = Annotated[Person, Depends(reviewer)]


def owner(person: Reviewer) -> Person:
    if person.role != "owner":
        raise HTTPException(403, "Only an owner can do this")
    return person


Owner = Annotated[Person, Depends(owner)]
router = APIRouter()


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


Code = Annotated[str, Field(min_length=20, max_length=100)]


class CodeOnly(Body):
    code: Code


class NewPasskey(Body):
    code: Code
    credential: dict[str, Any]


class Login(Body):
    credential: dict[str, Any]


def _limit(request: Request) -> None:
    address = request.client.host if request.client else "unknown"
    if not request.app.state.login_limiter.allow(address):
        raise HTTPException(429, "Too many tries. Try again in one hour.")


def _cookie(response: Response, token: str) -> None:
    response.set_cookie(COOKIE, token, path="/", secure=True, httponly=True, samesite="strict")


@router.post("/v1/passkeys/options")
def passkey_options(body: CodeOnly, request: Request) -> dict[str, Any]:
    _limit(request)
    with request.app.state.pool.connection() as db:
        person = db.execute("SELECT * FROM khti.code_owner(%s)", (_hash(body.code),)).fetchone()
    if not person:
        raise BAD_CODE
    options: dict[str, Any] = json.loads(
        options_to_json(
            generate_registration_options(
                rp_id=Settings().rp_id,
                rp_name="KH-ThreatIntel",
                user_id=f"khti-{person['id']}".encode(),
                user_name=person["name"],
                challenge=request.app.state.challenges.new("add"),
                authenticator_selection=AuthenticatorSelectionCriteria(
                    resident_key=ResidentKeyRequirement.REQUIRED,
                    user_verification=UserVerificationRequirement.REQUIRED,
                ),
            )
        )
    )
    return options


@router.post("/v1/passkeys", status_code=201)
def add_passkey(body: NewPasskey, request: Request, response: Response) -> dict[str, str]:
    challenge = request.app.state.challenges.take("add", body.credential)
    try:
        new = verify_registration_response(
            credential=body.credential,
            expected_challenge=challenge,
            expected_rp_id=Settings().rp_id,
            expected_origin=Settings().origin,
            require_user_verification=True,
        )
    except Exception:
        raise FAILED from None
    token = secrets.token_urlsafe(32)
    try:
        with request.app.state.pool.connection() as db:
            row = db.execute(
                "SELECT khti.add_passkey(%s, %s, %s, %s, %s) AS ok",
                (
                    _hash(body.code),
                    new.credential_id,
                    new.credential_public_key,
                    new.sign_count,
                    _hash(token),
                ),
            ).fetchone()
    except UniqueViolation:
        raise FAILED from None
    if not row["ok"]:
        raise BAD_CODE
    _cookie(response, token)
    return {"status": "logged in"}


@router.post("/v1/login/options")
def login_options(request: Request) -> dict[str, Any]:
    _limit(request)
    options: dict[str, Any] = json.loads(
        options_to_json(
            generate_authentication_options(
                rp_id=Settings().rp_id,
                challenge=request.app.state.challenges.new("login"),
                user_verification=UserVerificationRequirement.REQUIRED,
            )
        )
    )
    return options


@router.post("/v1/login")
def log_in(body: Login, request: Request, response: Response) -> dict[str, str]:
    challenge = request.app.state.challenges.take("login", body.credential)
    try:
        credential_id = base64url_to_bytes(body.credential["rawId"])
    except Exception:
        raise FAILED from None
    token = secrets.token_urlsafe(32)
    with request.app.state.pool.connection() as db:
        known = db.execute("SELECT * FROM khti.find_passkey(%s)", (credential_id,)).fetchone()
        if not known:
            raise FAILED
        try:
            used = verify_authentication_response(
                credential=body.credential,
                expected_challenge=challenge,
                expected_rp_id=Settings().rp_id,
                expected_origin=Settings().origin,
                credential_public_key=bytes(known["public_key"]),
                credential_current_sign_count=known["sign_count"],
                require_user_verification=True,
            )
        except Exception:
            raise FAILED from None
        row = db.execute(
            "SELECT khti.login(%s, %s, %s) AS ok",
            (credential_id, used.new_sign_count, _hash(token)),
        ).fetchone()
    if not row["ok"]:
        raise FAILED
    _cookie(response, token)
    return {"status": "logged in"}


@router.post("/v1/logout")
def log_out(who: Session, request: Request, response: Response) -> dict[str, str]:
    with request.app.state.pool.connection() as db:
        db.execute("SELECT khti.logout(%s)", (who,))
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="strict")
    return {"status": "logged out"}


@router.get("/v1/me")
def me(person: Reviewer) -> Person:
    return person


ReviewerId = Annotated[int, Path(ge=1, le=2**31 - 1)]
NOT_THIS_ONE = HTTPException(404, "No such active person, or it is you")


class NewReviewer(Body):
    name: str = Field(min_length=1, max_length=80)
    role: Literal["reviewer", "owner"]


class Active(Body):
    active: bool


@router.get("/v1/reviewers")
def team(_: Owner, who: Session, request: Request) -> list[dict[str, Any]]:
    with request.app.state.pool.connection() as db:
        rows: list[dict[str, Any]] = db.execute("SELECT * FROM khti.team(%s)", (who,)).fetchall()
    return rows


@router.post("/v1/reviewers", status_code=201)
def add_reviewer(_: Owner, who: Session, body: NewReviewer, request: Request) -> dict[str, Any]:
    if text.has_bad_characters(body.name):
        raise HTTPException(422, "The name has characters that are not text")
    code = secrets.token_urlsafe(32)
    try:
        with request.app.state.pool.connection() as db:
            row = db.execute(
                "SELECT khti.add_reviewer(%s, %s, %s, %s) AS id",
                (who, body.name, body.role, _hash(code)),
            ).fetchone()
    except UniqueViolation:
        raise HTTPException(409, "This name is already used") from None
    return {"id": row["id"], "setup_code": code}


@router.post("/v1/reviewers/{reviewer_id}/reset")
def reset(_: Owner, who: Session, reviewer_id: ReviewerId, request: Request) -> dict[str, str]:
    code = secrets.token_urlsafe(32)
    with request.app.state.pool.connection() as db:
        row = db.execute(
            "SELECT khti.reset_reviewer(%s, %s, %s) AS ok", (who, reviewer_id, _hash(code))
        ).fetchone()
    if not row["ok"]:
        raise NOT_THIS_ONE
    return {"setup_code": code}


@router.post("/v1/reviewers/{reviewer_id}/active")
def set_active(
    _: Owner, who: Session, reviewer_id: ReviewerId, body: Active, request: Request
) -> dict[str, bool]:
    with request.app.state.pool.connection() as db:
        row = db.execute(
            "SELECT khti.set_active(%s, %s, %s) AS ok", (who, reviewer_id, body.active)
        ).fetchone()
    if not row["ok"]:
        raise NOT_THIS_ONE
    return {"active": body.active}


@router.get("/v1/account-log")
def account_log(
    _: Owner, request: Request, limit: Annotated[int, Query(ge=1, le=100)] = 50
) -> list[dict[str, Any]]:
    with request.app.state.pool.connection() as db:
        rows: list[dict[str, Any]] = db.execute(
            """SELECT l.id, l.at, r.name, b.name AS by, l.event FROM khti.account_log l
               JOIN khti.reviewer r ON r.id = l.reviewer_id
               LEFT JOIN khti.reviewer b ON b.id = l.by_id ORDER BY l.id DESC LIMIT %s""",
            (limit,),
        ).fetchall()
    return rows
