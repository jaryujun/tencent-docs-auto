/**
 * 表单评论场景入口
 *
 * 组合 extractor + orchestrator + summary delivery
 */

const fs = require('fs');
const path = require('path');

class FormCommentScenario {
  /**
   * @param {object} config - 已校验的完整配置
   * @param {object} delivery - 消息投递接口 { send: (target, text) => Promise }
   */
  constructor(config, delivery = null) {
    this.config = config;
    this.delivery = delivery;
    this.notifyTarget = config.login?.notifyOnLost;
  }

  async execute(opts = {}) {
    const { logger = console } = opts;

    // 解析评论范围
    if (opts.scopeNames) {
      this.config.scenarioConfig.comment.scope = 'specified';
      this.config.scenarioConfig.comment.scopeNames = opts.scopeNames;
    }

    // 覆盖目标日期
    if (opts.targetDate) {
      this._parsedTargetDate = opts.targetDate;
    }

    // 覆盖评论生成方式
    if (opts.commentGenerator) {
      this.config.scenarioConfig.comment.generator = opts.commentGenerator;
    }

    const Orchestrator = require('../engine/orchestrator');
    const orchestrator = new Orchestrator(this.config, logger);

    // 如果调用方提供了日期，覆盖 orchestrator 的默认提取
    if (this._parsedTargetDate) {
      orchestrator._extractTargetDate = () => this._parsedTargetDate;
    }

    const result = await orchestrator.run();

    // 处理特殊状态
    if (result.status === 'login_required') {
      await this._notifyLoginLost(result.screenshotPath);
      return result;
    }

    // 发送汇总
    if (result.status === 'completed' && result.summary) {
      if (this.delivery) {
        await this.delivery.send(this.notifyTarget, result.summary);
      } else {
        logger.log(result.summary);
      }
    }

    // 如果有评论错位，单独通知
    const misalignments = result.results?.filter(r => r.status === 'misalignment') || [];
    for (const m of misalignments) {
      const msg = `⚠️ 评论错位：${m.name}\n截图：${m.screenshotPath}\n请人工确认`;
      if (this.delivery) {
        await this.delivery.send(this.notifyTarget, msg);
      } else {
        logger.log(msg);
      }
    }

    const rollbackIssues = result.results?.filter(r =>
      r.status === 'delete_failed' || r.status === 'delete_skipped_unsafe'
    ) || [];
    for (const item of rollbackIssues) {
      const msg = `⚠️ 自动删除未完成：${item.name}\n原因：${item.reason || item.status}\n截图：${item.screenshotPath || '无'}\n请人工确认`;
      if (this.delivery) {
        await this.delivery.send(this.notifyTarget, msg);
      } else {
        logger.log(msg);
      }
    }

    const externalIssues = result.results?.filter(r =>
      r.status === 'external_comment_missing' || r.status === 'external_comment_invalid'
    ) || [];
    for (const item of externalIssues) {
      const msg = `⚠️ Agent供稿问题：${item.name}\n原因：${item.reason || item.status}\n请修正 comments.json 后重试`;
      if (this.delivery) {
        await this.delivery.send(this.notifyTarget, msg);
      } else {
        logger.log(msg);
      }
    }

    return result;
  }

  async _notifyLoginLost(screenshotPath) {
    const msg = `⚡ 企业微信登录态丢失，请扫码登录后告知我继续。\n\n截图：${screenshotPath}`;
    if (this.delivery) {
      await this.delivery.send(this.notifyTarget, msg);
    } else {
      console.log(msg);
    }
  }
}

module.exports = FormCommentScenario;
