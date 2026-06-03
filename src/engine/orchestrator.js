/**
 * Orchestrator — 主流程编排
 *
 * 串联 browser → extractor → virtual-list → generator → verifier → summary
 */

const { launchBrowser, connectBrowser, safeCloseBrowser, checkLoginStatus } = require('../platform/browser');
const SubmitterExtractor = require('../scenarios/form-comment/extractor');
const VirtualListController = require('../engine/virtual-list');
const CommentVerifier = require('../engine/verifier');
const CommentGenerator = require('../engine/generator');
const CommentRollback = require('../engine/rollback');
const RunAudit = require('../engine/run-audit');
const ExternalComments = require('../engine/external-comments');

class Orchestrator {
  constructor(config, logger = console) {
    this.config = config;
    this.sc = config.scenarioConfig;
    this.logger = logger;
    this.vl = new VirtualListController();
    this.extractor = new SubmitterExtractor();
    this.generator = new CommentGenerator(this.sc.comment?.generatorConfig || {});
    this.externalComments = new ExternalComments(this.generator);
    if (this.sc.comment?.externalCommentsPath) {
      this.externalComments.load(this.sc.comment.externalCommentsPath);
    }
    this.audit = new RunAudit({
      logPath: config.rollback?.runLogPath,
    });
    this.rollback = new CommentRollback({
      screenshotDir: config.screenshotDir || '/tmp/tencent-docs-screenshots',
    });
    this.results = [];
  }

  async run() {
    const { login, browser: browserCfg } = this.config;
    let browser;

    try {
      // 1. 启动 Chrome
      this.logger.log('[1/7] 启动 Chrome...');
      const launchInfo = await launchBrowser({
        executablePath: browserCfg.executablePath,
        cdpPort: browserCfg.cdpPort,
        dataDir: login.dataDir,
        headless: browserCfg.headless,
        noProxy: browserCfg.noProxy,
      });
      this.logger.log(`  Chrome PID: ${launchInfo.childProcess.pid || 'detached'}`);

      // 等 CDP 就绪
      await this._waitForCDP(browserCfg.cdpPort, 15000);

      // 2. CDP 连接
      this.logger.log('[2/7] CDP 连接...');
      const conn = await connectBrowser(browserCfg.cdpPort);
      browser = conn.browser;
      const page = conn.page;
      await page.setViewportSize(browserCfg.viewport || { width: 1280, height: 900 });

      // 3. 打开文档
      this.logger.log('[3/7] 打开文档...');
      await page.goto(this.sc.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await new Promise(r => setTimeout(r, 3000));

      // 4. 检查登录态
      const loginCheck = await checkLoginStatus(page);
      if (loginCheck.needsLogin) {
        this.logger.log('[!] 登录态丢失，截图通知用户...');
        const shotPath = `/tmp/tencent-docs-login-lost-${Date.now()}.png`;
        await page.screenshot({ path: shotPath });
        return { status: 'login_required', screenshotPath: shotPath, browser };
      }

      // 5. 提取提交人员
      this.logger.log('[4/7] 提取提交人员...');
      const targetDate = this._extractTargetDate();
      const allSubmitters = await this.extractor.extract(page, targetDate, this.sc.extract || {});
      this.logger.log(`  提交人员: ${allSubmitters.join(', ') || '无'}`);

      if (allSubmitters.length === 0) {
        this.logger.log('[!] 无人提交');
        await safeCloseBrowser(browser);
        return { status: 'no_submitters', date: targetDate };
      }

      // 6. 确定评论范围
      let targets = [...allSubmitters];
      if (this.sc.comment?.scope === 'specified' && this.sc.comment.scopeNames?.length) {
        targets = allSubmitters.filter(n => this.sc.comment.scopeNames.includes(n));
        this.logger.log(`  范围过滤: ${targets.join(', ') || '无匹配'}`);
        if (targets.length === 0) {
          this.logger.log('[!] 范围内无人提交');
          await safeCloseBrowser(browser);
          return { status: 'no_submitters_in_scope', date: targetDate };
        }
      }

      // 7. 逐个评论
      this.logger.log(`[5/7] 开始逐条评论 (${targets.length}人)...`);
      const currentUser = this._requireCurrentUser();

      for (const name of targets) {
        const result = await this._processPerson(page, name, currentUser);
        this.results.push({ name, ...result });
        this.logger.log(`  ${name}: ${result.status}`);
      }

      // 8. 关闭浏览器
      this.logger.log('[6/7] 关闭浏览器...');
      await safeCloseBrowser(browser);
      browser = null;

      // 9. 生成汇总
      this.logger.log('[7/7] 生成汇总...');
      const summary = this._generateSummary(targetDate);

      return { status: 'completed', summary, results: this.results };

    } catch (err) {
      this.logger.error(`[!] 运行异常: ${err.message}`);
      if (browser) {
        try { await safeCloseBrowser(browser); } catch {}
      }
      return { status: 'error', reason: err.message.substring(0, 200), results: this.results };
    }
  }

  async _processPerson(page, name, currentUser) {
    const safety = this.sc.safety || {};
    const maxRetries = safety.maxRetries ?? 2;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this._tryProcessPerson(page, name, currentUser);
      } catch (err) {
        if (attempt === maxRetries) {
          return { status: 'error', reason: err.message.substring(0, 150) };
        }
        this.logger.log(`  ${name} 第${attempt + 1}次重试...`);
        await new Promise(r => setTimeout(r, 2000));
      }
    }
  }

  async _tryProcessPerson(page, name, currentUser) {
    const safety = this.sc.safety || {};
    const commentCfg = this.sc.comment || {};

    // a. 展开
    const expandResult = await this.vl.expand(page, name, {
      waitMs: safety.expandWaitMs ?? 4000,
    });
    if (!expandResult.success) return expandResult;

    // b. 检查是否已有评论
    const existing = await this._checkExistingComment(page, name, currentUser);
    if (existing === 'exists') {
      await this.vl.collapse(page, name, { waitMs: safety.collapseWaitMs ?? 1000 });
      return { status: 'skipped', reason: '已有评论' };
    }

    // c. 提取日报内容
    const reportContent = await this._extractReportContent(page, name);

    // d. 生成评论
    let commentText;
    if (commentCfg.generator === 'external') {
      commentText = this.externalComments.get(name);
      if (!commentText) {
        await this.vl.collapse(page, name, { waitMs: safety.collapseWaitMs ?? 1000 });
        return { status: 'external_comment_missing', reason: 'Agent供稿缺失' };
      }
      if (!this.generator.validate(commentText)) {
        await this.vl.collapse(page, name, { waitMs: safety.collapseWaitMs ?? 1000 });
        return { status: 'external_comment_invalid', reason: 'Agent供稿评论不符合风格规则' };
      }
    } else if (commentCfg.generator === 'template' && commentCfg.generatorConfig?.rules) {
      commentText = this.generator.generateFromTemplate(reportContent, commentCfg.generatorConfig.rules);
    } else if (commentCfg.generator === 'management-template') {
      commentText = this._defaultComment(reportContent);
    }
    if (!commentText && commentCfg.generator !== 'external') {
      commentText = this._defaultComment(reportContent);
    }

    // e. 填写评论
    const inputResult = await this._typeComment(page, commentText);
    if (inputResult !== 'ok') return { status: 'error', reason: inputResult };

    // f. 发送前验证
    const preCheck = await CommentVerifier.preSendCheck(page, name, { commentPrefix: commentText.substring(0, 10) });
    if (!preCheck.inputClean) {
      return { status: 'error', reason: '输入框不干净: ' + (preCheck.existingValue || '') };
    }

    // g. 定位发送按钮并点击
    const btnResult = await this._findAndClickSendButton(page, name);
    if (btnResult !== 'ok') return { status: 'error', reason: btnResult };

    const sentRecord = this.audit.sent({
      targetName: name,
      author: currentUser,
      commentText,
      commentPrefix: commentText.substring(0, 10),
      sentAt: new Date().toISOString(),
    });

    // h. 截图 pre（在点击前，但上面已点，这里简化：点击后截图）
    // 理想应在点击前截图，但流程已合并，post 截图由三步确认负责

    // i. 三步确认
    const screenshotDir = this.config.screenshotDir || '/tmp/tencent-docs-screenshots';
    const verifyResult = await CommentVerifier.threeStepVerify(page, {
      author: currentUser,
      commentPrefix: commentText.substring(0, 10),
      targetName: name,
      screenshotDir,
    });

    if (!verifyResult.passed) {
      this.logger.log(`  ${name} 验证失败: ${JSON.stringify(verifyResult.steps)}`);

      // 错位是最严重异常
      if (verifyResult.steps.step2?.startsWith('mismatch')) {
        return await this._handlePostSendFailure(page, {
          baseStatus: 'misalignment',
          sentRecord,
          verifyResult,
          screenshotPath: verifyResult.screenshotPath,
        });
      }
      return await this._handlePostSendFailure(page, {
        baseStatus: 'verify_failed',
        sentRecord,
        verifyResult,
        screenshotPath: verifyResult.screenshotPath,
      });
    }

    this.audit.verified({
      targetName: name,
      author: currentUser,
      commentText,
      commentPrefix: commentText.substring(0, 10),
    });

    // j. 收起
    await this.vl.collapse(page, name, { waitMs: safety.collapseWaitMs ?? 1000 });

    return { status: 'success', comment: commentText, screenshotPath: verifyResult.screenshotPath };
  }

  async _handlePostSendFailure(page, opts) {
    const { baseStatus, sentRecord, verifyResult, screenshotPath } = opts;
    const baseResult = {
      status: baseStatus,
      screenshotPath,
      steps: verifyResult.steps,
    };

    if (!this.config.rollback?.autoDeleteOnError) {
      this.audit.rollback({
        status: 'delete_skipped_unsafe',
        reason: 'auto_delete_disabled',
        targetName: sentRecord.targetName,
        commentPrefix: sentRecord.commentPrefix,
      });
      return baseResult;
    }

    const rollbackResult = await this.rollback.deleteCurrentRunComment(page, sentRecord);
    this.audit.rollback({
      ...rollbackResult,
      targetName: sentRecord.targetName,
      commentPrefix: sentRecord.commentPrefix,
      originalStatus: baseStatus,
    });

    if (rollbackResult.status === 'deleted_after_error') {
      return {
        status: 'deleted_after_error',
        originalStatus: baseStatus,
        screenshotPath,
        rollback: rollbackResult,
        steps: verifyResult.steps,
      };
    }

    return {
      status: rollbackResult.status,
      originalStatus: baseStatus,
      reason: rollbackResult.reason,
      screenshotPath,
      rollback: rollbackResult,
      steps: verifyResult.steps,
    };
  }

  async _checkExistingComment(page, targetName, author) {
    return await page.evaluate(({ targetName, author }) => {
      const text = document.body.innerText;
      const idx = text.indexOf(targetName);
      if (idx === -1) return 'not_found';

      const segment = text.substring(idx, idx + 3000);
      const authorIdx = segment.indexOf(author);
      if (authorIdx === -1) return 'none';

      const afterAuthor = segment.substring(authorIdx, authorIdx + 100);
      const hasTime = /刚刚|分钟前|秒前|\d+\s*小时/.test(afterAuthor);
      return hasTime ? 'exists' : 'none';
    }, { targetName, author });
  }

  async _extractReportContent(page, name) {
    return await page.evaluate(() => {
      return document.body.innerText || '';
    });
  }

  async _typeComment(page, text) {
    const inputInfo = await page.evaluate(() => {
      const inputs = document.querySelectorAll('textarea, [contenteditable="true"]');
      for (const inp of inputs) {
        const rect = inp.getBoundingClientRect();
        if (rect.width > 50 && rect.height > 15 && rect.y > 0 && rect.y < window.innerHeight) {
          return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
        }
      }
      return null;
    });

    if (!inputInfo) return 'input_not_found';

    await page.mouse.click(inputInfo.x, inputInfo.y);
    await new Promise(r => setTimeout(r, 800));
    await page.keyboard.type(text, { delay: 50 });
    await new Promise(r => setTimeout(r, 800));

    return 'ok';
  }

  async _findAndClickSendButton(page, targetName) {
    const btnInfo = await page.evaluate((targetName) => {
      const btns = document.querySelectorAll('BUTTON');
      for (const btn of btns) {
        const rect = btn.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.y < 0 || rect.y > window.innerHeight) continue;
        const text = btn.textContent.trim();
        if (text === '发送' || text.includes('发送')) {
          // 归属验证
          let el = btn.parentElement;
          for (let i = 0; i < 15; i++) {
            if (!el) break;
            const parentText = el.textContent || '';
            if (parentText.includes('汇报给')) {
              if (parentText.includes(targetName)) {
                return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2), verified: true };
              }
              return { verified: false, under: parentText.match(/^([^\n，、]+)/)?.[1] || 'unknown' };
            }
            el = el.parentElement;
          }
          return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2), verified: 'no_marker' };
        }
      }
      return null;
    }, targetName);

    if (!btnInfo) return 'btn_not_found';
    if (btnInfo.verified === false) return 'btn_mismatch:under_' + btnInfo.under;

    await page.mouse.click(btnInfo.x, btnInfo.y);
    await new Promise(r => setTimeout(r, 3000));

    return 'ok';
  }

  _defaultComment(content) {
    return this.generator.generateManagementComment(content)
      || '当前阶段重点是稳住交付节奏，同时兼顾后续维护成本。';
  }

  _generateSummary(date) {
    const total = this.results.length;
    const success = this.results.filter(r => r.status === 'success').length;
    const skipped = this.results.filter(r => r.status === 'skipped').length;
    const errors = this.results.filter(r => r.status === 'error').length;
    const externalMissing = this.results.filter(r => r.status === 'external_comment_missing').length;
    const externalInvalid = this.results.filter(r => r.status === 'external_comment_invalid').length;
    const misalign = this.results.filter(r => r.status === 'misalignment').length;
    const deleted = this.results.filter(r => r.status === 'deleted_after_error').length;
    const deleteFailed = this.results.filter(r => r.status === 'delete_failed' || r.status === 'delete_skipped_unsafe').length;

    const lines = this.results.map(r => {
      const icon = r.status === 'success' ? '✅' : r.status === 'skipped' ? '⏭️' : r.status === 'misalignment' ? '❌' : '⚠️';
      const detail = r.comment ? r.comment.substring(0, 40) : (r.reason || r.status);
      return `${icon} ${r.name}：${detail}`;
    });

    return [
      `⚡ 日报评论完成（${date}）`,
      '',
      `提交 ${total} 人，成功 ${success}，跳过 ${skipped}，失败 ${errors}`,
      externalMissing > 0 ? `Agent供稿缺失 ${externalMissing} 人` : '',
      externalInvalid > 0 ? `Agent供稿无效 ${externalInvalid} 人` : '',
      misalign > 0 ? `⚠️ 评论错位 ${misalign} 人（需人工确认）` : '',
      deleted > 0 ? `已自动删除异常评论 ${deleted} 条` : '',
      deleteFailed > 0 ? `⚠️ 自动删除未完成 ${deleteFailed} 条（需人工确认）` : '',
      '',
      ...lines,
    ].filter(Boolean).join('\n');
  }

  _extractTargetDate() {
    // 默认：前一个工作日
    const now = new Date();
    const day = now.getDay();
    const offset = day === 1 ? 3 : day === 0 ? 2 : 1;
    const target = new Date(now);
    target.setDate(target.getDate() - offset);
    return `${target.getMonth() + 1}月${target.getDate()}日`;
  }

  _requireCurrentUser() {
    const currentUser = this.sc.comment?.currentUser;
    if (typeof currentUser !== 'string' || currentUser.trim() === '') {
      throw new Error('scenarioConfig.comment.currentUser 是必填项，用于评论归属验证和自动删除安全检查');
    }
    return currentUser.trim();
  }

  async _waitForCDP(port, timeout) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`);
        if (res.ok) return;
      } catch {}
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error(`CDP 超时 (${timeout}ms)`);
  }
}

module.exports = Orchestrator;
