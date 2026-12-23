# Evaluation

`khti eval` scores each YARA rule on the harmless samples in `src/khti/samples.py`.

These samples are synthetic and few. The numbers only show that the rules work as written.
They do **not** show real-world accuracy. A test on a large set of clean files is in `TODO.md`.

## Accuracy of the message check

`npm run accuracy` runs the website's own message check on a table of real messages. It counts
scams caught, scams missed and false alarms. It works offline and never opens a link.

1. Fill in `eval/private/messages.csv`. Git ignores this folder, so messages are never published.
2. In `web/`, run `npm run accuracy`. For another table: `npm run accuracy -- PATH`

| Column | Value |
|---|---|
| id | your own short name, such as `s001`. Results show only this |
| label | `scam` or `normal`. Decide this yourself, **before** you run the check |
| language | `km`, `en` or `mixed` |
| source | where it came from, such as `family` or `public post`. No names. `SAMPLE` rows are left out |
| text | the whole message |

Rules for the text:
- Get permission from the person who received it. Never use employer or client data.
- Replace names with `X`, phone and account numbers with `000`, and codes with `000000`. Keep amounts
  of money. The command stops if it sees a likely number or email address, but it cannot find names.
- Write dangerous links as `hxxps://bad[.]example`.
- In Excel, save as **CSV UTF-8**. Other formats destroy Khmer letters.

For an honest number:
- Collect at least 100 scam and 100 normal messages, in both languages.
- Add hard normal messages: real OTP messages, bank notices, deliveries, and family asking for money.
- Do not pick messages because the check gets them right or wrong.
- If you improve the check with some messages, measure it again on **new** ones.
