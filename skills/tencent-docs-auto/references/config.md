# Configuration Reference

The project is configured by JSON files passed to `--config`.

## Required Shape

```json
{
  "platform": "tencent-docs",
  "login": {
    "dataDir": "~/.tencent-docs-browser"
  },
  "browser": {
    "cdpPort": 18800,
    "headless": true,
    "viewport": { "width": 1280, "height": 900 },
    "noProxy": true
  },
  "scenario": "form-comment",
  "scenarioConfig": {
    "url": "https://doc.weixin.qq.com/forms/...",
    "extract": {
      "datePattern": "\\d+月\\d+日",
      "submitterStrategy": "preceding-line",
      "submitterContext": 5
    },
    "comment": {
      "generator": "external",
      "externalCommentsPath": "/tmp/tencent-docs-comments.json",
      "currentUser": "你的姓名",
      "generatorConfig": {
        "style": {
          "maxLength": 1,
          "minChars": 25,
          "maxChars": 40,
          "tone": "manager",
          "avoidWords": ["建议先", "可以先", "最好先", "赋能", "闭环", "抓手"]
        }
      },
      "scope": "all",
      "skipIfExists": true
    },
    "safety": {
      "maxRetries": 2,
      "verifySteps": 3,
      "screenshotOnSend": true,
      "stopOnMisalignment": true,
      "expandWaitMs": 4000,
      "collapseWaitMs": 1000
    }
  },
  "rollback": {
    "autoDeleteOnError": false
  }
}
```

## Field Notes

- `login.dataDir`: persistent Chrome user-data-dir. Reuse it to keep Tencent Docs login state.
- `browser.executablePath`: optional when Chrome can be found by the project; required in restricted environments.
- `scenarioConfig.url`: the target Tencent Docs form URL.
- `scenarioConfig.extract.submitterStrategy`: v0.1 supports `preceding-line`.
- `scenarioConfig.comment.scope`: use `all` or override with CLI `--scope`.
- `scenarioConfig.comment.generator`: use `external` for Agent-supplied comments.
- `scenarioConfig.comment.externalCommentsPath`: JSON array created by the Agent.
- `scenarioConfig.comment.currentUser`: required display name of the logged-in Tencent Docs user. It is used for ownership checks and current-run deletion safety.
- `scenarioConfig.safety.stopOnMisalignment`: keep enabled for production use.
- `rollback.autoDeleteOnError`: defaults to `false`; only enables current-run deletion after verification failure.

## Agent-Supplied Comments

The project does not call an external AI API. The current Agent generates comments and writes them to JSON:

```json
[
  {
    "name": "张三",
    "comment": "当前阶段重点还是统一规则口径，减少后续反复调整成本。"
  }
]
```

Names must match Tencent Docs exactly. Missing comments in `external` mode are skipped with `external_comment_missing`.

## Comment Style

Generated comments should use a management-owner tone:

- 25 to 40 Chinese characters.
- One sentence only.
- Department-lead perspective, not AI assistant wording.
- No direct development instructions.
- No technical details.
- Include light risk, delivery rhythm, normalization, maintainability, or extensibility awareness.
- Avoid phrases such as `建议先`, `可以先`, `最好先`, `赋能`, `闭环`, and `抓手`.
- Avoid exaggerated praise and broad strategy slogans.

Good examples:

```text
当前阶段重点还是统一规则口径，减少后续反复调整成本。
前期规则沉淀越扎实，后续整体扩展和维护会更加稳定。
近期并行事项较多，需要持续关注整体推进节奏变化情况。
当前改造阶段要兼顾维护成本，避免后续配置反复调整。
```

## Common Commands

Validate config and run all detected submitters:

```bash
npm start -- --config examples/wework-daily/config.json --date "6月3日"
```

Run only selected people:

```bash
npm start -- --config examples/wework-daily/config.json --scope "张三,李四" --date "6月3日"
```

Override document URL:

```bash
npx tencent-docs-auto \
  --config examples/wework-daily/config.json \
  --url "https://doc.weixin.qq.com/forms/..." \
  --comments /tmp/tencent-docs-comments.json
```

Validate without browser automation through the skill runner:

```bash
node skills/tencent-docs-auto/scripts/run-tencent-docs-auto.mjs \
  --config examples/wework-daily/config.json \
  --date "6月3日" \
  --dry-run
```

## Private Config

Do not edit public examples with real URLs or names. Copy them to ignored local files first:

```bash
cp examples/wework-daily/config.json examples/wework-daily/config.local.json
```

Use placeholders in committed files:

- `https://doc.weixin.qq.com/forms/YOUR_FORM_ID`
- `your-notify-channel`
- `你的姓名`
