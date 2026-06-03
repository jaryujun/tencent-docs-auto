#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function parseArgs(argv) {
  const opts = {
    config: null,
    scope: null,
    date: null,
    url: null,
    comments: null,
    autoDeleteOnError: null,
    runLog: null,
    dryRun: false,
    project: process.env.TENCENT_DOCS_AUTO_HOME || null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--config' && argv[i + 1]) {
      opts.config = argv[++i];
    } else if (arg === '--scope' && argv[i + 1]) {
      opts.scope = argv[++i];
    } else if (arg === '--date' && argv[i + 1]) {
      opts.date = argv[++i];
    } else if (arg === '--url' && argv[i + 1]) {
      opts.url = argv[++i];
    } else if (arg === '--comments' && argv[i + 1]) {
      opts.comments = argv[++i];
    } else if (arg === '--auto-delete-on-error') {
      opts.autoDeleteOnError = true;
    } else if (arg === '--no-auto-delete') {
      opts.autoDeleteOnError = false;
    } else if (arg === '--run-log' && argv[i + 1]) {
      opts.runLog = argv[++i];
    } else if (arg === '--project' && argv[i + 1]) {
      opts.project = argv[++i];
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      fail(`Unknown or incomplete argument: ${arg}`);
    }
  }

  return opts;
}

function printHelp() {
  console.log(`Usage:
  node run-tencent-docs-auto.mjs --config <config.json> [--url "<腾讯文档链接>"] [--comments <comments.json>] [--scope "姓名1,姓名2"] [--date "6月3日"] [--auto-delete-on-error|--no-auto-delete] [--run-log <path>] [--project <repo>] [--dry-run]

Environment:
  TENCENT_DOCS_AUTO_HOME  Absolute path to the tencent-docs-auto project root.`);
}

function extractTencentDocUrl(input) {
  if (!input) return null;
  const match = String(input).match(/https:\/\/doc\.weixin\.qq\.com\/[^\s"'<>，。)）]+/);
  return match ? match[0] : null;
}

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function findProjectRoot(explicitProject) {
  const candidates = [];
  if (explicitProject) candidates.push(path.resolve(explicitProject));
  candidates.push(process.cwd());

  let current = process.cwd();
  while (path.dirname(current) !== current) {
    current = path.dirname(current);
    candidates.push(current);
  }

  for (const candidate of candidates) {
    const pkgPath = path.join(candidate, 'package.json');
    if (!existsSync(pkgPath)) continue;

    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      if (pkg.name === 'tencent-docs-auto') return candidate;
    } catch {
      // Continue searching.
    }
  }

  fail('Cannot locate tencent-docs-auto project. Set TENCENT_DOCS_AUTO_HOME or pass --project.');
}

function readConfig(projectRoot, configPath) {
  if (!configPath) fail('Missing --config.');

  const absoluteConfigPath = path.isAbsolute(configPath)
    ? configPath
    : path.join(projectRoot, configPath);

  if (!existsSync(absoluteConfigPath)) {
    fail(`Config file does not exist: ${absoluteConfigPath}`);
  }

  let config;
  try {
    config = JSON.parse(readFileSync(absoluteConfigPath, 'utf8'));
  } catch (err) {
    fail(`Config JSON parse failed: ${err.message}`);
  }

  return { config, absoluteConfigPath };
}

function buildCommand(configPath, opts) {
  const args = ['start', '--', '--config', configPath];
  if (opts.url) args.push('--url', opts.url);
  if (opts.comments) args.push('--comments', opts.comments);
  if (opts.scope) args.push('--scope', opts.scope);
  if (opts.date) args.push('--date', opts.date);
  if (opts.autoDeleteOnError === true) args.push('--auto-delete-on-error');
  if (opts.autoDeleteOnError === false) args.push('--no-auto-delete');
  if (opts.runLog) args.push('--run-log', opts.runLog);
  return args;
}

const opts = parseArgs(process.argv.slice(2));
const projectRoot = findProjectRoot(opts.project);
const { config, absoluteConfigPath } = readConfig(projectRoot, opts.config);
if (opts.url && !extractTencentDocUrl(opts.url)) {
  fail('Cannot extract Tencent Docs URL from --url.');
}
const resolvedUrl = extractTencentDocUrl(opts.url) || config.scenarioConfig?.url || null;
const npmArgs = buildCommand(absoluteConfigPath, opts);

console.log('Project:', projectRoot);
console.log('Config:', absoluteConfigPath);
console.log('URL:', resolvedUrl || '(missing)');
console.log('Date:', opts.date || '(config/default)');
console.log('Scope:', opts.scope || config.scenarioConfig?.comment?.scope || 'all');
console.log('Comments:', opts.comments || config.scenarioConfig?.comment?.externalCommentsPath || '(none)');
console.log('Auto delete:', opts.autoDeleteOnError ?? config.rollback?.autoDeleteOnError ?? false);
console.log('Run log:', opts.runLog || config.rollback?.runLogPath || '(default /tmp)');
console.log('Login dataDir:', config.login?.dataDir || '(missing)');
console.log('Command:', ['npm', ...npmArgs].join(' '));

if (opts.dryRun) {
  console.log('Dry run complete. Browser automation was not executed.');
  process.exit(0);
}

const result = spawnSync('npm', npmArgs, {
  cwd: projectRoot,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) fail(result.error.message);
process.exit(result.status ?? 1);
