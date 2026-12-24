**From public research.** The file details come from MalwareBazaar. The comparison with our rules is our own
work. We did not download, open or run any malware.

## 1. Summary
Criminals give malware names that make people want to open it. We looked at the names of 11 malware files
that MalwareBazaar first saw between 17 and 24 December 2026.

- **4 of 11** had a business name: a bank transfer, an invoice, a payroll report and a payment slip
- **0 of 11** had a double ending such as `.pdf.exe`
- Our rule for double endings found **none** of them, so we wrote a second rule for hunting

This is a small pilot list. It shows examples, not how common something is.

## 2. Data and method
At the owner's request, an AI assistant chose 11 recent malware files and read their public MalwareBazaar pages on 24 December 2026. For each file we used its
name, type, family, SHA-256 and the date it was first seen. The full list is in `names.csv`, next to this report.

The family is the label on MalwareBazaar. We did not check it ourselves.

## 3. What we found

| Kind of name | Files |
|---|---|
| Only a hash, so the original name is unknown | 5 |
| Business word | 4 |
| Other (`jli.dll`) | 2 |

| Ending of the name | Files |
|---|---|
| `.exe` | 6 |
| `.dll` | 2 |
| `.msi` | 1 |
| `.cmd` | 1 |
| None | 1 |

| Family on MalwareBazaar | Files |
|---|---|
| AgentTesla | 7 |
| ConnectWise | 3 |
| njrat | 1 |

ConnectWise is also the name of a real software company. Its remote support tool can be misused, so this label
does not mean that the company's product is malware.

The four business names were all labelled AgentTesla:

| Name | What it pretends to be |
|---|---|
| `BANK_SWIFT_MT103.exe` | A bank transfer document |
| `invoiceno.1360930938472838.exe` | An invoice |
| `Informe_de_Nomina_Diciembre_2026.exe` | A payroll report, in Spanish |
| `payment slip.cmd` | A payment slip |

## 4. Test of our rules
We tested the names as if each file was started from the Downloads folder.

| Sigma rule | Found | Why |
|---|---|---|
| Double endings | 0 of 11 | Every name has one ending or none |
| Business name from a user folder (new) | 3 of 11 | It finds the three business names that end in `.exe` |

**Still missed:**
- `payment slip.cmd`: Windows starts `cmd.exe` for this file, so the name of the program does not show the trick
- `jli.dll`: another program loads a DLL, so it is not started by itself
- The files with only a hash as a name: the name says nothing

The new rule was written after we saw these names, so its result here is not a fair test. Real accounting
programs can also match it. Use it to look for cases, not to block programs.

## 5. Improvements
- **Done:** a hunting rule for business names, `rules/sigma/business_name_from_user_folder.yml` (ATT&CK T1204.002)
- **Done:** the double ending rule now also knows endings such as `.pptx.exe` and `.jpeg.exe`. This was tested only
  on names that we made up, because this list has no double endings
- **Next:** a rule that reads the command line, to find scripts such as `.cmd`
- **Next:** test both rules on normal computers, to count false alarms

## 6. Indicators
The hashes of the 8 files labelled AgentTesla or njrat are on our list, marked as public research with medium
confidence. We left out the 3 files labelled ConnectWise, because we cannot tell if they are changed files or
the real tool being misused.

## 7. How to stay safe
1. In Windows File Explorer, turn on **File name extensions**.
2. Look at the **end** of the name. `.exe`, `.msi` and `.cmd` can run on your computer. They are not documents.
3. An invoice or payment slip should not be a program. Call the sender on a number you already know.

## 8. Khmer summary (needs native review)
<div lang="km">

ឧក្រិដ្ឋជនដាក់ឈ្មោះមេរោគឱ្យដូចឯកសារការងារ ដូចជាវិក្កយបត្រ ឬប័ណ្ណបង់ប្រាក់។ ក្នុងចំណោមមេរោគ ១១ ដែលយើងបានមើល
មាន ៤ ប្រើវិធីនេះ។ សូមមើលខាងចុងឈ្មោះជានិច្ច។ `.exe`, `.msi` និង `.cmd` អាចដំណើរការលើកុំព្យូទ័ររបស់អ្នក
ហើយមិនមែនជាឯកសារទេ។ បើអ្នកមិនប្រាកដ សូមទូរស័ព្ទទៅអ្នកផ្ញើតាមលេខដែលអ្នកស្គាល់ មុនពេលបើកវា។

</div>

## 9. Limits
- Only 11 files, from one website and about one week. They were not chosen at random
- Names on MalwareBazaar can be changed before upload. We do not know what the victims saw
- Nothing in this data shows a link to Cambodia, or how the files were delivered
- We did not confirm the families, and we did not study the files
- AI assistance was used to compare the data, write the rules and edit this text

## 10. Sources
- MalwareBazaar by abuse.ch: https://bazaar.abuse.ch/. Search for a SHA-256 from `names.csv` to see its page.
  Do not download the files
- MITRE ATT&CK, User Execution: Malicious File: https://attack.mitre.org/techniques/T1204/002/
- MITRE ATT&CK, Double File Extension: https://attack.mitre.org/techniques/T1036/007/
