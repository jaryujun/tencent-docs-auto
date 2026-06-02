# 虚拟列表操作最佳实践

## 问题

虚拟列表（Virtual List）只渲染可视区域内的 DOM 节点。滚动后，DOM 节点被复用——同一个 DOM 元素可能绑定到不同的数据行。

这导致：
- 展开 A 的条目后，点击输入框可能实际点在 B 的输入框上
- 评论发送后，评论内容出现在错误的人员名下
- 传统的 DOM 选择器（`.first()`、`nth-child`）在虚拟列表下不可靠

## 解决方案

### 原则 1：每次操作前重新定位

不要缓存 DOM 引用。虚拟列表复用后，旧引用指向的元素可能已经绑定到其他数据。

```javascript
// ❌ 错误：缓存引用
const input = await page.$('.comment-input');
await input.click();

// ✅ 正确：每次操作前重新定位
const inputPos = await page.evaluate((targetName) => {
  const inputs = document.querySelectorAll('textarea, [contenteditable]');
  for (const inp of inputs) {
    const rect = inp.getBoundingClientRect();
    if (!isVisible(rect)) continue;
    // 验证归属
    if (belongsTo(inp, targetName)) {
      return { x: centerX(rect), y: centerY(rect) };
    }
  }
  return null;
}, targetName);
```

### 原则 2：展开后等待足够时间

虚拟列表的渲染是异步的。展开后必须等待 3-5 秒让内容完全渲染。

```javascript
await clickElement(name);
await new Promise(r => setTimeout(r, 4000)); // 等待虚拟列表重渲染
```

### 原则 3：滚动触发渲染

有时等待不够，需要主动滚动触发虚拟列表的懒加载。

```javascript
await page.mouse.wheel(0, 200);
await new Promise(r => setTimeout(r, 1000));
await page.mouse.wheel(0, -200);
await new Promise(r => setTimeout(r, 2000));
```

### 原则 4：归属验证

在点击任何交互元素前，验证它是否属于目标数据行。

```javascript
function verifyBelongsTo(element, targetName) {
  let el = element.parentElement;
  for (let i = 0; i < 15; i++) {
    if (!el) break;
    const text = el.textContent || '';
    if (text.includes('汇报给')) {
      return text.includes(targetName);
    }
    el = el.parentElement;
  }
  return false; // 找不到标识，保守返回 false
}
```

### 原则 5：操作后三步确认

1. 文本确认 — 评论内容出现在页面文本中
2. 归属确认 — 评论内容前面最近的标识属于目标人员
3. 截图存档 — pre/post 截图供人工复核

```javascript
// 步骤 1: 内容存在
const hasContent = text.includes(commentPrefix);
const hasAuthor = text.includes(authorName);
const hasTime = text.includes('刚刚') || text.includes('分钟前');

// 步骤 2: 归属正确
const searchBack = text.substring(contentIdx - 3000, contentIdx);
const nearestMarker = findLast('汇报给', searchBack);
assert(nearestMarker.name === targetName);

// 步骤 3: 截图
// pre/post 截图已保存
```

### 原则 6：处理完一个收起一个

展开的条目越多，虚拟列表压力越大，复用越频繁。处理完一个人员后立即收起。

```javascript
await processPerson(name);
await collapseEntry(name);
await new Promise(r => setTimeout(r, 1000));
```

## 虚拟列表引擎 API

```javascript
class VirtualListController {
  // 展开条目并等待渲染
  async expand(page, name, clickSelector, opts)

  // 收起条目
  async collapse(page, name, clickSelector)

  // 在指定数据范围内查找元素
  async findScopedElement(page, scopeName, selector, verifyFn)

  // 等待虚拟列表完全渲染
  async waitForRender(page, targetName, timeout)
}
```
