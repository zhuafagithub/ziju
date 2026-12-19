/* 字句 · 端到端测试（使用本机 Edge，无头运行）
   运行前需启动本地服务：python -m http.server 8777 --bind 127.0.0.1 --directory web
   然后：node tests/e2e.mjs
*/
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SHOTS = path.join(ROOT, 'screens');
const ARTIFACTS = path.join(HERE, 'artifacts');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.ZIJU_URL || 'http://127.0.0.1:8777/';
const FIXTURE = path.join(HERE, 'fixture-backup.json');

fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(ARTIFACTS, { recursive: true });

function assert(condition, message) {
  if (!condition) throw new Error('断言失败：' + message);
}
function step(name) { console.log('\n▶ ' + name); }

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const externalRequests = [];
const errors = [];

function watch(page, label) {
  page.on('pageerror', (err) => errors.push(`[${label}] pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${label}] console: ${msg.text()}`);
  });
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(`[${label}] ${url}`);
    }
  });
}

async function settle(page) {
  await page.waitForTimeout(420);
  await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(80);
}

async function shot(page, name) {
  await settle(page);
  await page.screenshot({ path: path.join(SHOTS, name) });
}

async function waitSaved(page) {
  await page.waitForTimeout(520);
  await page.waitForFunction(() => {
    const el = document.querySelector('#ed-save');
    return el && el.textContent.startsWith('已保存');
  }, null, { timeout: 8000 });
}

async function saveDownload(page, clickAction, suggested) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 25000 }),
    clickAction()
  ]);
  if (suggested) {
    assert(download.suggestedFilename() === suggested, `下载文件名应为 ${suggested}，实际为 ${download.suggestedFilename()}`);
  }
  const target = path.join(ARTIFACTS, download.suggestedFilename());
  await download.saveAs(target);
  return target;
}

async function openExportSheetFromReader(page) {
  await page.click('[data-action="export-image"]');
  await page.waitForSelector('.sheet--export');
}

async function chooseSort(page, label) {
  await page.click('[data-action="open-sort-sheet"]');
  await page.waitForSelector('.sheet--sort');
  await page.locator('.option-item', { hasText: label }).click();
  await page.waitForSelector('.sheet--sort', { state: 'detached' });
}

async function importFixture(page) {
  await page.locator('a[href="#/settings"]:visible').first().click();
  await page.waitForSelector('.settings');
  await page.setInputFiles('#import-file', FIXTURE);
  await page.waitForSelector('.toast');
  assert((await page.locator('.toast').first().textContent()).includes('导入完成'), '应提示导入完成');
  await page.locator('.brand').click();
  await page.waitForSelector('.piece-card');
}

/* ================= 手机端 ================= */
step('手机端：初始空状态');
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  hasTouch: true,
  acceptDownloads: true
});
const page = await mobile.newPage();
watch(page, 'mobile');
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('.empty h2');
assert(await page.locator('.empty h2').textContent() === '还没有字句', '初始应为空状态');
assert(await page.locator('.tabbar .tab').count() === 3, '底部导航应有 3 项');
await shot(page, '01-empty-mobile.png');

step('手机端：导入示例备份、分类筛选与搜索');
await importFixture(page);
assert(await page.locator('.piece-card').count() === 5, '导入后应有 5 篇');
assert((await page.locator('.piece-card-title').first().textContent()) === '傍晚', '最近更新的应为「傍晚」');
assert(await page.locator('[data-cat-filter]').count() === 6, '应有「全部」加 5 个分类筛选项');
assert((await page.locator('.piece-card-paper').first().getAttribute('class')).includes('tpl-classic'), '卡片应带版式类名');
await page.locator('[data-cat-filter="sayings"]').click();
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 2);
assert(await page.locator('[data-cat-filter="sayings"]').getAttribute('aria-pressed') === 'true', '分类筛选应高亮');
await page.locator('[data-cat-filter="all"]').click();
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 5);
// 时间排序
await page.click('[data-action="open-sort-sheet"]');
await page.waitForSelector('.sheet--sort');
await shot(page, '16-sort-sheet-mobile.png');
await page.locator('.option-item', { hasText: '最早创建' }).click();
await page.waitForSelector('.sheet--sort', { state: 'detached' });
await page.waitForFunction(() => document.querySelector('.piece-card') && document.querySelector('.piece-card').textContent.includes('喜欢是棋逢对手'));
assert((await page.locator('.tool-select .tool-value').textContent()) === '最早创建', '排序按钮应显示当前排序');
await chooseSort(page, '最近创建');
await page.waitForFunction(() => document.querySelector('.piece-card') && document.querySelector('.piece-card').textContent.includes('傍晚'));
await chooseSort(page, '最近编辑');
await page.waitForFunction(() => document.querySelector('.piece-card-title') && document.querySelector('.piece-card-title').textContent === '傍晚');
// 搜索：按钮、回车、正文与分类名
await page.fill('#search-input', '橘子');
await page.click('.search-go');
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 1);
assert((await page.locator('.piece-card-title').textContent()) === '傍晚', '搜索「橘子」应命中「傍晚」');
await page.fill('#search-input', '电影');
await page.press('#search-input', 'Enter');
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 1);
assert((await page.locator('.piece-card-title').textContent()) === '夜航', '搜索分类名「电影」应命中「夜航」');
await page.fill('#search-input', '不存在的词');
await page.click('.search-go');
await page.waitForSelector('.empty--search');
await page.fill('#search-input', '');
await page.click('.search-go');
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 5);
await page.evaluate(() => window.scrollTo(0, 0));
await shot(page, '02-library-mobile.png');

step('手机端：新建字句（标题 / 正文 / 出处 / 分类）并即时完成保存');
await page.locator('.tab-write').click();
await page.waitForSelector('#ed-title');
assert(await page.locator('#ed-save').textContent() === '尚未落笔', '新篇初始应显示尚未落笔');
await page.fill('#ed-title', '练习');
await page.fill('#ed-body', '第一行。\n\n第三行，写长一点的字句，看看自动保存是否生效。');
await page.fill('#ed-source', '万发');
await page.locator('[data-cat="poem"]').click();
await waitSaved(page);
assert((await page.evaluate(() => location.hash)) === '#/new', '编辑过程中地址应保持 #/new，避免让 WebView 重置光标');
assert((await page.locator('#ed-count').textContent()) === '27 字', '字数统计应正确');
assert(await page.locator('[data-cat="poem"]').getAttribute('aria-pressed') === 'true', '分类应高亮为诗');
// 刷新后应自动回到刚才的草稿
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('#ed-title');
assert(/^#\/edit\/p/.test(await page.evaluate(() => location.hash)), '刷新后应恢复到刚才的草稿');
assert((await page.inputValue('#ed-title')) === '练习', '刷新后标题应恢复');
assert((await page.locator('#ed-body').inputValue()).includes('第三行'), '刷新后正文应恢复');
assert((await page.locator('#ed-source').inputValue()) === '万发', '刷新后出处应恢复');
assert((await page.locator('#ed-count').textContent()) === '27 字', '刷新后字数统计应正确');
// 改标题后立刻点完成（不等自动保存），验证标题不丢失
await page.fill('#ed-title', '练习·改');
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
assert((await page.locator('.reader-title').textContent()) === '练习·改', '立即点完成时标题仍应保存');
assert((await page.locator('.reader-source').textContent()).trim() === '— 万发', '出处应显示为「— 万发」');
assert((await page.locator('.reader-footer').textContent()).includes('诗 · 27 字'), '阅读页应显示分类与字数');
assert((await page.locator('.reader-paper').getAttribute('class')).includes('tpl-classic'), '默认版式应为素笺');
assert((await page.locator('.reader-paper').getAttribute('class')).includes('align-left'), '默认对齐应为左');
await shot(page, '05-reader-mobile.png');

step('手机端：完成后按返回应回到文稿库，而不是编辑页');
await page.goBack();
await page.waitForSelector('.piece-card');
assert(await page.evaluate(() => location.hash) === '#/', '返回后应回到文稿库');
assert(await page.locator('#ed-title').count() === 0, '返回后不应残留编辑页');
assert(await page.locator('.piece-card').count() === 6, '应有 6 篇');

step('手机端：编辑已有字句的标题（完成 → 回到阅读 → 再返回）');
await page.locator('.piece-card', { hasText: '练习·改' }).click();
await page.waitForSelector('.reader-title');
await page.locator('.topbar-right a[aria-label="编辑"]').click();
await page.waitForSelector('#ed-title');
assert((await page.inputValue('#ed-title')) === '练习·改', '编辑页应载入原标题');
await page.fill('#ed-title', '练习·再改');
await waitSaved(page);
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
assert((await page.locator('.reader-title').textContent()) === '练习·再改', '改过的标题应生效');
await page.goBack();
await page.waitForSelector('.piece-card');
assert(await page.locator('.piece-card').count() === 6, '返回后仍为 6 篇');

step('手机端：移动光标插入文字不会跑到末尾');
await page.locator('.piece-card', { hasText: '练习·再改' }).click();
await page.waitForSelector('.reader-title');
await page.locator('.topbar-right a[aria-label="编辑"]').click();
await page.waitForSelector('#ed-body');
await page.fill('#ed-body', '一二三四五六');
await page.locator('#ed-body').evaluate((el) => { el.focus(); el.setSelectionRange(2, 2); });
await page.keyboard.type('X');
let bodyState = await page.locator('#ed-body').evaluate((el) => ({ value: el.value, start: el.selectionStart, end: el.selectionEnd }));
assert(bodyState.value === '一二X三四五六' && bodyState.start === 3 && bodyState.end === 3, '正文应在光标处插入，实际 ' + JSON.stringify(bodyState));
await page.waitForTimeout(700);
bodyState = await page.locator('#ed-body').evaluate((el) => ({ value: el.value, start: el.selectionStart, end: el.selectionEnd }));
assert(bodyState.value === '一二X三四五六' && bodyState.start === 3, '自动保存后光标仍应停在原处');
// 原生粘贴 / 输入法粘贴交给 WebView 自己处理，应用不再拦截 paste 事件
const pasteIntercepted = await page.evaluate(() => {
  const el = document.getElementById('ed-body');
  el.focus();
  el.setSelectionRange(2, 2);
  const data = new DataTransfer();
  data.setData('text/plain', '粘贴');
  const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
  el.dispatchEvent(event);
  return event.defaultPrevented;
});
assert(pasteIntercepted === false, '应用不应拦截原生粘贴事件（输入法粘贴由 WebView 处理）');
await page.fill('#ed-title', '标题编辑');
await page.locator('#ed-title').evaluate((el) => { el.focus(); el.setSelectionRange(2, 2); });
await page.keyboard.type('改');
assert((await page.inputValue('#ed-title')) === '标题改编辑', '标题应在光标处插入');
await waitSaved(page);
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
assert((await page.locator('.reader-title').textContent()) === '标题改编辑', '标题修改应保存并显示');
await page.goBack();
await page.waitForSelector('.piece-card');

step('手机端：版式模板、纸色、字体、字号、对齐');
await page.locator('.piece-card', { hasText: '标题改编辑' }).click();
await page.waitForSelector('.reader-title');
await page.locator('.topbar-right a[aria-label="编辑"]').click();
await page.waitForSelector('#ed-title');
await page.click('[data-action="open-type-sheet"]');
await page.waitForSelector('.sheet--type');
assert(await page.locator('[data-set-template]').count() === 7, '应有 7 种版式模板');
for (const id of ['center', 'quote', 'letter', 'card', 'calendar', 'caption', 'classic']) {
  await page.locator(`[data-set-template="${id}"]`).click();
  await page.waitForFunction((tpl) => document.querySelector('#editor-paper').classList.contains('tpl-' + tpl), id);
}
await page.locator('[data-set-template="card"]').click();
await page.waitForFunction(() => document.querySelector('#editor-paper').classList.contains('tpl-card'));
await page.locator('[data-set-theme="ink"]').click();
await page.locator('[data-set-font="kai"]').click();
await page.locator('[data-set-size="lg"]').click();
await page.locator('[data-set-align="right"]').click();
await page.waitForTimeout(400);
const editorStyle = await page.locator('#editor-paper').evaluate((el) => ({
  bg: el.style.getPropertyValue('--p-bg'),
  font: el.style.getPropertyValue('--p-font'),
  size: el.style.getPropertyValue('--p-size'),
  cls: el.className
}));
assert(editorStyle.bg === '#15161a', '纸色应切换为墨夜');
assert(editorStyle.size === '21px', '字号应切换为大');
assert(editorStyle.font.includes('KaiTi'), '字体应切换为楷体');
assert(editorStyle.cls.includes('tpl-card') && editorStyle.cls.includes('align-right'), '版式与对齐类名应更新');
await shot(page, '03-type-sheet-mobile.png');
await page.click('.sheet--type .btn-block');
await page.waitForSelector('.sheet--type', { state: 'detached' });
await waitSaved(page);
await shot(page, '04-editor-mobile.png');
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
const readerCls = await page.locator('.reader-paper').getAttribute('class');
assert(readerCls.includes('tpl-card') && readerCls.includes('align-right'), '阅读页应保留版式与对齐');
const readerStyle = await page.locator('.reader-paper').evaluate((el) => ({
  bg: el.style.getPropertyValue('--p-bg'),
  size: el.style.getPropertyValue('--p-size')
}));
assert(readerStyle.bg === '#15161a' && readerStyle.size === '21px', '阅读页应保留排版设置');
await shot(page, '05-reader-mobile.png');
await page.goBack();
await page.waitForSelector('.piece-card');
assert((await page.locator('.piece-card').filter({ hasText: '标题改编辑' }).locator('.piece-card-paper').getAttribute('class')).includes('tpl-card'), '文稿卡片应体现版式');

step('手机端：自定义分类（新建 / 归类 / 筛选 / 重命名 / 删除）');
await page.locator('.cat-filter [data-action="add-category"]').click();
await page.waitForSelector('#modal-input');
await page.fill('#modal-input', '随想');
await page.click('[data-modal-confirm]');
await page.waitForSelector('#modal-input', { state: 'detached' });
await page.waitForFunction(() => [...document.querySelectorAll('[data-cat-filter]')].some((btn) => btn.textContent.trim() === '随想'));
await page.locator('.piece-card', { hasText: '标题改编辑' }).click();
await page.waitForSelector('.reader-title');
await page.locator('.topbar-right a[aria-label="编辑"]').click();
await page.waitForSelector('#ed-body');
await page.locator('#editor-paper .cat-chip', { hasText: '随想' }).click();
await waitSaved(page);
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
assert((await page.locator('.reader-footer').textContent()).includes('随想 ·'), '阅读页应显示自定义分类');
await page.goBack();
await page.waitForSelector('.piece-card');
await page.locator('[data-cat-filter]', { hasText: '随想' }).click();
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 1);
assert((await page.locator('.piece-card').textContent()).includes('标题改编辑'), '自定义分类筛选应命中该篇');
await page.locator('[data-cat-filter="all"]').click();
await page.waitForFunction(() => document.querySelectorAll('.piece-card').length === 6);
await page.locator('a[href="#/settings"]:visible').first().click();
await page.waitForSelector('.settings');
assert((await page.locator('.cat-manage-row').textContent()).includes('随想'), '设置页应列出自定义分类');
await page.locator('.cat-manage-row', { hasText: '随想' }).locator('[data-action="rename-category"]').click();
await page.waitForSelector('#modal-input');
await page.fill('#modal-input', '随想录');
await page.click('[data-modal-confirm]');
await page.waitForFunction(() => [...document.querySelectorAll('.cat-manage-row')].some((row) => row.textContent.includes('随想录')));
await page.locator('.cat-manage-row', { hasText: '随想录' }).locator('[data-action="delete-category"]').click();
await page.waitForSelector('.modal');
await page.click('[data-modal-confirm]');
await page.waitForFunction(() => ![...document.querySelectorAll('.cat-manage-row')].some((row) => row.textContent.includes('随想录')));
await page.locator('.brand').click();
await page.waitForSelector('.piece-card');
assert(await page.locator('[data-cat-filter]').count() === 6, '删除自定义分类后应只剩内置分类');
assert(!(await page.locator('[data-cat-filter]').allTextContents()).some((text) => text.includes('随想')), '自定义分类应已删除');

step('手机端：导出排版（实时预览、日期位置、显示项）');
await page.locator('.piece-card', { hasText: '傍晚' }).click();
await page.waitForSelector('.reader-title');
assert(await page.locator('.topbar-right a[aria-label="编辑"]').count() === 1, '阅读页顶栏应有编辑按钮');
assert(await page.locator('.topbar [data-action="export-image"]').count() === 1, '阅读页顶栏应有导出按钮');
assert(await page.locator('.topbar [data-action="delete-piece"]').count() === 1, '阅读页顶栏应有删除按钮');
assert(await page.locator('[data-action="reader-more"]').count() === 0, '不应再有三个点的更多菜单');
assert(!(await page.locator('body').textContent()).includes('导出文本'), '不应再出现导出文本功能');
await openExportSheetFromReader(page);
await page.waitForSelector('#export-preview canvas');
assert(await page.locator('#export-preview canvas').evaluate((c) => c.width === 1080), '预览画布宽应为 1080');
assert(await page.locator('[data-export-datepos="left"]').getAttribute('aria-pressed') === 'true', '默认日期在左下角');
await shot(page, '15-export-sheet-mobile.png');
const previewBefore = await page.locator('#export-preview').boundingBox();
await page.locator('.export-scroll').evaluate((el) => { el.scrollTop = el.scrollHeight; });
await page.waitForTimeout(80);
const previewAfter = await page.locator('#export-preview').boundingBox();
const exportScrolled = await page.locator('.export-scroll').evaluate((el) => el.scrollTop);
assert(previewBefore && previewAfter && Math.abs(previewBefore.y - previewAfter.y) < 1, '导出预览在滚动设置时应保持固定');
assert(exportScrolled > 0, '导出设置区应能滚动');
await page.locator('.export-scroll').evaluate((el) => { el.scrollTop = 0; });
await page.locator('[data-export-toggle="showBrand"]').click();
await page.locator('[data-export-datepos="right"]').click();
await page.locator('[data-set-template="center"]').click();
await page.waitForFunction(() => document.querySelector('#export-preview canvas') && document.querySelector('[data-export-datepos="right"]').getAttribute('aria-pressed') === 'true');
assert(await page.locator('[data-export-toggle="showBrand"]').getAttribute('aria-pressed') === 'false', '落款开关应关闭');
assert(await page.locator('[data-set-template="center"]').getAttribute('aria-pressed') === 'true', '导出模板应切换为居中');
const pngPath = await saveDownload(page, () => page.click('[data-action="do-export-image"]'), '傍晚.png');
await page.waitForSelector('.sheet--export', { state: 'detached' });
const png = fs.readFileSync(pngPath);
assert(png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), '导出的应是 PNG');
const pngW = png.readUInt32BE(16);
const pngH = png.readUInt32BE(20);
assert(pngW === 1080 && pngH > 400, `长图尺寸应合理，实际 ${pngW}x${pngH}`);
fs.copyFileSync(pngPath, path.join(SHOTS, '07-card-image.png'));
await page.waitForSelector('.reader-title');
assert((await page.locator('.reader-paper').getAttribute('class')).includes('tpl-center'), '导出改版式后阅读页也应更新');
await openExportSheetFromReader(page);
assert(await page.locator('[data-export-datepos="right"]').getAttribute('aria-pressed') === 'true', '日期位置设置应被记住');
assert(await page.locator('[data-export-toggle="showBrand"]').getAttribute('aria-pressed') === 'false', '落款开关应被记住');
assert(await page.locator('[data-set-template="center"]').getAttribute('aria-pressed') === 'true', '导出模板设置应被记住');
await page.locator('.sheet--export [data-sheet-close]').first().click();
await page.waitForSelector('.sheet--export', { state: 'detached' });
await page.goBack();
await page.waitForSelector('.piece-card');

step('手机端：修改新篇默认排版并验证套用');
await page.locator('a[href="#/settings"]:visible').first().click();
await page.waitForSelector('.settings');
await page.click('.setting-row');
await page.waitForSelector('.sheet--type');
await page.locator('[data-set-template="letter"]').click();
await page.locator('[data-set-theme="celadon"]').click();
await page.locator('[data-set-font="sans"]').click();
await page.locator('[data-set-size="sm"]').click();
await page.locator('[data-set-align="center"]').click();
await page.waitForTimeout(300);
await page.click('.sheet--type .btn-block');
await page.waitForSelector('.sheet--type', { state: 'detached' });
assert((await page.locator('.setting-row .setting-value').textContent()) === '信笺 · 青笺 · 黑体 · 小 · 中对齐', '默认排版摘要应更新');
await shot(page, '08-settings-mobile.png');
await page.locator('.brand').click();
await page.waitForSelector('.piece-card');
await page.locator('.tab-write').click();
await page.waitForSelector('#ed-title');
const defaultStyle = await page.locator('#editor-paper').evaluate((el) => ({
  bg: el.style.getPropertyValue('--p-bg'),
  font: el.style.getPropertyValue('--p-font'),
  size: el.style.getPropertyValue('--p-size'),
  cls: el.className
}));
assert(defaultStyle.bg === '#e9f0e8', '新篇纸色应为青笺');
assert(defaultStyle.size === '16px', '新篇字号应为小');
assert(defaultStyle.font.includes('PingFang SC') || defaultStyle.font.includes('Microsoft YaHei'), '新篇字体应为黑体');
assert(defaultStyle.cls.includes('tpl-letter') && defaultStyle.cls.includes('align-center'), '新篇应套用版式与对齐');
await page.fill('#ed-title', '默认排版');
await page.fill('#ed-body', '用新的默认排版写一句。');
await waitSaved(page);
await page.click('[data-action="editor-done"]');
await page.waitForSelector('.reader-title');
assert((await page.locator('.reader-title').textContent()) === '默认排版', '新篇应正常保存');
assert((await page.locator('.reader-paper').getAttribute('class')).includes('align-center'), '阅读页应使用默认对齐');
await page.goBack();
await page.waitForSelector('.piece-card');
assert(await page.locator('.piece-card').count() === 7, '此时应有 7 篇');

step('手机端：删除（先取消，再确认）');
await page.locator('.piece-card', { hasText: '默认排版' }).click();
await page.waitForSelector('.reader-title');
await page.click('[data-action="delete-piece"]');
await page.waitForSelector('.modal');
await shot(page, '09-delete-confirm-mobile.png');
await page.click('[data-modal-cancel]');
await page.waitForSelector('.modal', { state: 'detached' });
assert((await page.locator('.reader-title').textContent()) === '默认排版', '取消后不应删除');
await page.click('[data-action="delete-piece"]');
await page.waitForSelector('.modal');
await page.click('[data-modal-confirm]');
await page.waitForFunction(() => location.hash === '#/');
await page.waitForSelector('.piece-card');
assert(await page.locator('.piece-card').count() === 6, '删除后应剩 6 篇');
assert(!(await page.locator('.piece-card').allTextContents()).some((text) => text.includes('默认排版')), '被删的字句不应出现');

step('导出引擎：日期在底部左下角 / 右下角');
const datePositions = await page.evaluate(() => {
  function probe(datePos) {
    const piece = {
      title: '', body: '', source: '',
      createdAt: Date.UTC(2026, 11, 19, 4, 0, 0),
      template: 'classic', theme: 'paper', font: 'serif', size: 'md', align: 'auto',
      export: { datePos, showTitle: true, showSource: false, showDate: true, showCount: false, showBrand: false }
    };
    const canvas = window.ZijuExporter.renderPages(piece, { limit: 1 })[0];
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const bg = [251, 248, 241];
    function ink(x0, y0, x1, y1) {
      let n = 0;
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const i = (y * canvas.width + x) * 4;
          if (Math.abs(img[i] - bg[0]) > 12 || Math.abs(img[i + 1] - bg[1]) > 12 || Math.abs(img[i + 2] - bg[2]) > 12) n++;
        }
      }
      return n;
    }
    const textTop = canvas.height - 114;
    return {
      top: ink(0, 0, 540, 100),
      left: ink(0, textTop, 540, textTop + 36),
      right: ink(540, textTop, 1080, textTop + 36)
    };
  }
  return { left: probe('left'), right: probe('right') };
});
assert(datePositions.left.top === 0, '日期不应出现在顶部');
assert(datePositions.left.left > 10 && datePositions.left.right === 0, '日期选择左下角时应只在左侧');
assert(datePositions.right.right > 10 && datePositions.right.left === 0, '日期选择右下角时应只在右侧');

step('导出引擎：所有版式与超长分页');
const engineInfo = await page.evaluate(() => {
  const result = { templates: {}, long: [] };
  for (const tpl of Object.keys(window.ZijuType.TEMPLATES)) {
    const piece = {
      title: '结束', body: '错误的开始，就让它正确的结束。', source: '万发',
      createdAt: Date.now(), template: tpl, theme: 'paper', font: 'serif', size: 'md', align: 'auto', export: {}
    };
    const pages = window.ZijuExporter.renderPages(piece);
    result.templates[tpl] = { count: pages.length, w: pages[0].width, h: pages[0].height };
  }
  for (const tpl of Object.keys(window.ZijuType.TEMPLATES)) {
    const piece = {
      title: '长文', body: '字'.repeat(9000), source: '作者', createdAt: Date.now(),
      template: tpl, theme: 'paper', font: 'serif', size: 'md', align: 'auto', export: {}
    };
    const pages = window.ZijuExporter.renderPages(piece);
    result.long.push({ tpl, count: pages.length, maxH: Math.max(...pages.map((p) => p.height)), w: pages[0].width, pages: pages[0].dataset.pages });
  }
  return result;
});
for (const [tpl, info] of Object.entries(engineInfo.templates)) {
  assert(info.w === 1080 && info.h > 300 && info.count === 1, `版式 ${tpl} 应正常输出`);
}
for (const info of engineInfo.long) {
  assert(info.count >= 2, `版式 ${info.tpl} 的超长文应分页`);
  assert(info.maxH <= 12000 && info.w === 1080, `版式 ${info.tpl} 每页尺寸应合法`);
  assert(info.pages === String(info.count), `版式 ${info.tpl} 的页码信息应一致`);
}

step('手机端：离线可用（Service Worker）');
await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  if (!reg.active) throw new Error('service worker 未激活');
});
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
await mobile.setOffline(true);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.piece-card', { timeout: 15000 });
assert(await page.locator('.piece-card').count() === 6, '离线刷新后文稿应仍可读取');
await mobile.setOffline(false);

step('手机端：清空全部（确认后）');
await page.locator('a[href="#/settings"]:visible').first().click();
await page.waitForSelector('.settings');
await page.click('[data-action="clear-all"]');
await page.waitForSelector('.modal');
await page.click('[data-modal-confirm]');
await page.waitForTimeout(400);
await page.locator('.brand').click();
await page.waitForSelector('.empty h2');
assert((await page.locator('.empty h2').textContent()) === '还没有字句', '清空后应回到空状态');
await shot(page, '10-cleared-mobile.png');

await mobile.close();

/* ================= 桌面端 ================= */
step('桌面端：布局、编辑往返与截图');
const desktop = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  locale: 'zh-CN',
  acceptDownloads: true
});
const dpage = await desktop.newPage();
watch(dpage, 'desktop');
await dpage.goto(BASE, { waitUntil: 'networkidle' });
await dpage.waitForSelector('.empty h2');
await importFixture(dpage);
assert(await dpage.locator('.piece-card').count() === 5, '桌面端导入后应有 5 篇');
assert(await dpage.locator('.tabbar').isHidden(), '桌面端应隐藏底部导航');
assert(await dpage.locator('.topnav').isVisible(), '桌面端应显示顶部导航');
await shot(dpage, '11-library-desktop.png');
await dpage.locator('.piece-card', { hasText: '傍晚' }).click();
await dpage.waitForSelector('.reader-title');
await shot(dpage, '12-reader-desktop.png');
await dpage.locator('.topbar-right a[aria-label="编辑"]').click();
await dpage.waitForSelector('#ed-title');
assert((await dpage.inputValue('#ed-title')) === '傍晚', '编辑页应载入原标题');
await shot(dpage, '13-editor-desktop.png');
await dpage.click('.topbar [data-action="back"]');
await dpage.waitForSelector('.reader-title');
await dpage.click('.topbar [data-action="back"]');
await dpage.waitForSelector('.piece-card');
await dpage.locator('.topnav a[href="#/settings"]').click();
await dpage.waitForSelector('.settings');
await shot(dpage, '14-settings-desktop.png');
await desktop.close();

/* ================= 原生桥（模拟 Capacitor 环境） ================= */
step('原生环境：返回键、关闭弹层、退出应用与文件导出桥');
const nativeCtx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  acceptDownloads: true
});
await nativeCtx.addInitScript(() => {
  window.__capLog = [];
  window.__backListeners = [];
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    nativePromise: async (plugin, method, options) => {
      const copy = options ? { ...options } : {};
      if (typeof copy.data === 'string') copy.dataLength = copy.data.length;
      delete copy.data;
      window.__capLog.push({ plugin, method, options: copy });
      if (plugin === 'Clipboard' && method === 'read') return { value: '来自剪贴板', type: 'text' };
      return {};
    },
    nativeCallback: (plugin, method, options, callback) => {
      window.__backListeners.push({ plugin, method, options, callback });
      return 'cb-1';
    }
  };
});
const npage = await nativeCtx.newPage();
watch(npage, 'native');
await npage.goto(BASE, { waitUntil: 'networkidle' });
await npage.waitForSelector('.empty h2');
await npage.waitForFunction(() => window.__backListeners.length >= 1);
await importFixture(npage);
assert(await npage.locator('.piece-card').count() === 5, '原生环境应导入 5 篇');
const nativeBack = async () => {
  await npage.evaluate(() => {
    const entry = window.__backListeners.find((item) => item.plugin === 'App' && item.method === 'addListener');
    entry.callback({ canGoBack: true });
  });
};
await npage.locator('.piece-card', { hasText: '傍晚' }).click();
await npage.waitForSelector('.reader-title');
await nativeBack();
await npage.waitForSelector('.piece-card');
assert(await npage.locator('.piece-card').count() === 5, '原生返回键应从阅读页回到文稿库');
assert(!(await npage.evaluate(() => window.__capLog.some((c) => c.plugin === 'App' && c.method === 'exitApp'))), '阅读页返回不应退出应用');
await npage.locator('.piece-card', { hasText: '傍晚' }).click();
await npage.waitForSelector('.reader-title');
await openExportSheetFromReader(npage);
await nativeBack();
await npage.waitForSelector('.sheet--export', { state: 'detached' });
assert(await npage.locator('.reader-title').count() === 1, '返回键应先关闭弹层');
await nativeBack();
await npage.waitForSelector('.piece-card');
await nativeBack();
await npage.waitForFunction(() => window.__capLog.some((c) => c.plugin === 'App' && c.method === 'exitApp'));
assert(true, '文稿库根页面按返回键应退出应用');
await npage.locator('.tab-write:visible, .topbar-write:visible').first().click();
await npage.waitForSelector('#ed-title');
await nativeBack();
await npage.waitForSelector('.piece-card');
assert(await npage.locator('#ed-title').count() === 0, '原生返回键应从编辑页回到文稿库');
await npage.locator('.piece-card', { hasText: '傍晚' }).click();
await npage.waitForSelector('.reader-title');
await npage.locator('.topbar-right a[aria-label="编辑"]').click();
await npage.waitForSelector('#ed-body');
await npage.locator('#ed-body').evaluate((el) => { el.focus(); el.setSelectionRange(0, 0); });
await npage.click('[data-action="paste-text"]');
await npage.waitForFunction(() => (document.getElementById('ed-body')?.value || '').startsWith('来自剪贴板'));
const pasteCaret = await npage.locator('#ed-body').evaluate((el) => el.selectionStart);
assert(pasteCaret === '来自剪贴板'.length, '原生粘贴后光标应在插入文字之后');
await npage.click('.topbar [data-action="back"]');
await npage.waitForSelector('.reader-title');
await openExportSheetFromReader(npage);
await npage.click('[data-action="do-export-image"]');
await npage.waitForFunction(() => window.__capLog.some((c) => c.plugin === 'Filesystem' && c.method === 'writeFile'));
const fsCall = await npage.evaluate(() => window.__capLog.find((c) => c.plugin === 'Filesystem' && c.method === 'writeFile'));
assert(fsCall.options.path === '字句/傍晚.png', '原生保存路径应为 字句/傍晚.png，实际 ' + fsCall.options.path);
assert(fsCall.options.directory === 'DOCUMENTS' && fsCall.options.recursive === true, '应保存到系统文档目录并自动建文件夹');
assert(fsCall.options.dataLength > 0, '应传入 base64 数据');
await nativeCtx.close();

/* ================= 导出预览独立滚动 ================= */
step('导出预览：长图可以独立上下滑动查看上下文');
const previewCtx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  hasTouch: true,
  acceptDownloads: true
});
const ppage = await previewCtx.newPage();
watch(ppage, 'preview');
await ppage.goto(BASE, { waitUntil: 'networkidle' });
await ppage.waitForSelector('.empty h2');
await ppage.locator('.tab-write').click();
await ppage.waitForSelector('#ed-title');
await ppage.fill('#ed-title', '长预览');
await ppage.fill('#ed-body', '这是用来测试导出预览上下滑动的一段文字。\n\n'.repeat(40));
await waitSaved(ppage);
await ppage.click('[data-action="editor-done"]');
await ppage.waitForSelector('.reader-title');
await openExportSheetFromReader(ppage);
await ppage.waitForSelector('#export-preview canvas');
await ppage.waitForTimeout(450);
const previewMetrics = await ppage.locator('#export-preview').evaluate((el) => ({
  scrollHeight: el.scrollHeight,
  clientHeight: el.clientHeight
}));
assert(previewMetrics.scrollHeight > previewMetrics.clientHeight + 20, '长图预览应能上下滚动');
const boxBefore = await ppage.locator('#export-preview').boundingBox();
await ppage.locator('#export-preview').evaluate((el) => { el.scrollTop = Math.min(260, el.scrollHeight - el.clientHeight); });
await ppage.waitForTimeout(100);
const afterPreviewScroll = await ppage.evaluate(() => ({
  preview: document.getElementById('export-preview').scrollTop,
  settings: document.querySelector('.export-scroll').scrollTop
}));
assert(afterPreviewScroll.preview > 0, '预览应能独立上下滚动');
assert(afterPreviewScroll.settings === 0, '滚动预览不应带动下方设置区');
const boxAfter = await ppage.locator('#export-preview').boundingBox();
assert(boxBefore && boxAfter && Math.abs(boxBefore.y - boxAfter.y) < 1, '预览容器位置应保持固定');
await ppage.waitForTimeout(300);
await ppage.screenshot({ path: path.join(SHOTS, '17-export-preview-scroll-mobile.png') });
await previewCtx.close();

/* ================= 汇总 ================= */
console.log('\n──────── 测试结果 ────────');
console.log('外部网络请求：', externalRequests.length ? externalRequests : '无');
console.log('页面错误：', errors.length ? errors : '无');
if (externalRequests.length) throw new Error('不应发起任何外部网络请求');
if (errors.length) throw new Error('页面出现错误：\n' + errors.join('\n'));

await browser.close();
console.log('✅ 全部通过');
