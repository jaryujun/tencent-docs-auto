/**
 * 配置校验模块
 *
 * 验证 config.json 的必填字段和值类型，防止配错导致运行时异常。
 */

const path = require('path');
const os = require('os');

function resolvePath(p) {
  if (typeof p === 'string' && p.startsWith('~')) {
    return path.join(os.homedir(), p.slice(1));
  }
  return p;
}

const requiredTopLevel = ['platform', 'login', 'browser', 'scenario', 'scenarioConfig'];

function validate(config) {
  const errors = [];

  for (const key of requiredTopLevel) {
    if (!config[key]) errors.push(`Missing required field: "${key}"`);
  }

  if (config.login) {
    if (!config.login.dataDir) errors.push('login.dataDir is required');
  }

  if (config.browser) {
    if (typeof config.browser.cdpPort !== 'number') {
      config.browser.cdpPort = 18800; // safe default
    }
  }

  if (config.scenarioConfig) {
    const sc = config.scenarioConfig;
    if (!sc.url) errors.push('scenarioConfig.url is required');

    if (!sc.extract) errors.push('scenarioConfig.extract is required');
    if (!sc.comment) errors.push('scenarioConfig.comment is required');

    if (sc.comment?.generator === 'external' && !sc.comment.externalCommentsPath) {
      errors.push('scenarioConfig.comment.externalCommentsPath is required when generator is external');
    }

    if (sc.safety) {
      if (typeof sc.safety.maxRetries !== 'number') sc.safety.maxRetries = 2;
      if (typeof sc.safety.verifySteps !== 'number') sc.safety.verifySteps = 3;
      if (typeof sc.safety.expandWaitMs !== 'number') sc.safety.expandWaitMs = 4000;
      if (typeof sc.safety.collapseWaitMs !== 'number') sc.safety.collapseWaitMs = 1000;
    }
  }

  // Resolve ~ in paths
  if (config.login?.dataDir) {
    config.login.dataDir = resolvePath(config.login.dataDir);
  }
  if (config.browser?.executablePath) {
    config.browser.executablePath = resolvePath(config.browser.executablePath);
  }
  if (config.scenarioConfig?.comment?.externalCommentsPath) {
    config.scenarioConfig.comment.externalCommentsPath = resolvePath(config.scenarioConfig.comment.externalCommentsPath);
  }
  if (config.rollback) {
    if (typeof config.rollback.autoDeleteOnError !== 'boolean') {
      config.rollback.autoDeleteOnError = false;
    }
    if (config.rollback.runLogPath) {
      config.rollback.runLogPath = resolvePath(config.rollback.runLogPath);
    }
  }

  return { valid: errors.length === 0, errors, config };
}

module.exports = { validate, resolvePath };
