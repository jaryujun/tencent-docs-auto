const test = require('node:test');
const assert = require('node:assert/strict');
const CommentRollback = require('../src/engine/rollback');

class TestRollback extends CommentRollback {
  constructor(sequence) {
    super({ screenshotDir: '/tmp/tencent-docs-auto-test-screenshots' });
    this.sequence = sequence;
  }

  async _locateComment() {
    return this.sequence.located;
  }

  async _screenshot(_page, _targetName, phase) {
    return `/tmp/${phase}.png`;
  }

  async _confirmDeleteIfNeeded() {}

  async _verifyDeleted() {
    return this.sequence.deleted;
  }
}

function fakePage() {
  return {
    mouse: {
      clicks: [],
      async click(x, y) {
        this.clicks.push({ x, y });
      },
    },
  };
}

const record = {
  targetName: '张三',
  author: '你的姓名',
  commentText: '当前阶段重点还是统一规则口径，减少后续反复调整成本。',
  commentPrefix: '当前阶段重点还',
};

test('rollback deletes current run comment when safety checks pass', async () => {
  const rollback = new TestRollback({
    located: { safe: true, locatedUnder: '李四', matchMode: 'exact', deleteButton: { x: 10, y: 20 } },
    deleted: true,
  });

  const result = await rollback.deleteCurrentRunComment(fakePage(), record);

  assert.equal(result.status, 'deleted_after_error');
  assert.equal(result.locatedUnder, '李四');
});

test('rollback skips when prefix is not unique', async () => {
  const rollback = new TestRollback({
    located: { safe: false, reason: 'prefix_not_unique', count: 2 },
    deleted: false,
  });

  const result = await rollback.deleteCurrentRunComment(fakePage(), record);

  assert.equal(result.status, 'delete_skipped_unsafe');
  assert.equal(result.reason, 'prefix_not_unique');
});

test('rollback fails when delete button is not found', async () => {
  const rollback = new TestRollback({
    located: { safe: true, locatedUnder: '李四', matchMode: 'exact', deleteButton: null },
    deleted: false,
  });

  const result = await rollback.deleteCurrentRunComment(fakePage(), record);

  assert.equal(result.status, 'delete_failed');
  assert.equal(result.reason, 'delete_button_not_found');
});
