"""Settings that both APIs share."""

from __future__ import annotations

import os
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from khti.csv_io import load_indicators
from khti.models import Indicator, Report
from khti.reports_io import load_reports

MAX_BODY = 32 * 1024
HEADERS = [
    (b"cache-control", b"no-store"),
    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
    (b"referrer-policy", b"no-referrer"),
    (b"x-content-type-options", b"nosniff"),
]
Pool = ConnectionPool[Any]


class Guard:
    """Refuses large bodies, also when the size is not announced, and adds security headers."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                message["headers"] = [*message.get("headers", []), *HEADERS]
            await send(message)

        body = b""
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body += message.get("body", b"")
            if len(body) > MAX_BODY:
                too_large = JSONResponse({"detail": "Too large"}, 413)
                await too_large(scope, receive, with_headers)
                return
            if not message.get("more_body"):
                break
        sent = False

        async def replay() -> Message:
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}

        await self.app(scope, replay, with_headers)


async def _bad_request(_: Request, error: Exception) -> JSONResponse:
    """Say which field is wrong, but never repeat what the person sent."""
    if not isinstance(error, RequestValidationError):
        raise error
    problems = [
        {"field": ".".join(str(p) for p in e["loc"][1:]), "problem": e["msg"]}
        for e in error.errors()
    ]
    return JSONResponse({"detail": problems}, 422)


def load_published() -> tuple[list[Indicator], list[Report]]:
    root = Path(os.environ.get("KHTI_DATA", "."))
    indicators, e1 = load_indicators(root / "indicators" / "indicators.csv")
    reports, e2 = load_reports(root / "reports")
    if e1 or e2:
        raise RuntimeError(f"published data has {len(e1) + len(e2)} problems: run khti validate")
    return indicators, reports


def _connect() -> Pool:
    # The address, user and password come from the standard PG* variables.
    return ConnectionPool(
        "", min_size=1, max_size=5, timeout=5, open=False, kwargs={"row_factory": dict_row}
    )


def make_app(title: str, start: Callable[[FastAPI], None]) -> FastAPI:
    def lifespan(app: FastAPI) -> AbstractAsyncContextManager[None]:
        @asynccontextmanager
        async def run() -> AsyncIterator[None]:
            start(app)
            app.state.pool = _connect()
            app.state.pool.open(wait=True, timeout=30)
            try:
                yield
            finally:
                app.state.pool.close()

        return run()

    # The built-in pages load scripts from another website, so they are off.
    app = FastAPI(title=title, docs_url=None, redoc_url=None, lifespan=lifespan)
    hosts = os.environ.get("KHTI_HOSTS", "127.0.0.1,localhost").split(",")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts, www_redirect=False)
    app.add_middleware(Guard)
    app.add_exception_handler(RequestValidationError, _bad_request)

    @app.get("/health")
    def health(request: Request) -> dict[str, str]:
        with request.app.state.pool.connection() as db:
            db.execute("SELECT 1")
        return {"status": "ok"}

    return app


Row = DictRow
