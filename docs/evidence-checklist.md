# Evidence checklist for the first report

Work only in the isolated VM. Move text and screenshots out, never the sample.
Remove names, phone numbers, chat content and employer or client data.

**Permission**
- [ ] Written permission from my employer to publish
- [ ] I may use this sample, and it did not come from confidential client work

**Delivery**
- [ ] Date received, and the type of chat (private, group or channel)
- [ ] Exact file name and message wording, with personal data removed
- [ ] Was it in an archive? Did the archive have a password?
- [ ] Was the sender's account stolen? How do we know?

**Static analysis**
- [ ] SHA-256 and size of each file, including dropped files
- [ ] File type, icon, version information, compile time
- [ ] Signature: signer, valid or not
- [ ] Packer or installer type, language, important imports and strings
- [ ] Tool names and versions

**Behaviour**
- [ ] VM: Windows version, network mode, snapshot name
- [ ] Process tree with command lines (Sysmon event 1)
- [ ] Files created or changed (event 11)
- [ ] Data it reads: browser, Telegram `tdata`, wallets, documents
- [ ] Attempts to stop security tools or detect the VM

**Persistence**
- [ ] Registry keys (events 12 and 13), scheduled tasks, services, startup folder
- [ ] Does it start again after a reboot?

**Network**
- [ ] DNS names, addresses, ports and protocol, from simulated internet if possible
- [ ] Time between connections, user agent, TLS details
- [ ] For each address: attacker-owned, or a normal shared service?

**Conclusions**
- [ ] One piece of evidence for each ATT&CK technique
- [ ] Confidence for each claim, and what is unknown
- [ ] Rules tested on clean Windows files for false positives
- [ ] CamCERT and any affected company told before publishing, if needed
