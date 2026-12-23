"""Measure YARA rules on the harmless built-in samples."""

from __future__ import annotations

from dataclasses import dataclass

import yara

from khti.samples import SAMPLES


@dataclass(frozen=True)
class RuleScore:
    rule_id: str
    tp: int
    fn: int
    fp: int
    tn: int

    @property
    def precision(self) -> float | None:
        return self.tp / (self.tp + self.fp) if self.tp + self.fp else None

    @property
    def recall(self) -> float | None:
        return self.tp / (self.tp + self.fn) if self.tp + self.fn else None


def evaluate(rules: yara.Rules) -> list[RuleScore]:
    """Each rule is scored against its own samples and every other rule's samples."""
    scores = []
    ids = sorted({r.identifier for r in rules} | set(SAMPLES))
    for rule_id in ids:
        positive = SAMPLES.get(rule_id, ([], []))[0]
        negative = [s for _, bad in SAMPLES.values() for s in bad]
        negative += [s for other, (good, _) in SAMPLES.items() if other != rule_id for s in good]

        def hits(data: bytes, wanted: str = rule_id) -> bool:
            return any(m.rule == wanted for m in rules.match(data=data))

        tp = sum(hits(s) for s in positive)
        fp = sum(hits(s) for s in negative)
        scores.append(RuleScore(rule_id, tp, len(positive) - tp, fp, len(negative) - fp))
    return scores
