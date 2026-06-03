const fs = require('fs');
const path = require('path');

class CommentRollback {
  constructor(opts = {}) {
    this.screenshotDir = opts.screenshotDir || '/tmp/tencent-docs-screenshots';
  }

  async deleteCurrentRunComment(page, record) {
    const located = await this._locateComment(page, record);
    if (!located.safe) {
      return { status: 'delete_skipped_unsafe', reason: located.reason, located };
    }
    if (!located.deleteButton) {
      return { status: 'delete_failed', reason: 'delete_button_not_found', located };
    }

    const beforePath = await this._screenshot(page, record.targetName, 'before-delete');
    await page.mouse.click(located.deleteButton.x, located.deleteButton.y);
    await new Promise(r => setTimeout(r, 800));
    await this._confirmDeleteIfNeeded(page);
    await new Promise(r => setTimeout(r, 1500));

    const deleted = await this._verifyDeleted(page, record);
    const afterPath = await this._screenshot(page, record.targetName, 'after-delete');

    if (!deleted) {
      return {
        status: 'delete_failed',
        reason: 'comment_still_visible',
        beforePath,
        afterPath,
        located,
      };
    }

    return {
      status: 'deleted_after_error',
      beforePath,
      afterPath,
      locatedUnder: located.locatedUnder,
      matchMode: located.matchMode,
    };
  }

  async _locateComment(page, record) {
    return await page.evaluate((input) => {
      const freshTimePattern = /刚刚|秒前|分钟前/;
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.y > -20 && rect.y < window.innerHeight + 20;
      };
      const center = (el) => {
        const rect = el.getBoundingClientRect();
        return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
      };
      const textOf = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
      const all = Array.from(document.querySelectorAll('body *')).filter(visible);
      const exact = all.filter(el => textOf(el).includes(input.commentText));
      const prefix = input.commentPrefix
        ? all.filter(el => textOf(el).includes(input.commentPrefix))
        : [];

      const matches = exact.length > 0 ? exact : prefix;
      const matchMode = exact.length > 0 ? 'exact' : 'prefix';
      if (matches.length === 0) return { safe: false, reason: 'comment_not_found' };

      const uniqueText = new Set(matches.map(el => textOf(el)));
      if (matchMode === 'prefix' && uniqueText.size !== 1) {
        return { safe: false, reason: 'prefix_not_unique', count: uniqueText.size };
      }

      matches.sort((a, b) => textOf(a).length - textOf(b).length);
      let commentEl = matches[0];
      let container = commentEl;
      for (let i = 0; i < 8 && container; i++) {
        const text = textOf(container);
        if (text.includes(input.author) && freshTimePattern.test(text)) break;
        container = container.parentElement;
      }
      if (!container) return { safe: false, reason: 'comment_container_not_found' };

      const containerText = textOf(container);
      if (!containerText.includes(input.author)) return { safe: false, reason: 'author_not_matched' };
      if (!freshTimePattern.test(containerText)) return { safe: false, reason: 'fresh_time_not_matched' };

      const bodyText = document.body.innerText || '';
      const contentIdx = bodyText.indexOf(input.commentText);
      const prefixIdx = input.commentPrefix ? bodyText.indexOf(input.commentPrefix) : -1;
      const idx = contentIdx >= 0 ? contentIdx : prefixIdx;
      if (idx < 0) return { safe: false, reason: 'comment_text_not_located_in_body' };

      const before = bodyText.substring(Math.max(0, idx - 3000), idx);
      const markerIdx = before.lastIndexOf('汇报给');
      if (markerIdx === -1) return { safe: false, reason: 'owner_marker_not_found' };
      const nameSegment = before.substring(Math.max(0, markerIdx - 20), markerIdx).trim();
      const nameMatch = nameSegment.match(/([^\n，、]+)$/);
      const locatedUnder = nameMatch ? nameMatch[1] : null;
      if (!locatedUnder) return { safe: false, reason: 'owner_name_not_found' };

      const buttons = Array.from(container.querySelectorAll('button, [role="button"], [aria-label], [title]')).filter(visible);
      const deleteBtn = buttons.find(btn => {
        const text = textOf(btn);
        const aria = btn.getAttribute('aria-label') || '';
        const title = btn.getAttribute('title') || '';
        return [text, aria, title].some(value => /删除|delete/i.test(value));
      });

      return {
        safe: true,
        matchMode,
        locatedUnder,
        deleteButton: deleteBtn ? center(deleteBtn) : null,
      };
    }, record);
  }

  async _confirmDeleteIfNeeded(page) {
    const btn = await page.evaluate(() => {
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.y >= 0 && rect.y <= window.innerHeight;
      };
      const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(visible);
      const target = buttons.find(btn => /确定|确认|删除/.test((btn.textContent || '').trim()));
      if (!target) return null;
      const rect = target.getBoundingClientRect();
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
    });

    if (btn) {
      await page.mouse.click(btn.x, btn.y);
    }
  }

  async _verifyDeleted(page, record) {
    return await page.evaluate((input) => {
      const text = document.body.innerText || '';
      return !text.includes(input.commentText);
    }, record);
  }

  async _screenshot(page, targetName, phase) {
    fs.mkdirSync(this.screenshotDir, { recursive: true });
    const fileName = `${phase}-${targetName}-${Date.now()}.png`;
    const filePath = path.join(this.screenshotDir, fileName);
    await page.screenshot({ path: filePath, fullPage: false });
    return filePath;
  }
}

module.exports = CommentRollback;
