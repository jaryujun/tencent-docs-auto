/**
 * 评论验证器 — 发送前归属验证 + 发送后三步确认
 *
 * 修复：三步确认补齐截图步骤
 */

const fs = require('fs');
const path = require('path');

class CommentVerifier {
  /**
   * 发送前：验证输入框干净（无残留文字）
   */
  static async preSendCheck(page, targetName, opts = {}) {
    const inputValue = await page.evaluate(() => {
      const inputs = document.querySelectorAll('textarea, [contenteditable="true"], input[type="text"]');
      for (const inp of inputs) {
        const rect = inp.getBoundingClientRect();
        if (rect.width < 50 || rect.height < 15) continue;
        if (rect.y < 0 || rect.y > window.innerHeight) continue;
        return inp.value || inp.textContent || '';
      }
      return '';
    });

    if (inputValue && inputValue.length > 0) {
      return { inputClean: false, existingValue: inputValue.substring(0, 50) };
    }

    return { inputClean: true };
  }

  /**
   * 发送后第一步：确认评论内容已出现在页面文本中
   */
  static async verifyContentSent(page, opts) {
    const { author, commentPrefix } = opts;
    return await page.evaluate(
      ({ author, commentPrefix }) => {
        const text = document.body.innerText;
        const hasContent = text.includes(commentPrefix);
        const hasAuthor = text.includes(author);
        const hasTime =
          text.includes('刚刚') || text.includes('分钟前') || text.includes('秒前');

        if (hasContent && hasAuthor && hasTime) return 'sent';
        if (!hasContent) return 'content_not_found';
        if (!hasAuthor) return 'author_not_found';
        return 'time_not_found';
      },
      { author, commentPrefix }
    );
  }

  /**
   * 发送后第二步：确认评论归属于目标人员
   */
  static async verifyBelongsTo(page, opts) {
    const { targetName, commentPrefix } = opts;
    return await page.evaluate(
      ({ targetName, commentPrefix }) => {
        const text = document.body.innerText;
        const contentIdx = text.indexOf(commentPrefix);
        if (contentIdx === -1) return 'content_not_found';

        const searchBack = text.substring(Math.max(0, contentIdx - 3000), contentIdx);
        let searchIdx = searchBack.length;

        while (searchIdx > 0) {
          const idx = searchBack.lastIndexOf('汇报给', searchIdx);
          if (idx === -1) break;

          const nameStart = Math.max(0, idx - 20);
          const nameSegment = searchBack.substring(nameStart, idx).trim();
          const nameMatch = nameSegment.match(/([^\n，、]+)$/);
          const nearest = nameMatch ? nameMatch[1] : 'unknown';

          if (nearest === targetName) return 'verified';
          return 'mismatch:under_' + nearest;
        }

        return 'no_report_marker';
      },
      { targetName, commentPrefix }
    );
  }

  /**
   * 发送后第三步：截图存档
   */
  static async captureScreenshot(page, targetName, screenshotDir) {
    const fileName = `post-send-${targetName}-${Date.now()}.png`;
    const filePath = path.join(screenshotDir, fileName);

    if (screenshotDir && !fs.existsSync(screenshotDir)) {
      fs.mkdirSync(screenshotDir, { recursive: true });
    }

    await page.screenshot({ path: filePath, fullPage: false });
    return filePath;
  }

  /**
   * 三步确认：合并执行
   * @returns {{ passed: boolean, steps: object, screenshotPath: string }}
   */
  static async threeStepVerify(page, opts) {
    const { screenshotDir, author, commentPrefix, targetName } = opts;

    const step1 = await this.verifyContentSent(page, opts);
    const step2 = await this.verifyBelongsTo(page, opts);
    const step3 = await this.captureScreenshot(page, targetName, screenshotDir || '/tmp/tencent-docs-screenshots');

    const passed = step1 === 'sent' && step2 === 'verified';

    return {
      passed,
      steps: { step1, step2, step3: 'screenshot_saved' },
      screenshotPath: step3,
    };
  }
}

module.exports = CommentVerifier;
