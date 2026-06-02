#!/usr/bin/env node
/**
 * tencent-docs-auto CLI 入口
 *
 * Usage:
 *   node main.js --config examples/wework-daily/config.json
 *   node main.js --config examples/wework-daily/config.json --scope "牛俊峰,乔志军" --date "5月29日"
 */

const fs = require('fs');
const path = require('path');
const { validate } = require('./config/schema');
const FormCommentScenario = require('./src/scenarios/form-comment');

// --- CLI 参数解析 ---
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { config: null, scope: null, date: null };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--config' && args[i + 1]) {
      opts.config = args[++i];
    } else if (args[i] === '--scope' && args[i + 1]) {
      opts.scope = args[++i];
    } else if (args[i] === '--date' && args[i + 1]) {
      opts.date = args[++i];
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`用法: node main.js --config <config.json> [--scope "姓名1,姓名2"] [--date "X月X日"]`);
      process.exit(0);
    }
  }

  return opts;
}

async function main() {
  const cliArgs = parseArgs();

  if (!cliArgs.config) {
    console.error('错误: 请指定 --config 参数');
    console.error('用法: node main.js --config examples/wework-daily/config.json');
    process.exit(1);
  }

  // 加载配置
  const configPath = path.resolve(cliArgs.config);
  console.log(`加载配置: ${configPath}`);

  if (!fs.existsSync(configPath)) {
    console.error(`配置文件不存在: ${configPath}`);
    process.exit(1);
  }

  let config;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.error(`配置文件 JSON 解析失败: ${err.message}`);
    process.exit(1);
  }

  // 校验配置
  const { valid, errors, config: resolvedConfig } = validate(config);
  if (!valid) {
    console.error('配置校验失败:');
    errors.forEach(e => console.error(`  - ${e}`));
    process.exit(1);
  }

  console.log('配置校验通过 ✅');

  // 解析评论范围
  let scopeNames = null;
  if (cliArgs.scope) {
    scopeNames = cliArgs.scope.split(/[,，]/).map(s => s.trim()).filter(Boolean);
    console.log(`评论范围: ${scopeNames.join(', ')}`);
  }

  // 解析日期
  let targetDate = cliArgs.date || null;
  if (targetDate) {
    console.log(`目标日期: ${targetDate}`);
  }

  // 执行
  const scenario = new FormCommentScenario(resolvedConfig);
  const result = await scenario.execute({
    scopeNames,
    targetDate,
  });

  console.log('\n--- 执行结果 ---');
  console.log(`状态: ${result.status}`);
  if (result.summary) console.log(result.summary);
  if (result.reason) console.log(`原因: ${result.reason}`);
}

main().catch(err => {
  console.error(`未捕获异常: ${err.message}`);
  process.exit(1);
});
