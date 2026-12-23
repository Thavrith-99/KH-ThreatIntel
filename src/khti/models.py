"""Data contracts for indicators, rules and reports."""

from __future__ import annotations

import ipaddress
import re
from datetime import date
from enum import StrEnum
from typing import Literal, Self
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

_SHA256_RE = re.compile(r"[a-f0-9]{64}")
_LABEL_RE = re.compile(r"[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?")
_REPORT_ID = r"^[A-Za-z0-9][A-Za-z0-9-]{2,79}$"
_ATTACK_ID = r"^T\d{4}(\.\d{3})?$"
_UNSAFE_CHARS = re.compile(
    r"[\x00-\x20\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff'\"\\<>]"
)


class IndicatorType(StrEnum):
    DOMAIN = "domain"
    URL = "url"
    SHA256 = "sha256"
    IP = "ip"


class Confidence(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class Status(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    DISPUTED = "disputed"


class Origin(StrEnum):
    SAMPLE = "sample"
    PUBLIC_RESEARCH = "public-research"
    OUR_FINDING = "our-finding"


def is_domain(value: str) -> bool:
    labels = value.split(".")
    return (
        len(value) <= 253
        and len(labels) >= 2
        and all(_LABEL_RE.fullmatch(label) for label in labels)
        and not labels[-1].isdigit()
    )


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Indicator(Strict):
    type: IndicatorType
    value: str = Field(min_length=1, max_length=2048)
    first_seen: date
    last_seen: date
    source: str = Field(min_length=1, max_length=500)
    confidence: Confidence
    report_id: str = Field(pattern=_REPORT_ID)
    status: Status
    origin: Origin

    @field_validator("source")
    @classmethod
    def _no_formula(cls, v: str) -> str:
        if v[0] in "=+-@\t\r":
            raise ValueError("must not start with a spreadsheet formula character")
        return v

    @model_validator(mode="after")
    def _check(self) -> Self:
        if _UNSAFE_CHARS.search(self.value):
            raise ValueError("value has spaces, quotes, control or invisible characters")
        if self.type is not IndicatorType.URL and self.value != self.value.lower():
            raise ValueError("value must be lower case")
        if self.type is IndicatorType.SHA256 and not _SHA256_RE.fullmatch(self.value):
            raise ValueError("invalid SHA-256")
        if self.type is IndicatorType.DOMAIN and not is_domain(self.value):
            raise ValueError("invalid domain (use lower-case punycode)")
        if self.type is IndicatorType.IP:
            ipaddress.ip_address(self.value)
        if self.type is IndicatorType.URL:
            parts = urlsplit(self.value)
            if parts.scheme not in ("http", "https") or not parts.hostname:
                raise ValueError("URL must be http(s) with a host")
        if self.last_seen < self.first_seen:
            raise ValueError("last_seen is before first_seen")
        return self

    def defanged(self) -> str:
        if self.type is IndicatorType.SHA256:
            return self.value
        return re.sub(r"^http", "hxxp", self.value).replace(".", "[.]").replace(":", "[:]")


class Rule(Strict):
    id: str = Field(min_length=1)
    author: str = Field(min_length=1)
    date: date
    description: str = Field(min_length=1)
    reference: str = Field(min_length=1)
    attack_id: str = Field(pattern=_ATTACK_ID)
    known_false_positives: str = Field(min_length=1)
    rule_type: Literal["yara", "sigma"]


class Report(Strict):
    id: str = Field(pattern=_REPORT_ID)
    title: str = Field(min_length=1)
    title_km: str = Field(min_length=1)
    date: date
    summary: str = Field(min_length=1)
    summary_km: str = Field(min_length=1)
    origin: Origin
    khmer_reviewed: bool = False
