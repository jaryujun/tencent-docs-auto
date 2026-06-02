/**
 * 虚拟列表操作引擎
 *
 * 解决虚拟列表（Virtual List）下 DOM 复用导致的操作错位问题。
 * 核心策略：重新定位 → 归属验证 → 操作后确认
 */

class VirtualListController {
  /**
   * 展开指定人员的条目并等待虚拟列表渲染
   *
   * @param {import('playwright').Page} page
   * @param {string} name - 人员姓名
   * @param {object} opts
   * @param {number} opts.waitMs - 展开后等待时间，默认 4000ms
   * @param {boolean} opts.scrollTrigger - 是否滚动触发渲染
   */
  async expand(page, name, opts = {}) {
    const { waitMs = 4000, scrollTrigger = true } = opts;

    // 1. 找到并点击姓名
    const scrollResult = await page.evaluate((n) => {
      const els = Array.from(document.querySelectorAll('*'));
      for (const el of els) {
        if (el.textContent.trim() === n && el.offsetParent !== null) {
          el.scrollIntoView({ block: 'center' });
          el.click();
          return { found: true, tagName: el.tagName };
        }
      }
      return { found: false };
    }, name);

    if (!scrollResult.found) {
      return { success: false, reason: 'element_not_found' };
    }

    // 2. 可选：滚动触发虚拟列表懒加载
    if (scrollTrigger) {
      await page.mouse.wheel(0, 150);
      await new Promise((r) => setTimeout(r, 800));
      await page.mouse.wheel(0, -150);
      await new Promise((r) => setTimeout(r, 800));
    }

    // 3. 等待虚拟列表完全渲染
    await new Promise((r) => setTimeout(r, waitMs));

    // 4. 验证：目标人员的内容是否已可见
    const rendered = await page.evaluate((n) => {
      return document.body.innerText.includes(n) && document.body.innerText.includes('汇报给');
    }, name);

    return { success: true, rendered };
  }

  /**
   * 收起指定人员的条目
   */
  async collapse(page, name, opts = {}) {
    const { waitMs = 1000 } = opts;

    await page.evaluate((n) => {
      const els = Array.from(document.querySelectorAll('*'));
      for (const el of els) {
        if (el.textContent.trim() === n && el.offsetParent !== null) {
          el.click();
          break;
        }
      }
    }, name);

    await new Promise((r) => setTimeout(r, waitMs));
    return { success: true };
  }

  /**
   * 在指定数据范围内查找可见元素，并验证归属
   *
   * 这是虚拟列表下最核心的安全操作——确保找到的输入框/按钮属于目标人员。
   *
   * @param {import('playwright').Page} page
   * @param {string} scopeName - 目标人员姓名（归属标识）
   * @param {string} selector - CSS 选择器
   * @param {function} verifyFn - 自定义归属验证函数 (element, scopeName) => boolean
   * @param {string} markerKeyword - 归属标识关键词，默认 '汇报给'
   */
  async findScopedElement(page, scopeName, selector, opts = {}) {
    const { verifyFn = null, markerKeyword = '汇报给' } = opts;

    const result = await page.evaluate(
      ({ scopeName, selector, markerKeyword }) => {
        const elements = document.querySelectorAll(selector);
        const visible = [];

        for (const el of elements) {
          const rect = el.getBoundingClientRect();
          if (rect.width < 10 || rect.height < 10) continue;
          if (rect.y < 0 || rect.y > window.innerHeight) continue;
          visible.push({ el, rect });
        }

        if (visible.length === 0) {
          return { found: false, reason: 'no_visible_elements' };
        }

        // 取第一个可见元素，验证归属
        const first = visible[0];
        const rect = first.rect;

        // DOM 父链向上查找归属标识
        let el = first.el.parentElement;
        for (let i = 0; i < 20; i++) {
          if (!el) break;
          const text = el.textContent || '';
          if (text.includes(markerKeyword)) {
            if (text.includes(scopeName)) {
              return {
                x: Math.round(rect.x + rect.width / 2),
                y: Math.round(rect.y + rect.height / 2),
                found: true,
                verified: true,
              };
            }
            const nameMatch = text.match(/^([^\n，、]+)/);
            return {
              found: true,
              verified: false,
              under: nameMatch ? nameMatch[1] : 'unknown',
            };
          }
          el = el.parentElement;
        }

        // 没找到标识，返回 no_marker（保守策略：由调用方决定是否继续）
        return {
          x: Math.round(rect.x + rect.width / 2),
          y: Math.round(rect.y + rect.height / 2),
          found: true,
          verified: 'no_marker',
        };
      },
      { scopeName, selector, markerKeyword }
    );

    return result;
  }

  /**
   * 等待虚拟列表完成渲染
   * 通过检查目标元素是否存在于页面文本中来判断
   */
  async waitForRender(page, targetName, opts = {}) {
    const { timeout = 10000, interval = 500 } = opts;
    const start = Date.now();

    while (Date.now() - start < timeout) {
      const rendered = await page.evaluate((n) => {
        return document.body.innerText.includes(n);
      }, targetName);
      if (rendered) return { success: true };
      await new Promise((r) => setTimeout(r, interval));
    }

    return { success: false, reason: 'timeout' };
  }

  /**
   * 批量遍历：对目标列表逐人执行操作，失败不阻塞
   *
   * @param {import('playwright').Page} page
   * @param {string[]} names
   * @param {function} processFn - (page, name) => Promise<{status, ...}>
   */
  async processEach(page, names, processFn) {
    const results = [];
    for (const name of names) {
      try {
        const result = await processFn(page, name);
        results.push({ name, ...result });
      } catch (err) {
        results.push({ name, status: 'error', reason: err.message.substring(0, 150) });
      }
    }
    return results;
  }
}

module.exports = VirtualListController;
