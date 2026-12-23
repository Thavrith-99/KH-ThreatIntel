# KH-ThreatIntel

A defensive project that helps people in Cambodia recognise phishing and malware.

- **Website** (`web/`): check a link or file on a phone. Everything runs in the browser.
- **Data** (`indicators/`), **rules** (`rules/`) and **reports** (`reports/`)
- **khti** (`src/khti/`): command line for developers
- **Server** (`server/`): database and API for scam reports. In development, for local use only

Status: not launched. No indicators or reports are published yet. "Not found" never means something is safe.

Copyright (c) 2026 Sroas Thavrith. All rights reserved. The detection rules and indicators have
their own terms in [LICENSE](LICENSE).

AI assistance was used to write code, text and tests in this project. A person must review
all findings and Khmer text before they are published.

## Developers

Needs Python 3.12 and Node 22.23.4 or newer (24 is used in CI).

    python -m venv .venv
    .venv/Scripts/activate          # Linux: source .venv/bin/activate
    pip install -e ".[dev]"
    khti validate
    khti eval
    khti scan PATH
    khti export                     # run this before building the website
    khti export --samples           # made-up data for the browser tests only

    cd web
    npm ci
    npm run build && npm run preview
    npm test && npx playwright test
    npm run accuracy                # message check on your own private table, see eval/README.md

Docker (tests run with no network):

    docker compose build
    docker compose run --rm tools
    docker compose run --rm web

See [docs/data-format.md](docs/data-format.md), [SECURITY.md](SECURITY.md) and [TODO.md](TODO.md).
