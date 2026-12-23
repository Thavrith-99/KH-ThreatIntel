"""Public API. It can add a scam report and read published data. It cannot read any report."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import FastAPI, HTTPException, Request
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from khti.csv_io import load_indicators
from khti.models import Indicator, Report
from khti.reports_io import load_reports
from khti_server import lookup, text
from khti_server.limits import Limiter
from khti_server.web import make_app

DAILY_LIMIT = 500
PER_HOUR = 5
NOTE = "Not found does not mean it is safe."


def _start(app: FastAPI) -> None:
    root = Path(os.environ.get("KHTI_DATA", "."))
    indicators, e1 = load_indicators(root / "indicators" / "indicators.csv")
    reports, e2 = load_reports(root / "reports")
    if e1 or e2:
        raise RuntimeError(f"published data has {len(e1) + len(e2)} problems: run khti validate")
    app.state.indicators, app.state.reports = indicators, reports
    app.state.limiter = Limiter(PER_HOUR)


app = make_app("KH-ThreatIntel public API", _start)


def _clean(value: str) -> str:
    if text.has_bad_characters(value):
        raise ValueError("has characters that are not text")
    return value


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ScamReport(Body):
    value: Annotated[str, Field(min_length=3, max_length=2000), AfterValidator(_clean)]
    category: Literal["bank", "job", "money", "account", "file", "other"]
    source_app: Literal["telegram", "sms", "facebook", "email", "other"]
    agree: Literal[True]
    # People never see this field. Only a spam program fills it in.
    website: str = Field(default="", max_length=200)


class Lookup(Body):
    value: Annotated[str, Field(min_length=3, max_length=2048), AfterValidator(_clean)]


@app.post("/v1/scam-reports", status_code=202)
def add_scam_report(body: ScamReport, request: Request) -> dict[str, str]:
    thanks = {"status": "received"}
    kind = text.kind_of(body.value)
    if text.looks_private(text.private_part(kind, body.value)):
        raise HTTPException(
            422, "Remove phone numbers, account numbers, codes and email addresses first."
        )
    if body.website:
        return thanks
    address = request.client.host if request.client else "unknown"
    if not request.app.state.limiter.allow(address):
        raise HTTPException(429, "Too many reports. Try again in one hour.")
    with request.app.state.pool.connection() as db:
        row = db.execute(
            "SELECT khti.add_report(%s, %s, %s, %s, %s, %s, %s) AS added",
            (
                kind,
                body.value,
                text.value_hash(kind, body.value),
                text.language_of(body.value),
                body.category,
                body.source_app,
                DAILY_LIMIT,
            ),
        ).fetchone()
    if not row["added"]:
        raise HTTPException(503, "We cannot take more reports today. Try again tomorrow.")
    return thanks


def _public(i: Indicator) -> dict[str, Any]:
    return {**i.model_dump(mode="json", exclude={"value"}), "value": i.defanged()}


# POST, because the value of a GET request ends up in logs and browser history.
@app.post("/v1/lookup")
def look_up(body: Lookup, request: Request) -> dict[str, Any]:
    found = lookup.find(body.value, request.app.state.indicators)
    return {"found": bool(found), "indicators": [_public(i) for i in found], "note": NOTE}


@app.get("/v1/reports")
def reports(request: Request) -> list[Report]:
    listed: list[Report] = request.app.state.reports
    return listed


@app.get("/v1/reports/{report_id}")
def report(report_id: str, request: Request) -> dict[str, Any]:
    for r in request.app.state.reports:
        if r.id == report_id:
            listed = [i for i in request.app.state.indicators if i.report_id == r.id]
            return {**r.model_dump(mode="json"), "indicators": [_public(i) for i in listed]}
    raise HTTPException(404, "No such report")
