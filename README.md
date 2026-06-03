# tencent-docs-auto

基于腾讯文档平台的批量自动化评论/审核工具。解决虚拟列表、异步渲染等复杂场景下的批量操作安全问题。

## 风险声明

本工具会在腾讯文档页面真实发送评论。执行前必须确认文档 URL、目标日期、评论范围、`comments.json` 路径、当前评论人和运行日志路径。

自动删除只在严格条件下尝试删除本轮运行创建的评论，不能删除历史评论，也不能替代人工回滚。登录态、cookies、浏览器 profile、截图和审计日志只应保存在本地，不要提交到公开仓库。

## 核心能力

- **登录态持久化** — Chrome 持久化 user-data-dir，跨会话自动保持登录
- **虚拟列表安全操作** — 展开/收起/DOM 复用防护/归属验证
- **发送后三步确认** — 评论已发出 + 归属正确 + 截图留存
- **评论范围过滤** — 全量/指定人员/条件筛选
- **失败不阻塞** — 单人失败不影响后续处理
- **Agent 供稿** — Agent 先生成 `comments.json`，项目只负责发送、验证和审计

## 安装

```bash
npm install
```

通过 npm CLI 使用：

```bash
npx tencent-docs-auto --config examples/wework-daily/config.json --url "https://doc.weixin.qq.com/forms/..."
```

安装 Agent skill：

```bash
npx skills add https://github.com/jaryujun/tencent-docs-auto --skill tencent-docs-auto
```

## 快速开始

1. 复制示例配置为本地私有配置：

```bash
cp examples/wework-daily/config.json examples/wework-daily/config.local.json
```

2. 修改 `config.local.json`：

- `scenarioConfig.url`：真实腾讯文档 URL
- `scenarioConfig.comment.currentUser`：当前登录用户显示名
- `scenarioConfig.comment.externalCommentsPath`：Agent 生成的 `comments.json`
- `login.dataDir`：本地浏览器登录态目录

3. 先 dry-run：

```bash
node skills/tencent-docs-auto/scripts/run-tencent-docs-auto.mjs \
  --config examples/wework-daily/config.local.json \
  --url "https://doc.weixin.qq.com/forms/..." \
  --comments /tmp/tencent-docs-comments.json \
  --scope "张三,李四" \
  --date "6月3日" \
  --dry-run
```

4. 确认 URL、日期、范围、评论文件和当前用户后再真实执行：

```bash
npm start -- \
  --config examples/wework-daily/config.local.json \
  --url "https://doc.weixin.qq.com/forms/..." \
  --comments /tmp/tencent-docs-comments.json \
  --scope "张三,李四" \
  --date "6月3日" \
  --run-log /tmp/tencent-docs-auto.jsonl
```

## CLI 参数

```bash
tencent-docs-auto \
  --config examples/wework-daily/config.json \
  --url "https://doc.weixin.qq.com/forms/..." \
  --comments /tmp/tencent-docs-comments.json \
  --scope "张三,李四" \
  --date "6月3日" \
  --auto-delete-on-error \
  --run-log /tmp/tencent-docs-auto.jsonl
```

- `--url` 优先级高于配置文件里的 `scenarioConfig.url`
- `--comments` 使用 Agent 生成的评论 JSON，优先级高于配置文件里的 `externalCommentsPath`
- `--auto-delete-on-error` 仅删除本轮刚创建且可安全确认的评论
- `--no-auto-delete` 可显式关闭自动删除
- `--run-log` 写入 JSONL 审计日志

## Agent 供稿模式

默认推荐由 Agent 生成评论，项目只负责安全发送、验证和回滚。项目不会调用外部 AI API。

`comments.json` 格式：

```json
[
  {
    "name": "张三",
    "comment": "当前阶段重点还是统一规则口径，减少后续反复调整成本。"
  }
]
```

供稿评论仍会校验 25-40 字、单句、禁词和技术细节。`external` 模式下，某个人没有供稿评论时不会自动生成泛化评论。

## Dry-run

Skill runner 支持 `--dry-run`，用于校验配置路径、评论文件路径、URL 覆盖、日期和范围，并打印即将执行的命令。dry-run 不启动浏览器，不发送评论。

```bash
node skills/tencent-docs-auto/scripts/run-tencent-docs-auto.mjs \
  --config examples/wework-daily/config.json \
  --url "https://doc.weixin.qq.com/forms/..." \
  --comments /tmp/tencent-docs-comments.json \
  --date "6月3日" \
  --dry-run
```

## 自动删除边界

`--auto-delete-on-error` 属于高风险选项，只适合在已确认 URL、日期、范围、当前用户和 run-log 的情况下使用。

自动删除只处理本轮创建的评论，并要求：

- 评论作者等于 `scenarioConfig.comment.currentUser`
- 评论内容或唯一前缀匹配
- 评论时间是刚刚、秒前或分钟前
- 能定位到目标归属区域和删除按钮

任一条件不满足时，工具会跳过自动删除并要求人工复核。

## 发布检查

正式发布前执行：

```bash
npm run lint
npm test
npm pack --dry-run
npm publish --dry-run
rg -n "telegram|doc\.weixin\.qq\.com/forms/j/|YOUR_REAL_NAME|/home/|cookie|token|secret|password|api[_-]?key" .
```

详细步骤见 `docs/release.md`。

## Skill 安装

```bash
npx skills add https://github.com/jaryujun/tencent-docs-auto --skill tencent-docs-auto
```

如果手动安装到 Codex：

```bash
CODEX_SKILLS_DIR="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$CODEX_SKILLS_DIR"
cp -R skills/tencent-docs-auto "$CODEX_SKILLS_DIR/"
```

## 架构

```
src/
├── platform/          # 平台适配层：浏览器管理、登录检测、腾讯文档 DOM 特征
├── engine/            # 核心引擎：虚拟列表操作、评论流程、验证器、截图
├── scenarios/         # 场景实现：表单评论、表单审核、文档批注
├── config/            # 配置管理
└── utils/             # 工具函数
```

## 状态

v0.1 — 表单评论场景可用，虚拟列表引擎已实现
