# KH-ThreatIntel

A defensive project that helps people in Cambodia recognise phishing and malware before they open it.
It also gives security teams detection rules and a clear format for threat reports.

This is a personal project by Sroas Thavrith. It is not affiliated with or endorsed by any employer
or client.

**Preview:** https://thavrith-99.github.io/KH-ThreatIntel/en/

**Status:** in development. The website is online as a preview, but not launched. First report: [How 11 recent malware files were
named](reports/KHTI-2026-001/report.md), a small study of public data.

| Check a link, message, file or QR code | A result, with the reasons |
|---|---|
| ![Landing page of the website](docs/images/landing.png) | ![Result with warning signs for a made-up message](docs/images/result.png) |

The dashboard for reviewers, for local use only. **All data in this picture is made up:**

![Dashboard with made-up scam reports](docs/images/dashboard.png)

## My role

I own and maintain this project. I set its goal and safety rules, choose what is built, test the website,
and decide what is published.

AI assistance was used to write code, text and tests in this project. A person must review
all findings and Khmer text before they are published.

## What works today

- **Website** (`web/`): checks links, messages, files, Android apps (APK) and QR codes in Khmer and
  English. Everything runs in the browser. Nothing is uploaded, opened or logged
- **Rules** (`rules/`): 2 YARA and 3 Sigma rules, and an example for Wazuh
- **khti** (`src/khti/`): command line that checks the data and rules, scans files, and exports CSV, JSON
  and STIX 2.1
- **Server** (`server/`): database, API and review dashboard for scam reports, with passkey login, two
  roles and an activity log. For local use with made-up data only
- **Tests**: unit, browser, accessibility, database and API tests, and security scans in CI

## Limits

- "Not found" never means that something is safe
- The threat list has only 8 entries, all from public research. We have not analysed a malware file
  ourselves yet
- The rules were tested on harmless, made-up samples and a few public file names. Their real-world accuracy is not known
- The accuracy of the message check on real messages has not been measured
- The Khmer text still needs a review by a native speaker
- Only the public website is online, as a preview. The server is not. Neither has had an independent
  security review

## Next steps

1. Publish our own analysis of one malware file, with evidence from a separate VM
2. Test the rules on a large set of clean files
3. Finish the Khmer review, and measure the message check on real messages, shared with permission
4. Get a security review before the website is launched or the server goes online

The full list is in [TODO.md](TODO.md).

## Licence and contact

Copyright (c) 2026 Sroas Thavrith. All rights reserved. The detection rules and indicators have
their own terms in [LICENSE](LICENSE).

To report a security problem or ask for a correction, see [SECURITY.md](SECURITY.md).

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

Data format: [docs/data-format.md](docs/data-format.md). Local server: [server/README.md](server/README.md).
