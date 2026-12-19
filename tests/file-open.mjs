import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const url = pathToFileURL(path.resolve(HERE, '..', 'web', 'index.html')).href;

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(url);
await page.waitForSelector('.empty h2');
console.log('opened:', await page.title());
await page.click('.tab-write');
await page.waitForSelector('#ed-title');
await page.fill('#ed-title', '本地文件');
await page.fill('#ed-body', '直接用浏览器打开也能写。');
await page.waitForFunction(() => (document.querySelector('#ed-save')?.textContent || '').startsWith('已保存'), null, { timeout: 8000 });
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
await page.reload();
await page.waitForSelector('.reader-title');
console.log('after reload:', await page.locator('.reader-title').textContent(), '|', await page.locator('.reader-body').textContent());
console.log('storage mode toast:', await page.locator('.toast').allTextContents());
console.log('errors:', errors);
await browser.close();
