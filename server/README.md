# Server (V2)

Status: **for this computer only**. Database, API, passkey login
and dashboard. No hosting, no real reports.

    python server/setup.py                                   # once: makes server/.env with new secrets
    docker compose -f server/compose.yaml up -d --build --wait
    docker compose -f server/compose.yaml down               # stop. The data is kept

Made-up reports to look at (in PowerShell, use `Get-Content server/db/sample.sql | docker exec ...`):

    docker exec -i khti-server-db-1 psql -q -U postgres -d khti < server/db/sample.sql

## Log in

1. Get a setup code. It works once, for 15 minutes:

       docker exec khti-server-db-1 psql -U postgres -d khti -Atc "SELECT khti.owner_code()"

2. Open http://localhost:8001. On a browser that was used before, choose **Set it up with a code**.
3. Paste the code, then use your fingerprint, face or PIN. The dashboard opens.

Do the same to add a second passkey, or when you lose the first one. An owner can add other people on the
same page. A session ends after 30 minutes without use, and after 12 hours in any case.

A database made before the login existed needs this once (in PowerShell, use `Get-Content ... |`):

    docker exec -i khti-server-db-1 psql -1 -U postgres -d khti < server/db/003_login.sql

### Without a login

Only for made-up data on your own computer. Everybody who uses this computer can then open the dashboard,
and each decision is saved under the name "Owner". Once:

    docker exec -i khti-server-db-1 psql -q -U postgres -d khti < server/db/local_no_login.sql

Then start it with both files:

    docker compose -f server/compose.yaml -f server/compose.nologin.yaml up -d --wait

To get the login back, start it with `server/compose.yaml` only. The no-login mode refuses to start for
any address other than `http://localhost`.

## Two APIs

| Public, port 8000 | |
|---|---|
| `POST /v1/scam-reports` | send a link, message, Telegram name or file name |
| `POST /v1/lookup` | look up a link, domain, IP address or SHA-256 in our published list |
| `GET /v1/reports`, `/v1/reports/{id}` | read our published reports |

| Reviewer, port 8001, needs a login | |
|---|---|
| `GET /v1/items`, `/v1/items/{id}` | what people sent, equal reports joined |
| `POST /v1/items/{id}/decisions` | approve, reject, ask for evidence, or send back. A reason is required |
| `GET /v1/decisions` | activity log |
| `GET /v1/overview` | numbers for the dashboard |
| `/v1/reviewers`, `GET /v1/account-log` | owners only: manage people, and see who logged in |

Approving does not publish anything.

## Rules that hold even if an API is broken into

- The public API's database user can only add a report. It cannot read one.
- The reviewer API's user can add a decision, but cannot change or delete one.
- The database itself checks the session for each decision and for managing people.
- Codes and sessions are stored only as hashes. There are no passwords to steal.
- The database and both APIs have no way to reach the internet, so they cannot open a link.
- The proxy, the only part with internet access, cannot reach the database and holds no passwords.

A person who controls the database superuser can still change everything. That password is only in `.env`.

## Dashboard and scam checker

The dashboard is TypeScript, in `web/src/dashboard/`. It has no framework. After a change there or in the
website's checker, run `npm run dashboard` in `web/` to update `server/web/app.js`. CI fails when that file
is out of date.

It uses the checker of the website, in the reviewer's browser. The server does not run it, and nothing is
stored: the `signs` column stays empty.

## Limits

5 reports an hour for each address, 500 a day in total, 2,000 characters each. Addresses are kept in
memory for one hour at most, never in the database or the logs. A restart forgets them.

## Tests

    docker compose -f server/compose.test.yaml run --build --rm tests
    docker compose -f server/compose.test.yaml down

Dashboard, in a real browser with a temporary database. Stop your own server first, because it uses the same
ports. In `web/`:

    npm run e2e:dashboard

## Lock the packages again

In a Linux container with `pip-tools`, in this folder:

    pip-compile --generate-hashes --strip-extras -o requirements.txt requirements.in
    pip-compile --allow-unsafe --generate-hashes --strip-extras -o requirements-dev.txt requirements-dev.in

## Not done yet

- Remove the no-login mode before hosting
- The public form on the website, and new privacy text
- Deleting old reports, backups, monitoring and HTTPS
- A way to change the tables later without losing data. `db/` only runs on a new, empty database
- Newer PostgreSQL and Caddy images. On 2026-12-23 Trivy found 14 and 13 high-severity problems with a
  fix in the versions used here
