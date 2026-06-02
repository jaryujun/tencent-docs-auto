const { chromium } = require('playwright');
const http = require('http');
const { execSync, spawn } = require('child_process');
const fs = require('fs');

/**
 * 获取浏览器 WebSocket Debugger URL
 * Chrome CDP 需要 ws:// 协议的完整 URL，直接传 http:// 会 404
 */
function getBrowserWsUrl(port = 18800) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.webSocketDebuggerUrl);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

/**
 * 启动 Chrome 进程并返回信息
 * @param {object} config - 浏览器配置
 * @returns {{ childProcess: import('child_process').ChildProcess, cdpPort: number, args: string[] }}
 */
async function launchBrowser(config = {}) {
  const {
    executablePath,
    cdpPort = 18800,
    dataDir,
    headless = true,
    viewport = { width: 1280, height: 900 },
    noProxy = true,
  } = config;

  if (!dataDir) {
    throw new Error('dataDir is required for persistent login state');
  }

  if (!executablePath) {
    // Try common locations
    const candidates = [
      `${process.env.HOME}/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome`,
      '/usr/bin/google-chrome',
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) { executablePath = p; break; }
    }
    if (!executablePath) {
      throw new Error('Chrome executable not found. Set browser.executablePath in config.');
    }
  }

  const chromeArgs = [
    `--remote-debugging-port=${cdpPort}`,
    '--no-sandbox',
    `--user-data-dir=${dataDir}`,
    '--no-first-run',
    '--noerrdialogs',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-software-rasterizer',
  ];

  if (headless) chromeArgs.push('--headless=new');

  if (noProxy) {
    process.env.no_proxy = 'localhost,127.0.0.1,::1';
    process.env.NO_PROXY = process.env.no_proxy;
  }

  // Ensure dataDir exists
  fs.mkdirSync(dataDir, { recursive: true });

  const child = spawn(executablePath, chromeArgs, {
    detached: true,
    stdio: 'ignore',
  });

  child.unref();
  return { childProcess: child, cdpPort, args: chromeArgs, executablePath };
}

/**
 * 通过 CDP 连接浏览器
 */
async function connectBrowser(cdpPort = 18800) {
  const wsUrl = await getBrowserWsUrl(cdpPort);
  const browser = await chromium.connectOverCDP(wsUrl, { timeout: 15000 });

  const context = browser.contexts()[0] || (await browser.newContext());
  const pages = context.pages();
  const page = pages.length > 0 ? pages[0] : await context.newPage();

  return { browser, page };
}

/**
 * 安全关闭浏览器
 * 先关页面 → 等待 cookies 写入 → 再关浏览器
 */
async function safeCloseBrowser(browser) {
  try {
    const contexts = browser.contexts() || [];
    for (const ctx of contexts) {
      const pages = ctx.pages() || [];
      for (const p of pages) {
        try {
          await p.close();
        } catch {}
      }
    }
    // 等待 cookies 写入磁盘
    await new Promise((r) => setTimeout(r, 2000));
    await browser.close();
  } catch (e) {
    console.error('Browser close error:', e.message);
  }
}

/**
 * 检测页面是否处于登录状态
 */
async function checkLoginStatus(page, keywords = [/扫码/, /登录/, /QR code/, /微信扫码/]) {
  const text = await page.evaluate(() => document.body.innerText);
  const needsLogin = keywords.some((k) => k.test(text));
  return { needsLogin, text: text.substring(0, 500) };
}

module.exports = {
  getBrowserWsUrl,
  launchBrowser,
  connectBrowser,
  safeCloseBrowser,
  checkLoginStatus,
};
