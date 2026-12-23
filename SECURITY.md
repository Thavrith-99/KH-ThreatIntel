# Security

- Do not send malware, passwords or personal data to this project.
- Report a security problem privately. Contact: TODO (owner to add before publishing).
- To ask for a correction to our list, see the About page. Contact: TODO.

## Design

- The website is static. It never uploads files, opens links or logs lookups.
- The content policy blocks inline code, third-party code and all background requests.
- The APK and ZIP check reads only the file list and the app manifest, with size limits. Nothing is run.
- `khti scan` reads files as data. It does not run, unpack or follow links to them.
- Malware analysis happens only in a separate VM, never in this repository or in Docker.
