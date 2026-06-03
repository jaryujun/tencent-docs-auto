const test = require('node:test');
const assert = require('node:assert/strict');
const CommentGenerator = require('../src/engine/generator');
const ExternalComments = require('../src/engine/external-comments');

test('external flow uses supplied comment when name matches', () => {
  const generator = new CommentGenerator();
  const external = new ExternalComments(generator);
  external.comments = new Map([
    ['张三', '当前阶段重点还是统一规则口径，减少后续反复调整成本。'],
  ]);

  const comment = external.get('张三');

  assert.equal(comment, '当前阶段重点还是统一规则口径，减少后续反复调整成本。');
  assert.equal(generator.validate(comment), true);
});

test('external flow does not fallback when name is missing', () => {
  const external = new ExternalComments(new CommentGenerator());
  external.comments = new Map([
    ['张三', '当前阶段重点还是统一规则口径，减少后续反复调整成本。'],
  ]);

  assert.equal(external.get('李四'), null);
});
