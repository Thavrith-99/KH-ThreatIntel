# Contributing

1. Defensive work only. No malware, exploits or phishing pages.
2. Never add samples, secrets, or personal, employer or client data.
3. Give a source for every indicator. Never invent findings or numbers.
4. Each YARA rule needs matching and non-matching samples in `src/khti/samples.py`.
   Each Sigma rule needs both cases in `tests/test_khti.py`. Use harmless data only.
5. Write dangerous links defanged: `bad[.]example`.
6. Khmer text stays marked "needs native review" until the owner approves it.
7. Run all tests before a commit. For a bug, write a failing test first.
8. All rights are reserved (see `LICENSE`). Ask the owner before you send code, so you can agree on
   how it may be used.
