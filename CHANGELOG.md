# Changelog

## Unreleased

- The owner's pull requests merge by themselves when all checks are green. Drafts do not
- The public website goes on GitHub Pages after each merge. It is still marked as not launched
- First report, KHTI-2026-001: how 11 recent malware files were named, with 8 file hashes from public research
- New Sigma and Wazuh rule for hunting: a program with a business name, started from a user folder
- The Sigma and Wazuh rules for double endings also find `.pptx`, `.jpeg`, `.rtf`, `.txt` and `.csv` names,
  `.com` and `.pif` programs, and names that hide the real ending with spaces. Tested on made-up names
- Contact address for security problems and corrections, in `SECURITY.md` and on the About page
- The rules name their author. The YARA rule for file names no longer says that the names were reported in
  Cambodia, because that is not confirmed yet
- The landing page shows, with short motion, how a scam message and a false file name work
- Newer PostgreSQL image, and a smaller Alpine image for the API
- The dashboard code is now TypeScript, with permanent browser tests
- The shield logo is back on the website, the dashboard and the sharing picture
- V2: an optional mode without a login, only for made-up data on your own computer
- V2, fourth step: the dashboard shows what the website's checker finds in each item
- V2, third step: the dashboard shows and changes the real local data. Local use only
- V2, second step: passkey login, two roles and an account log for reviewers. Local use only
- V2, first step: a database and two APIs for local use, in `server/`. Not online, and not connected to the
  website or the dashboard
- First version: website, data format, khti command line, example rules, tests, Docker and CI.
- Sample data moved to `tests/sample-data`. The public site has no sample entries, reports or draft notice.
  No indicators or reports are published yet
- The website looks inside Android apps (APK) and ZIP files, on the user's device.
- New design: light blue pages, a pink highlighter that marks what is wrong, a chat-bubble K logo and a
  full landing page. On computers a result uses the full width
- Clickable prototype and design document for the V2 dashboard, in `design/`. Not part of the website
- Licence changed from MIT to all rights reserved, before anything was published. The rules and
  indicators have their own terms
- Third QA round: job, investment and vote scams are found in Khmer and English. One weak sign gives
  a softer "Be careful". HTML and SVG files, damaged ZIP files and all sites on record are explained.
  Added the police report form and a 404 page. Every QA example is now a permanent test
- `npm run accuracy` measures the message check on a private table of real messages
- Second QA round: dangerous apps get a "High risk" result, bank names in Telegram links are found, and
  empty input, empty files and files that are not pictures are explained. The layout was tested on
  phone, foldable, sideways and tablet sizes, and the Check button is visible on first load
- QA fixes: copied names are found with hyphens, dots and in every part of the host name. Official
  bank addresses get their own result. Messages with no link are checked for scam signs in Khmer and
  English. Old results disappear when the text changes. Advice comes first, and results are shorter
- "Reports" is now "Research", and "Report a scam" is now "Get help"
- Check a whole message, a file name or a QR code. Copy a result to share it.
- Landing page, and our own navy design and K-shield logo, with the Kantumruy Pro font (SIL Open Font License 1.1) served from our own site.

### Fixed during testing

- `khti scan` reserved 100 MB of memory for every file, even small ones.
- The draft notice was outside the page landmarks, which is a problem for screen readers.
- Containers kept `pip` and `npm`, which bundle packages with known holes.
