const fs = require('fs');
const os = require('os');
const path = require('path');

class RunAudit {
  constructor(opts = {}) {
    this.runId = opts.runId || `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    this.logPath = opts.logPath || path.join(os.tmpdir(), `tencent-docs-auto-${this.runId}.jsonl`);
  }

  append(event) {
    const entry = {
      runId: this.runId,
      ts: new Date().toISOString(),
      ...event,
    };

    fs.mkdirSync(path.dirname(this.logPath), { recursive: true });
    fs.appendFileSync(this.logPath, JSON.stringify(entry) + '\n', 'utf8');
    return entry;
  }

  sent(record) {
    return this.append({
      event: 'comment_sent',
      status: 'sent_pending_verify',
      ...record,
    });
  }

  verified(record) {
    return this.append({
      event: 'comment_verified',
      status: 'verified',
      ...record,
    });
  }

  rollback(record) {
    return this.append({
      event: 'comment_rollback',
      ...record,
    });
  }
}

module.exports = RunAudit;
