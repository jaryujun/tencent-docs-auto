# Security Policy

## Sensitive Data Rules

Do not commit real Tencent Docs links, WeCom form URLs, notification IDs, cookies, browser profiles, screenshots, HAR files, storage state files, run audit logs, personal names, or local machine paths.

Keep login state, cookies, screenshots, and logs on the local machine only. Use `.env`, `config.local.json`, or `config.private.json` for private overrides; these files are ignored by git.

## Write And Delete Safety

This project can send real Tencent Docs comments. Review URL, date, scope, `comments.json`, current user, and run log before every real run.

Automatic deletion is limited to comments created during the current run and only after ownership and freshness checks pass. Do not use it as a general rollback tool for historical comments.

## Reporting

Report security issues through a private GitHub issue or by email at `security@example.com`.

Include:

- affected version or commit
- reproduction steps
- whether real documents, cookies, screenshots, or personal data were involved
- suggested mitigation if available
