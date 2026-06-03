/**
 * 评论生成器 — 根据日报内容生成一句话评论
 */

class CommentGenerator {
  constructor(opts = {}) {
    this.generatorConfig = opts || {};
    const style = opts.style || opts;

    this.avoidWords = style.avoidWords || [
      '建议先', '可以先', '最好先', '赋能', '闭环', '抓手'
    ];
    this.technicalWords = style.technicalWords || [
      '接口', '代码', '联调', '自测', '发布', '上线', '数据库', '缓存',
      '脚本', '组件', '页面', '函数', '字段', 'bug', 'Bug'
    ];
    this.maxLength = style.maxLength ?? 1; // 句子数，默认严格 1 句
    this.minChars = style.minChars ?? 25;
    this.maxChars = style.maxChars ?? 40;
    this.recentComments = [];
  }

  /**
   * 从日报内容中提取关键工作点
   */
  extractWorkPoints(content) {
    const points = [];
    const lines = content.split('\n');
    let inWork = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed === '今日工作' || trimmed.startsWith('今日工作')) {
        inWork = true;
        continue;
      }
      if (trimmed === '明日计划' || trimmed.startsWith('明日计划')) {
        inWork = false;
        continue;
      }
      if (inWork && trimmed.length > 3 && !trimmed.includes('未填写')) {
        points.push(trimmed);
      }
    }

    return points;
  }

  /**
   * 生成管理层视角的一句话评论。
   *
   * 不输出具体开发动作，不展开技术细节；重点覆盖风险、节奏、规范、
   * 可维护性和后续扩展。
   */
  generateManagementComment(content, context = {}) {
    const workPoints = context.workPoints?.length
      ? context.workPoints
      : this.extractWorkPoints(content);
    const source = workPoints.join('\n') || content || '';
    const candidates = this._managementCandidates(source);
    const start = this._hash(source) % candidates.length;

    for (let i = 0; i < candidates.length; i++) {
      const comment = candidates[(start + i) % candidates.length];
      if (this.validate(comment) && !this.recentComments.includes(comment)) {
        this._remember(comment);
        return comment;
      }
    }

    for (const comment of candidates) {
      if (this.validate(comment)) {
        this._remember(comment);
        return comment;
      }
    }

    return null;
  }

  /**
   * 基于模板生成评论（不需要 AI key）
   */
  generateFromTemplate(content, rules = []) {
    const workPoints = this.extractWorkPoints(content);

    for (const rule of rules) {
      const { keywords, template } = rule;
      for (const point of workPoints) {
        for (const kw of keywords) {
          if (point.includes(kw)) {
            const comment = template.replace('{item}', point.substring(0, 20));
            if (this.validate(comment)) {
              return comment;
            }
          }
        }
      }
    }

    return null; // 无匹配模板
  }

  /**
   * 验证评论是否符合风格要求
   */
  validate(comment) {
    if (!comment) return false;

    // 检查禁用词
    for (const word of this.avoidWords) {
      if (comment.includes(word)) return false;
    }

    // 检查长度（不超过 2 个句号/问号/感叹号）
    const sentenceCount = (comment.match(/[。！？.!?]/g) || []).length;
    if (sentenceCount > this.maxLength) return false;

    const charCount = Array.from(comment.replace(/\s/g, '')).length;
    if (charCount < this.minChars || charCount > this.maxChars) return false;

    for (const word of this.technicalWords) {
      if (comment.includes(word)) return false;
    }

    return true;
  }

  _managementCandidates(content) {
    const text = content || '';
    const candidates = [];

    if (/排期|延期|阻塞|依赖|风险|问题|异常|卡/.test(text)) {
      candidates.push(
        '当前要持续关注风险暴露节奏，避免影响后续整体推进。',
        '风险点需要保持持续可见，整体节奏才更容易稳定下来。'
      );
    }

    if (/规则|流程|规范|配置|口径|标准/.test(text)) {
      candidates.push(
        '当前阶段重点还是统一规则口径，减少后续反复调整成本。',
        '前期规则沉淀越扎实，后续整体扩展和维护会更加稳定。'
      );
    }

    if (/优化|改造|重构|调整|迁移/.test(text)) {
      candidates.push(
        '当前改造阶段要兼顾维护成本，避免后续配置反复调整。',
        '改造推进中要留意长期维护，别让后续扩展受到明显限制。'
      );
    }

    if (/多个|并行|同步|对接|协同|跟进/.test(text)) {
      candidates.push(
        '近期并行事项较多，需要持续关注整体推进节奏变化情况。',
        '并行事项要保持节奏清晰，避免后续协作成本持续上升。'
      );
    }

    candidates.push(
      '当前阶段重点是稳住交付节奏，同时兼顾后续维护成本。',
      '现阶段要把整体节奏和质量持续稳住，避免后续反复补位。',
      '整体推进节奏保持持续稳定，后续扩展和维护会更加从容。',
      '当前工作要持续关注边界清晰度，减少后续整体维护压力。',
      '阶段推进保持稳健即可，关键是减少后续反复调整成本。',
      '当前积累要更利于持续复用，后续扩展和协作才更稳定。'
    );

    return [...new Set(candidates)];
  }

  _hash(text) {
    let hash = 0;
    for (const ch of text) {
      hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    }
    return hash;
  }

  _remember(comment) {
    this.recentComments.push(comment);
    if (this.recentComments.length > 8) this.recentComments.shift();
  }
}

module.exports = CommentGenerator;
