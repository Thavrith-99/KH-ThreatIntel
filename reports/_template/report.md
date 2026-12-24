<!-- TEMPLATE. Not a finding. Replace every TODO with your own evidence from the separate analysis VM.
     Never add the malware file, a working link to it, personal data, or employer or client data.
     If you do not know something, write "Not confirmed" or "Not tested". -->

## 1. Summary
TODO: 3-4 sentences. What is this file, and why is it dangerous?

## 2. Sample

| Field | Value |
|---|---|
| File name | TODO |
| SHA-256 | TODO |
| Size | TODO bytes |
| File type | TODO |
| Source | TODO: such as MalwareBazaar, with the date it was first seen there |
| Date of this analysis | TODO |

TODO: say honestly if the sample has no known link to Cambodia.

## 3. The trick
TODO: how it looks like a document: icon, name, double ending. Add a screenshot: `![What it shows](images/icon.png)`

## 4. Static analysis
The file was studied without running it. TODO: change this sentence if you did run it.

| Check | Result | Tool and version |
|---|---|---|
| Compile time (can be false) | TODO | TODO |
| Signature | TODO | TODO |
| Packed or not | TODO | TODO |
| Important imports | TODO | TODO |
| Useful text strings | TODO | TODO |

## 5. What it may do

| What the evidence suggests | Evidence | Confidence | ATT&CK |
|---|---|---|---|
| TODO | TODO | low, medium or high | TODO |

**Not confirmed:** TODO

## 6. Detection
TODO: name of the rule in `rules/yara/`, and why it uses these strings.

| Test | Files | Found |
|---|---|---|
| This sample | 1 | TODO |
| Clean Windows files | TODO | TODO |

## 7. Indicators
TODO: hashes, and defanged domains such as `bad[.]example`. For each address: owned by the attacker, or a
normal shared service? Add them to `indicators/indicators.csv` with this report ID.

## 8. How to stay safe
TODO: simple advice in English.

TODO: the same advice in Khmer (needs native review).

## 9. Sources and limits
**Sources.** Credit only. These are not our findings. Do not say that our sample is related without evidence.

- TODO: the page of the sample
- Cambodianess, "One Click, Total Control: Cambodia Warns of Telegram Malware Surge", 14 July 2026.
  https://cambodianess.com/article/one-click-total-control-cambodia-warns-of-telegram-malware-surge
  It lists risky file types such as `.exe` and `.scr`. It names no malicious files.
- Khmer Times, "Cambodia warns of malicious telegram links, files and account theft".
  https://www.khmertimeskh.com/501979323/cambodia-warns-of-malicious-telegram-links-files-and-account-theft/
  TODO: the owner must read it. The site blocked our automated reading, so the names in our YARA rule
  come from a search summary.
- Darrel Virtusio and Subhajeet Singha, Acronis Threat Research Unit, "Cambodia-focused cluster
  uses multistage infection chain with localized lures", 26 August 2026.
  https://www.acronis.com/en/tru/posts/cambodia-focused-cluster-uses-multi-stage-infection-chain-with-localized-lures/
  It describes archives with Cambodian lures that lead to SparkRAT. It does **not** mention
  Telegram, and the authors did not see how the files were delivered.

**Limits.** TODO: what was not tested, and what we do not know.
