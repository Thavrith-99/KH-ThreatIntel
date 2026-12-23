# Data format

`indicators/indicators.csv` is the source. `khti export` creates everything else.

| Field | Values |
|---|---|
| type | domain, url, sha256, ip |
| value | real value, not defanged. Lower case, except URLs |
| first_seen, last_seen | YYYY-MM-DD |
| source | who published it, with a link |
| confidence | low, medium, high |
| report_id | a folder in `reports/` |
| status | active (red), inactive or disputed (yellow) |
| origin | public-research, our-finding. `sample` is only allowed in `tests/sample-data/` |

A **domain** entry also matches all its subdomains. Do not list a shared service, such as a
file-sharing site, as a domain. Use a **url** entry.

If someone asks for a correction, set the status to `disputed` until it is reviewed.

A report is a folder with `meta.yml` and an optional `report.md`. Start from `reports/_template/`.

V2 can load the same models (`src/khti/models.py`) into a database. The website reads only
the exported JSON, so it does not depend on where the data is stored.
