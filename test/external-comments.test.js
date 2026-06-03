const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const CommentGenerator = require('../src/engine/generator');
const ExternalComments = require('../src/engine/external-comments');

function tempJson(name, data) {
  const filePath = path.join(os.tmpdir(), `tencent-docs-auto-${name}-${Date.now()}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data), 'utf8');
  return filePath;
}

test('external comments loads valid comments by exact name', () => {
  const filePath = tempJson('valid', [
    { name: '张三', comment: '当前阶段重点还是统一规则口径，减少后续反复调整成本。' },
  ]);
  const external = new ExternalComments(new CommentGenerator()).load(filePath);

  assert.equal(external.get('张三'), '当前阶段重点还是统一规则口径，减少后续反复调整成本。');
  assert.equal(external.get('李四'), null);
});

test('external comments rejects duplicate names', () => {
  const filePath = tempJson('duplicate', [
    { name: '张三', comment: '当前阶段重点还是统一规则口径，减少后续反复调整成本。' },
    { name: '张三', comment: '前期规则沉淀越扎实，后续整体扩展和维护会更加稳定。' },
  ]);

  assert.throws(
    () => new ExternalComments(new CommentGenerator()).load(filePath),
    /duplicate external comment name/
  );
});

test('external comments rejects invalid comment style', () => {
  const filePath = tempJson('invalid', [
    { name: '张三', comment: '建议先改接口并自测。' },
  ]);

  assert.throws(
    () => new ExternalComments(new CommentGenerator()).load(filePath),
    /external comment invalid/
  );
});
