# TODO

## Needs the owner
- [ ] Native review of all Khmer text
- [ ] Open the 11 MalwareBazaar pages again and confirm the names and families in `reports/KHTI-2026-001`
- [ ] Read the Khmer Times article and confirm the four file names in the YARA rule. Its website refuses
      automated reading, and no other source that we found lists these names (checked 2026-12-24)
- [ ] IMPORTANT: confirm the bank websites in `web/src/data/brands.json`. The site now tells people that
      these addresses are official
- [ ] Confirm more official contacts by phone or browser. Only the police form was verified (2026-12-23).
      The National Bank (nbc.gov.kh) and TRC (trc.gov.kh) refused an automated check. Other websites
      list NBC 085 600 002, TRC 6789 and cybercrime police 023 726 822, but these are not confirmed
- [ ] Have the terms in `LICENSE` read by someone who knows Cambodian law
- [ ] VM evidence: `docs/evidence-checklist.md`

## Before launch
- [ ] APK check: compare the signing certificate with the official one, to find fake bank apps.
      The banks' real certificate fingerprints are needed first
- [ ] APK check: test on more real apps. So far tested on built test files and one real app
- [ ] In `web/src/data/site.json` set `launched` to true (removes `noindex`), `siteUrl` (adds the picture for link previews), `sourceUrl` (adds the
      GitHub links), and `khmerReviewed` after the review
- [ ] Check that the host sends the headers in `web/public/_headers`. Cloudflare Pages and Netlify read
      this file. GitHub Pages, which we use now, does not, so it cannot block other sites from framing the page
- [ ] Fill in `eval/private/messages.csv` with real messages (names and numbers removed), and run
      `npm run accuracy`. See `eval/README.md`
- [ ] Test the Wazuh example with `wazuh-logtest`
- [ ] Test on a real, low-cost Android phone, and with a screen reader
- [ ] Test YARA rules on a large set of clean files. Current scores use synthetic samples only
