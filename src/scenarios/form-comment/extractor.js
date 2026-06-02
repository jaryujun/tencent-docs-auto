/**
 * 提交人提取器 — 从腾讯文档表单页面提取指定日期的所有提交人
 */

class SubmitterExtractor {
  /**
   * 从页面文本中提取指定日期的提交人员
   *
   * @param {import('playwright').Page} page
   * @param {string} targetDate - 目标日期，如 "5月29日"
   * @param {object} opts
   * @returns {Promise<string[]>}
   */
  async extract(page, targetDate, opts = {}) {
    const {
      submitterStrategy = 'preceding-line',
      submitterContext = 5, // 向上回溯的行数
    } = opts;

    if (submitterStrategy === 'preceding-line') {
      return await this.extractByPrecedingLine(page, targetDate, submitterContext);
    }

    throw new Error(`Unknown submitter strategy: ${submitterStrategy}`);
  }

  /**
   * 策略：在"提交于"行向上找最近的非空行作为人员姓名
   */
  async extractByPrecedingLine(page, targetDate, contextLines) {
    const names = await page.evaluate(
      ({ targetDate, contextLines }) => {
        const text = document.body.innerText;
        const lines = text.split('\n');
        const names = [];
        let inTargetDate = false;
        let foundDate = false;

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();

          if (line.includes(targetDate)) {
            inTargetDate = true;
            foundDate = true;
            continue;
          }

          // 遇到下一个日期，停止
          if (foundDate && /\d+月\d+日/.test(line) && !line.includes(targetDate)) {
            break;
          }

          if (!inTargetDate) continue;

          if (line.includes('提交于')) {
            for (let j = i - 1; j >= Math.max(0, i - contextLines); j--) {
              const candidate = lines[j].trim();
              if (
                candidate &&
                candidate.length > 1 &&
                candidate.length < 10 &&
                !candidate.includes('提交') &&
                !candidate.includes('汇报') &&
                !candidate.includes('星期') &&
                !candidate.includes(':') &&
                !candidate.includes('：') &&
                !/[\d]/.test(candidate) &&
                !/\d+月/.test(candidate) &&   // 排除日期行如"5月29日"
                !/已提交|未提交|无/.test(candidate) // 排除统计行
              ) {
                if (!names.includes(candidate)) {
                  names.push(candidate);
                }
                break;
              }
            }
          }
        }

        return names;
      },
      { targetDate, contextLines }
    );

    return names;
  }
}

module.exports = SubmitterExtractor;
