# Dashboard design (V2)

Status: **design**. The working dashboard is in `server/web/` and uses the local database. This prototype
stays as the plan for the parts that are not built yet, such as the public form. It uses made-up data.

Open it from the project folder:

    python -m http.server 4322 --bind 127.0.0.1

Then go to `http://127.0.0.1:4322/design/dashboard/`.

## What it is for

One reviewer sees what people report, decides what is a real threat, and keeps a record of why.

| Page | Question it answers |
|---|---|
| Overview | What is new, what is rising, and what waits too long? |
| Review | Is this item a real threat, and what is the evidence? |
| Activity log | Who decided what, when and why? |
| User form | What do people send us, and what do we keep? |

## From a report to the website

1. A person sends a link, Telegram name, message or file name on a **separate** form. The Check page
   still sends nothing.
2. The server refuses text with likely phone numbers, account numbers, codes or email addresses.
3. It stores the text, runs our own checker on it, and joins it with equal reports. It never opens a link.
4. The reviewer approves, rejects or asks for evidence. A reason is always required.
5. Approved items go to a **draft** CSV. The owner checks it, runs `khti validate`, and publishes it.
   Nothing is published automatically, even after 1,000 reports, because people can send false reports
   to harm a real business.

## Data

| Table | Fields |
|---|---|
| item | id, kind, value, value_hash, type, language, status, signs, created_day |
| report | id, item_id, source_app, day |
| decision | id, item_id, reviewer_id, action, reason, confidence, time |
| reviewer | id, name, role, passkey |

- `decision` only accepts new rows. The app's database user cannot change or delete them.
- Rejected items are deleted after 90 days, and waiting items after 180 days. (To be confirmed.)
- IP addresses are used in memory to limit spam, for at most one hour. They are never stored with a report.
- No files are accepted.

## Security

- **Two separate parts.** The public form can only add reports. The dashboard has its own address and
  is reached through a VPN or an access gateway, not the open internet.
- **Login:** passkey only. No passwords. Sessions end after 30 minutes without use.
- **Roles:** reviewer (decide) and owner (decide, manage reviewers, export).
- **Reports are hostile text.** Show them as text only, defanged, never as a link or HTML. Protect CSV
  exports from spreadsheet formulas.
- **Spam:** limits per address and in total, a size limit of 2,000 characters, and a hidden trap field.
  No third-party CAPTCHA.
- Strict content policy, protection against forged requests, encrypted backups, tested restore.
- The server is fully separate from the malware analysis VM.
- An OWASP ASVS level 2 review before launch.

## How to build it

FastAPI, PostgreSQL and Docker Compose behind an HTTPS proxy, as in the project plan. `src/khti/models.py`
is reused for approved items. The checker is TypeScript, so a small Node service with no network access
runs it. That keeps one set of rules for the website and the server.

1. Database, API and tests
2. Login, roles and activity log
3. Review and Overview pages
4. Public form, spam limits and new privacy text in Khmer and English
5. Security review, backups and monitoring, then a private trial with invited people

## Decisions for the owner

1. Approval to start V2
2. A host for the server, and who pays for it
3. Who reviews reports, and how fast? A form that nobody reads harms trust
4. How long to keep reports
5. Legal advice on storing messages from the public in Cambodia
6. Employer's written permission also covers collecting reports
