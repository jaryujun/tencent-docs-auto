const test = require('node:test');
const assert = require('node:assert/strict');
const CommentGenerator = require('../src/engine/generator');

test('management comments satisfy length and style validation', () => {
  const generator = new CommentGenerator();
  const comment = generator.generateManagementComment('今日工作\n多个事项并行同步对接\n明日计划');

  assert.equal(generator.validate(comment), true);
  assert.ok(Array.from(comment.replace(/\s/g, '')).length >= 25);
  assert.ok(Array.from(comment.replace(/\s/g, '')).length <= 40);
});

test('management comment validation rejects direct technical instruction', () => {
  const generator = new CommentGenerator();
  assert.equal(generator.validate('建议先改接口并自测。'), false);
});
