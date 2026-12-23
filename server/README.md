# Server (V2)

Status: **for this computer only**. Database and API. No hosting, no real reports, no passkey login yet.

    python server/setup.py                                   # once: makes server/.env with new secrets
    docker compose -f server/compose.yaml up -d --build --wait
    docker compose -f server/compose.yaml down               # stop. The data is kept

Made-up reports to look at (in PowerShell, use `Get-Content server/db/sample.sql | docker exec ...`):

    docker exec -i khti-server-db-1 psql -q -U postgres -d khti < server/db/sample.sql

## Two APIs

| Public, port 8000 | |
|---|---|
| `POST /v1/scam-reports` | send a link, message, Telegram name or file name |
| `POST /v1/lookup` | look up a link, domain, IP address or SHA-256 in our published list |
| `GET /v1/reports`, `/v1/reports/{id}` | read our published reports |

| Reviewer, port 8001, needs the token | |
|---|---|
| `GET /v1/items`, `/v1/items/{id}` | what people sent, equal reports joined |
| `POST /v1/items/{id}/decisions` | approve, reject, ask for evidence, or send back. A reason is required |
| `GET /v1/decisions` | activity log |
| `GET /v1/overview` | numbers for the dashboard |

Approving does not publish anything.

## Rules that hold even if an API is broken into

- The public API's database user can only add a report. It cannot read one.
- The reviewer API's user can add a decision, but cannot change or delete one.
- The database and both APIs have no way to reach the internet, so they cannot open a link.
- The proxy, the only part with internet access, cannot reach the database and holds no passwords.

A person who controls the database superuser can still change everything. That password is only in `.env`.

## Limits

5 reports an hour for each address, 500 a day in total, 2,000 characters each. Addresses are kept in
memory for one hour at most, never in the database or the logs. A restart forgets them.

## Tests

    docker compose -f server/compose.test.yaml run --build --rm tests
    docker compose -f server/compose.test.yaml down

## Lock the packages again

In a Linux container with `pip-tools`, in this folder:

    pip-compile --generate-hashes --strip-extras -o requirements.txt requirements.in
    pip-compile --allow-unsafe --generate-hashes --strip-extras -o requirements-dev.txt requirements-dev.in

## Not done yet

- Passkey login, roles and more than one reviewer. The token is only for local work
- The dashboard still uses its own made-up data. It is not connected
- The scam checker does not look at new items, so `signs` is empty
- The public form on the website, and new privacy text
- Deleting old reports, backups, monitoring and HTTPS
- A way to change the tables later without losing data. `db/` only runs on a new, empty database
- Newer PostgreSQL and Caddy images. On 2026-12-23 Trivy found 14 and 13 high-severity problems with a
  fix in the versions used here
