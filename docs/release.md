# Release Guide

## Prerequisites

- Node.js 20 or compatible with `package.json` engines.
- npm account with publish permission for the package name.
- Clean working tree.

## Package Name Check

```bash
npm view tencent-docs-auto name version
```

If the package name is unavailable, update `package.json` before publishing.

## Sensitive Data Check

```bash
rg -n "telegram|doc\.weixin\.qq\.com/forms/j/|YOUR_REAL_NAME|/home/|cookie|token|secret|password|api[_-]?key" .
```

Allowed hits include security documentation, release checklist commands, and test placeholders. Do not publish with real Tencent Docs URLs, notification IDs, cookies, personal names, local paths, or secrets.

## Dry Run

```bash
npm run lint
npm test
npm pack --dry-run
npm publish --dry-run
```

Use an isolated cache if local npm state is uncertain:

```bash
npm --cache /tmp/tencent-docs-auto-npm-cache publish --dry-run
```

## Publish

```bash
npm publish
```

After publishing, verify the package page and install path:

```bash
npx tencent-docs-auto --help
npx skills add https://github.com/jaryujun/tencent-docs-auto --skill tencent-docs-auto
```
