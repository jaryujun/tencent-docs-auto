const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, extractTencentDocUrl, applyCliOverrides } = require('../main');

test('extractTencentDocUrl extracts first Tencent Docs link from text', () => {
  const input = '请处理 https://doc.weixin.qq.com/forms/j/ABC?page=6，谢谢';
  assert.equal(extractTencentDocUrl(input), 'https://doc.weixin.qq.com/forms/j/ABC?page=6');
});

test('parseArgs supports url rollback and run-log flags', () => {
  const opts = parseArgs([
    '--config', 'examples/wework-daily/config.json',
    '--url', 'https://doc.weixin.qq.com/forms/j/ABC',
    '--comments', '/tmp/comments.json',
    '--scope', '张三,李四',
    '--date', '6月3日',
    '--auto-delete-on-error',
    '--run-log', '/tmp/run.jsonl',
  ]);

  assert.equal(opts.config, 'examples/wework-daily/config.json');
  assert.equal(opts.url, 'https://doc.weixin.qq.com/forms/j/ABC');
  assert.equal(opts.comments, '/tmp/comments.json');
  assert.equal(opts.scope, '张三,李四');
  assert.equal(opts.date, '6月3日');
  assert.equal(opts.autoDeleteOnError, true);
  assert.equal(opts.runLog, '/tmp/run.jsonl');
});

test('applyCliOverrides applies url before validation and rollback flags', () => {
  const config = {
    scenarioConfig: { url: 'https://doc.weixin.qq.com/forms/old' },
  };

  const updated = applyCliOverrides(config, {
    url: '链接：https://doc.weixin.qq.com/forms/new?page=1',
    comments: '/tmp/comments.json',
    autoDeleteOnError: true,
    runLog: '/tmp/audit.jsonl',
  });

  assert.equal(updated.scenarioConfig.url, 'https://doc.weixin.qq.com/forms/new?page=1');
  assert.equal(updated.scenarioConfig.comment.generator, 'external');
  assert.equal(updated.scenarioConfig.comment.externalCommentsPath, '/tmp/comments.json');
  assert.equal(updated.rollback.autoDeleteOnError, true);
  assert.equal(updated.rollback.runLogPath, '/tmp/audit.jsonl');
});
