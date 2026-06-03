# tencent-docs-auto

基于腾讯文档平台的批量自动化评论/审核工具。解决虚拟列表、异步渲染等复杂场景下的批量操作安全问题。

## 核心能力

- **登录态持久化** — Chrome 持久化 user-data-dir，跨会话自动保持登录
- **虚拟列表安全操作** — 展开/收起/DOM 复用防护/归属验证
- **发送后三步确认** — 评论已发出 + 归属正确 + 截图留存
- **评论范围过滤** — 全量/指定人员/条件筛选
- **失败不阻塞** — 单人失败不影响后续处理

## 快速开始

```bash
npm install
npm start -- --config examples/wework-daily/config.json
```

也可以通过 npm CLI 使用：

```bash
npx tencent-docs-auto --config examples/wework-daily/config.json --url "https://doc.weixin.qq.com/forms/..."
```

安装 Agent skill：

```bash
npx skills add https://github.com/jaryujun/tencent-docs-auto --skill tencent-docs-auto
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

默认推荐由 Agent 生成评论，项目只负责安全发送、验证和回滚。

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
