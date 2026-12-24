# Security

- Do not send malware, passwords or personal data to this project.
- Report a security problem privately. Contact: jennie798.kh@gmail.com
- To ask for a correction to our list, write to the same address and tell us the name and why.

## Design

- The website is static. It never uploads files, opens links or logs lookups.
- The content policy blocks inline code, third-party code and all background requests.
- The APK and ZIP check reads only the file list and the app manifest, with size limits. Nothing is run.
- `khti scan` reads files as data. It does not run, unpack or follow links to them.
- Malware analysis happens only in a separate VM, never in this repository or in Docker.
