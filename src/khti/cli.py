"""khti command line, for developers and analysts."""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

import typer

from khti.evaluate import evaluate
from khti.export import export_all, export_samples
from khti.scan import compile_rules, scan_path
from khti.validate import DataSet, load_all

app = typer.Typer(help="KH-ThreatIntel developer tools.", no_args_is_help=True)
Root = Annotated[Path, typer.Option("--root", help="Repository folder")]


def _printable(value: object) -> str:
    """File names are untrusted: escape control and direction characters."""
    return "".join(c if c.isprintable() else f"\\u{ord(c):04x}" for c in str(value))


def _load(root: Path, samples: bool = False) -> DataSet:
    data = load_all(root, samples)
    for problem in data.problems:
        typer.echo(f"ERROR {_printable(problem)}", err=True)
    if data.problems:
        raise typer.Exit(1)
    return data


@app.command()
def validate(root: Root = Path(".")) -> None:
    """Check rules, metadata, hashes, domains and duplicates."""
    d = _load(root)
    typer.echo(
        f"OK: {len(d.indicators)} indicators, {len(d.rules)} rules, {len(d.reports)} reports"
    )


@app.command()
def scan(path: Path, root: Root = Path(".")) -> None:
    """Static YARA scan. Exit 0: no match, 1: match, 2: some files not checked."""
    try:
        result = scan_path(path, compile_rules(root / "rules" / "yara"))
    except (FileNotFoundError, ValueError) as exc:
        typer.echo(f"ERROR {_printable(exc)}", err=True)
        raise typer.Exit(2) from exc
    for file, rule in result.matches:
        typer.echo(f"MATCH {rule} {_printable(file)}")
    for file, reason in result.skipped:
        typer.echo(f"NOT CHECKED ({_printable(reason)}) {_printable(file)}", err=True)
    typer.echo(
        f"{result.scanned} scanned, {len(result.matches)} matches, "
        f"{len(result.skipped)} not checked. No match does not mean a file is harmless."
    )
    raise typer.Exit(1 if result.matches else 2 if result.skipped else 0)


@app.command()
def export(
    root: Root = Path("."),
    samples: Annotated[bool, typer.Option(help="Write test data to web/.samples instead")] = False,
) -> None:
    """Create JSON, STIX and website data."""
    data = _load(root, samples)
    web = root / "web"
    for path in export_samples(data, web) if samples else export_all(data, root, web):
        typer.echo(f"wrote {path}")


@app.command(name="eval")
def eval_command(root: Root = Path(".")) -> None:
    """Show rule results on the built-in harmless samples."""
    typer.echo("Synthetic samples only. These numbers do not show real-world accuracy.")
    failed = False
    for s in evaluate(compile_rules(root / "rules" / "yara")):
        p, r = (("n/a" if v is None else f"{v:.2f}") for v in (s.precision, s.recall))
        typer.echo(
            f"{s.rule_id}: TP={s.tp} FN={s.fn} FP={s.fp} TN={s.tn} "
            f"precision={p} recall={r} samples={s.tp + s.fn + s.fp + s.tn}"
        )
        failed |= bool(s.fn or s.fp or not s.tp)
    raise typer.Exit(1 if failed else 0)


if __name__ == "__main__":
    app()
