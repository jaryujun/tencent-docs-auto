---
name: tencent-docs-auto
description: Use this skill when the user wants to automate Tencent Docs / WeCom form comments, review daily reports, configure tencent-docs-auto, run batch comments safely, debug login state, or handle virtual-list misalignment risks in Tencent Docs automation.
---

# Tencent Docs Auto

Use this skill to operate the `tencent-docs-auto` Node.js project safely through its existing CLI.

The agent supplies comments. The project does not call an external AI API.

## Core Rule

Do not reimplement the browser automation in prompts. Use the project runtime.

Always generate `comments.json` before any real comment-sending command. The runtime must receive comments from that file.

Before any command that can send real comments, show the user:

- config path
- Tencent Docs URL
- target date
- target scope
- comments JSON path
- current user
- browser login data directory
- whether the scope is all users
- whether auto-delete is enabled
- run-log path

Then get explicit confirmation. Sending comments is a real write operation. Automatic deletion is limited to current-run comments after strict ownership and freshness checks.

## Workflow

1. Locate the project root.
   - Prefer `TENCENT_DOCS_AUTO_HOME` when set.
   - Otherwise use the current workspace if `package.json` has `"name": "tencent-docs-auto"`.
2. Read the selected config JSON.
3. Validate intent:
   - batch all submitters
   - specified submitters
   - target date override
   - login state check or troubleshooting
   - `scenarioConfig.comment.currentUser` is set
4. Run the existing CLI:

```bash
npx tencent-docs-auto --config <config.json> --url "<腾讯文档链接>" --comments <comments.json> [--scope "姓名1,姓名2"] [--date "6月3日"]
```

5. Interpret result statuses:
   - `completed`: report summary and screenshot paths if present.
   - `login_required`: tell the user to scan login QR code, include screenshot path.
   - `no_submitters`: verify date and extraction config.
   - `no_submitters_in_scope`: verify `--scope` names match page names.
   - `misalignment`: stop expanding execution and require human screenshot review.
   - `verify_failed` or `error`: report reason and do not retry wider scope automatically.
   - `deleted_after_error`: report that the current-run comment was automatically deleted and include screenshots.
   - `delete_failed` or `delete_skipped_unsafe`: require human review before any retry.
   - `external_comment_missing`: fix comments JSON; do not fallback automatically.
   - `external_comment_invalid`: regenerate comments JSON with valid style.

## Agent-Supplied Comments

Generate a JSON file before sending:

```json
[
  {
    "name": "张三",
    "comment": "当前阶段重点还是统一规则口径，减少后续反复调整成本。"
  }
]
```

Use exact displayed names. The tool validates each comment before sending.

## URL Extraction

When the user provides free-form text, extract the first `https://doc.weixin.qq.com/...` URL and pass it with `--url`.

`--url` overrides `scenarioConfig.url` for that run only.

## Auto Delete

Automatic deletion is high risk. Use `--auto-delete-on-error` only after confirming:

- target URL
- date
- scope
- current user
- comments JSON path
- run log path

The tool only attempts to delete comments created in the current run.

## Runner

Use the bundled runner when the agent needs a stable wrapper:

```bash
node skills/tencent-docs-auto/scripts/run-tencent-docs-auto.mjs \
  --config examples/wework-daily/config.json \
  --url "https://doc.weixin.qq.com/forms/..." \
  --comments /tmp/tencent-docs-comments.json \
  --scope "张三,李四" \
  --date "6月3日"
```

Use `--dry-run` to validate paths and print the command without executing browser automation.

## References

- Read `references/config.md` when creating or editing config files.
- Read `references/safety.md` before real comment sending or when handling failures.
- Read `references/config.md#comment-style` when tuning generated comment wording.
- Read `references/platforms.md` when installing this skill into Codex, Claude Code, or OpenClaw.
