#!/usr/bin/env node
/**
 * tencent-docs-auto CLI 入口
 *
 * Usage:
 *   node main.js --config examples/wework-daily/config.json
 *   node main.js --config examples/wework-daily/config.json --scope "牛俊峰,乔志军" --date "5月29日"
 *   node main.js --config examples/wework-daily/config.json --url "https://doc.weixin.qq.com/forms/..."
 */

const fs = require('fs');
const path = require('path');
const { validate } = require('./config/schema');
const FormCommentScenario = require('./src/scenarios/form-comment');

// --- CLI 参数解析 ---
function parseArgs(args = process.argv.slice(2)) {
  const opts = {
    config: null,
    scope: null,
    date: null,
    url: null,
    comments: null,
    autoDeleteOnError: null,
    runLog: null,
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--config' && args[i + 1]) {
      opts.config = args[++i];
    } else if (args[i] === '--scope' && args[i + 1]) {
      opts.scope = args[++i];
    } else if (args[i] === '--date' && args[i + 1]) {
      opts.date = args[++i];
    } else if (args[i] === '--url' && args[i + 1]) {
      opts.url = args[++i];
    } else if (args[i] === '--comments' && args[i + 1]) {
      opts.comments = args[++i];
    } else if (args[i] === '--auto-delete-on-error') {
      opts.autoDeleteOnError = true;
    } else if (args[i] === '--no-auto-delete') {
      opts.autoDeleteOnError = false;
    } else if (args[i] === '--run-log' && args[i + 1]) {
      opts.runLog = args[++i];
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`用法: node main.js --config <config.json> [--url "<腾讯文档链接>"] [--comments <comments.json>] [--scope "姓名1,姓名2"] [--date "X月X日"] [--auto-delete-on-error|--no-auto-delete] [--run-log <path>]`);
      process.exit(0);
    } else {
      console.error(`未知参数: ${args[i]}`);
      process.exit(1);
    }
  }

  return opts;
}

function extractTencentDocUrl(input) {
  if (!input) return null;
  const match = String(input).match(/https:\/\/doc\.weixin\.qq\.com\/[^\s"'<>，。)）]+/);
  return match ? match[0] : null;
}

function applyCliOverrides(config, cliArgs) {
  const url = extractTencentDocUrl(cliArgs.url);
  if (cliArgs.url && !url) {
    throw new Error('无法从 --url 参数中提取腾讯文档链接');
  }

  if (url) {
    config.scenarioConfig = config.scenarioConfig || {};
    config.scenarioConfig.url = url;
  }

  if (cliArgs.comments) {
    config.scenarioConfig = config.scenarioConfig || {};
    config.scenarioConfig.comment = config.scenarioConfig.comment || {};
    config.scenarioConfig.comment.generator = 'external';
    config.scenarioConfig.comment.externalCommentsPath = cliArgs.comments;
  }

  if (cliArgs.autoDeleteOnError !== null || cliArgs.runLog) {
    config.rollback = config.rollback || {};
    if (cliArgs.autoDeleteOnError !== null) {
      config.rollback.autoDeleteOnError = cliArgs.autoDeleteOnError;
    }
    if (cliArgs.runLog) {
      config.rollback.runLogPath = cliArgs.runLog;
    }
  }

  return config;
}

async function main(cliArgs = parseArgs()) {

  if (!cliArgs.config) {
    console.error('错误: 请指定 --config 参数');
    console.error('用法: node main.js --config examples/wework-daily/config.json --url "<腾讯文档链接>" --comments <comments.json>');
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

  try {
    config = applyCliOverrides(config, cliArgs);
  } catch (err) {
    console.error(`参数处理失败: ${err.message}`);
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

  if (cliArgs.url) {
    console.log(`文档链接: ${resolvedConfig.scenarioConfig.url}`);
  }
  if (resolvedConfig.scenarioConfig.comment?.externalCommentsPath) {
    console.log(`Agent供稿: ${resolvedConfig.scenarioConfig.comment.externalCommentsPath}`);
  }
  if (resolvedConfig.rollback?.autoDeleteOnError) {
    console.log('自动删除: 已启用（仅限本轮创建评论）');
  }
  if (resolvedConfig.rollback?.runLogPath) {
    console.log(`运行审计: ${resolvedConfig.rollback.runLogPath}`);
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

if (require.main === module) {
  main().catch(err => {
    console.error(`未捕获异常: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { parseArgs, extractTencentDocUrl, applyCliOverrides, main };
