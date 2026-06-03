const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const originalLoad = Module._load;
Module._load = function mockPlaywright(request, parent, isMain) {
  if (request === 'playwright') {
    return { chromium: { connectOverCDP: async () => ({}) } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const Orchestrator = require('../src/engine/orchestrator');

Module._load = originalLoad;

function makeConfig(comment = {}) {
  return {
    browser: {},
    login: {},
    scenarioConfig: {
      comment,
    },
  };
}

test('orchestrator requires currentUser for ownership checks', () => {
  const orchestrator = new Orchestrator(makeConfig());

  assert.throws(
    () => orchestrator._requireCurrentUser(),
    /scenarioConfig\.comment\.currentUser 是必填项/
  );
});

test('orchestrator trims configured currentUser', () => {
  const orchestrator = new Orchestrator(makeConfig({ currentUser: '  你的姓名  ' }));

  assert.equal(orchestrator._requireCurrentUser(), '你的姓名');
});
