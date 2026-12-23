"""Reviewer API, for the dashboard. Everything except the login itself needs a session."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import FastAPI, HTTPException, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator

from khti.models import Indicator
from khti_server import text
from khti_server.limits import Limiter
from khti_server.login import Challenges, Reviewer, SameOrigin, Session, local_token, router
from khti_server.web import load_published, make_app

Status = Literal["waiting", "evidence", "approved", "rejected"]
Category = Literal["bank", "job", "money", "account", "file", "other"]
ItemId = Annotated[int, Path(ge=1, le=2**62)]


def _start(app: FastAPI) -> None:
    app.state.indicators = load_published()[0]
    app.state.local_token = local_token()
    app.state.challenges = Challenges()
    app.state.login_limiter = Limiter(60)


app = make_app("KH-ThreatIntel reviewer API", _start)
app.add_middleware(SameOrigin)
app.include_router(router)

# The type of an item is the one that most people chose.
ITEMS = """
SELECT i.id, i.kind, i.value, i.language, i.status, r.reports, r.category,
       r.source_app, r.first_day, r.last_day, khti.today() - r.first_day AS waiting_days
FROM khti.item i JOIN LATERAL (
  SELECT count(*) AS reports, mode() WITHIN GROUP (ORDER BY category) AS category,
         mode() WITHIN GROUP (ORDER BY source_app) AS source_app,
         min(day) AS first_day, max(day) AS last_day
  FROM khti.report WHERE item_id = i.id
) r ON true
"""
ORDER = {
    "reports": "reports DESC, id",
    "oldest": "first_day, id",
    "newest": "last_day DESC, id DESC",
}


def _item(row: dict[str, Any]) -> dict[str, Any]:
    return {**row, "value": text.shown(row["kind"], row["value"])}


@app.get("/v1/indicators")
def indicators(_: Reviewer, request: Request) -> list[Indicator]:
    """Our published list, for the checker in the dashboard."""
    listed: list[Indicator] = request.app.state.indicators
    return listed


@app.get("/v1/items")
def items(
    _: Reviewer,
    request: Request,
    status: Status | None = None,
    category: Category | None = None,
    search: Annotated[str, Query(max_length=200)] = "",
    order: Literal["reports", "oldest", "newest"] = "reports",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
) -> dict[str, Any]:
    if text.has_bad_characters(search):
        raise HTTPException(422, "Search has characters that are not text")
    # A reviewer may paste a value as we show it.
    words = search.strip().replace("[.]", ".").replace("hxxp", "http")
    where = """
      WHERE (%(status)s::text IS NULL OR status = %(status)s)
        AND (%(category)s::text IS NULL OR category = %(category)s)
        AND (%(words)s = '' OR strpos(lower(value), lower(%(words)s)) > 0)
    """
    values = {
        "status": status,
        "category": category,
        "words": words,
        "limit": limit,
        "offset": offset,
    }
    # Only fixed text from this file is joined into the query. Values are always passed separately.
    query = f"""SELECT *, count(*) OVER () AS total FROM ({ITEMS}) x {where}
                ORDER BY {ORDER[order]} LIMIT %(limit)s OFFSET %(offset)s"""  # noqa: S608  # nosec B608
    with request.app.state.pool.connection() as db:
        rows = db.execute(query, values).fetchall()
        today = db.execute("SELECT khti.today() AS day").fetchone()["day"]
    total = rows[0]["total"] if rows else 0
    return {
        "total": total,
        "today": today,
        "items": [_item({k: v for k, v in r.items() if k != "total"}) for r in rows],
    }


DECISIONS = """
SELECT d.id, d.item_id, v.name AS reviewer, d.action, d.reason, d.confidence, d.decided_at
FROM khti.decision d JOIN khti.reviewer v ON v.id = d.reviewer_id
"""


@app.get("/v1/items/{item_id}")
def item(_: Reviewer, item_id: ItemId, request: Request) -> dict[str, Any]:
    with request.app.state.pool.connection() as db:
        row = db.execute(f"{ITEMS} WHERE i.id = %s", (item_id,)).fetchone()  # nosec B608
        if not row:
            raise HTTPException(404, "No such item")
        history = db.execute(
            f"{DECISIONS} WHERE d.item_id = %s ORDER BY d.id DESC",  # nosec B608
            (item_id,),
        ).fetchall()
    return {**_item(row), "history": history}


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    action: Status
    reason: str = Field(min_length=3, max_length=2000)
    confidence: Literal["low", "medium", "high"] | None = None

    @model_validator(mode="after")
    def _check(self) -> Decision:
        if text.has_bad_characters(self.reason):
            raise ValueError("reason has characters that are not text")
        if (self.action == "approved") != (self.confidence is not None):
            raise ValueError("choose a confidence when you approve, and only then")
        return self


# Approving does not publish anything. It only changes the status here.
@app.post("/v1/items/{item_id}/decisions", status_code=201)
def decide(
    _: Reviewer, who: Session, item_id: ItemId, body: Decision, request: Request
) -> dict[str, str]:
    with request.app.state.pool.connection() as db:
        row = db.execute(
            "SELECT khti.decide(%s, %s, %s, %s, %s) AS saved",
            (who, item_id, body.action, body.reason, body.confidence),
        ).fetchone()
    if not row["saved"]:
        raise HTTPException(404, "No such item")
    return {"status": body.action}


@app.get("/v1/decisions")
def decisions(
    _: Reviewer,
    request: Request,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    before: Annotated[int, Query(ge=1, le=2**62)] = 2**62,
) -> list[dict[str, Any]]:
    """The activity log, newest first. For older entries, send the last id as `before`."""
    with request.app.state.pool.connection() as db:
        rows: list[dict[str, Any]] = db.execute(
            f"{DECISIONS} WHERE d.id < %s ORDER BY d.id DESC LIMIT %s",  # nosec B608
            (before, limit),
        ).fetchall()
    return rows


@app.get("/v1/overview")
def overview(
    _: Reviewer,
    request: Request,
    days: Annotated[int, Query(ge=1, le=90)] = 14,
    category: Category | None = None,
) -> dict[str, Any]:
    values = {"days": days, "category": category}
    with request.app.state.pool.connection() as db:
        per_day = db.execute(
            """SELECT d::date AS day, count(r.id) AS reports
               FROM generate_series(khti.today() - %(days)s + 1, khti.today(), '1 day') d
               LEFT JOIN khti.report r ON r.day = d::date
                 AND (%(category)s::text IS NULL OR r.category = %(category)s)
               GROUP BY d ORDER BY d""",
            values,
        ).fetchall()
        by_category = db.execute(
            """SELECT category, count(*) AS reports FROM khti.report
               WHERE day > khti.today() - %(days)s GROUP BY category
               ORDER BY reports DESC, category""",
            values,
        ).fetchall()
        before = db.execute(
            """SELECT count(*) AS n FROM khti.report
               WHERE day <= khti.today() - %(days)s AND day > khti.today() - 2 * %(days)s
                 AND (%(category)s::text IS NULL OR category = %(category)s)""",
            values,
        ).fetchone()
        by_status = db.execute(
            "SELECT status, count(*) AS items FROM khti.item GROUP BY status"
        ).fetchall()
        rising = db.execute(
            """SELECT i.id, i.kind, i.value, i.status, x.now, x.was FROM (
                 SELECT item_id, count(*) FILTER (WHERE day > khti.today() - 3) AS now,
                        count(*) FILTER (WHERE day <= khti.today() - 3) AS was
                 FROM khti.report WHERE day > khti.today() - 6 GROUP BY item_id
               ) x JOIN khti.item i ON i.id = x.item_id
               WHERE x.now >= 3 AND x.now > x.was ORDER BY x.now - x.was DESC, i.id LIMIT 5"""
        ).fetchall()
        wait = db.execute(
            """SELECT coalesce(khti.today() - min(r.day), 0) AS days
               FROM khti.report r JOIN khti.item i ON i.id = r.item_id
               WHERE i.status = 'waiting'"""
        ).fetchone()
    return {
        "per_day": per_day,
        "reports": sum(r["reports"] for r in per_day),
        "reports_before": before["n"],
        "by_category": by_category,
        "by_status": {r["status"]: r["items"] for r in by_status},
        "rising": [_item(r) for r in rising],
        "longest_wait": wait["days"],
    }
