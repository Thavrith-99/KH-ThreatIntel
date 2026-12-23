<!-- TEMPLATE. Not a finding. Replace every TODO with evidence from the owner's VM. -->
# Windows malware disguised as business files on Telegram in Cambodia

## Summary
TODO

## Delivery
TODO: how the file arrived. Remove all names, phone numbers and account names.

## Static analysis
TODO: file name, size, SHA-256, file type, compile time, signature, packer, imports.

## Behaviour
TODO

## Persistence
TODO

## Network activity
TODO: defanged addresses only.

## ATT&CK mapping
| ID | Technique | Evidence |
|---|---|---|
| TODO | TODO | TODO |

## Indicators
TODO: add to `indicators/indicators.csv` with this report ID.

## Detection
TODO: YARA and Sigma rules, with tests.

## Prevention
TODO

## Khmer summary
TODO (needs native review)

## Limits
TODO: what we do not know.

## Public research
Credit only. These are not our findings. Do not claim that our sample is related without evidence.

- Khmer Times, "Cambodia warns of malicious telegram links, files and account theft".
  https://www.khmertimeskh.com/501979323/cambodia-warns-of-malicious-telegram-links-files-and-account-theft/
  TODO: owner must read the article and confirm the date and file names. The site blocked our
  automated reading, so the names in our YARA rule come from a search summary.
- Darrel Virtusio and Subhajeet Singha, Acronis Threat Research Unit, "Cambodia-focused cluster
  uses multistage infection chain with localized lures", 26 August 2026.
  https://www.acronis.com/en/tru/posts/cambodia-focused-cluster-uses-multi-stage-infection-chain-with-localized-lures/
  It describes archives with Cambodian lures that lead to SparkRAT. It does **not** mention
  Telegram, and the authors did not see how the files were delivered.
