/**
 * 评论生成器 — 根据日报内容生成一句话评论
 */

class CommentGenerator {
  constructor(opts = {}) {
    this.avoidWords = opts.avoidWords || [
      '建议', '前瞻性', '标准化', '沉淀', '体系', '框架'
    ];
    this.maxLength = opts.maxLength ?? 1; // 句子数，默认严格 1 句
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
   * 基于内容生成评论（AI 模式占位）
   * 实际使用时接入 OpenAI / Qwen 等模型
   */
  async generateFromAI(content, context = {}) {
    const { personName, workPoints, history = [] } = context;

    // TODO: 接入 AI 模型
    // const prompt = this.buildPrompt(personName, workPoints, history);
    // const response = await ai.generate(prompt);
    // return this.validate(response);

    // 当前返回占位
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

    return true;
  }
}

module.exports = CommentGenerator;
