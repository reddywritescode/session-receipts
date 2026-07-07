# Security

Session Receipts stores developer transcripts, which may contain source code or secrets.

- Report vulnerabilities privately to the maintainer before public disclosure.
- Never include real team tokens, transcript bodies, or API keys in issues.
- The server redacts common token formats before storage and never logs authorization headers.
- Cloud summarization is opt-in through your own provider key. Leave it disabled for fully local operation.
