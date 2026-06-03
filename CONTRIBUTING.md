# Contributing

## Pull Request Rules

- Do not include real business URLs, Tencent Docs form links, notification channel IDs, personal names, cookies, screenshots, browser profiles, or local machine paths.
- Use placeholders such as `https://doc.weixin.qq.com/forms/YOUR_FORM_ID`, `your-notify-channel`, and `你的姓名`.
- Tests for automatic write or delete behavior must use mocks, fixtures, or dry-run paths.
- DOM operations must include ownership checks before typing, sending, or deleting comments.
- Keep changes focused. Do not change the runtime stack or rewrite browser automation unless the PR is specifically about that behavior.

## Local Checks

```bash
npm run lint
npm test
npm pack --dry-run
rg -n "telegram|doc\.weixin\.qq\.com/forms/j/|YOUR_REAL_NAME|/home/|cookie|token|secret|password|api[_-]?key" .
```

Review scan hits manually. Documentation about security checks and test fixtures can be acceptable; real secrets, cookies, URLs, names, and local paths are not.
