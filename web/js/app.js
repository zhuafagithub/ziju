/* 字句 · 界面与交互（只保留写作：文稿、编辑、排版、阅读、分类、本地备份） */
(function () {
  'use strict';

  const T = window.ZijuType;
  const Store = window.ZijuStore;
  const Exporter = window.ZijuExporter;

  const SETTINGS_KEY = 'ziju:settings';
  const SORT_KEY = 'ziju:sort';
  const CATEGORIES_KEY = 'ziju:categories';
  const EDITING_KEY = 'ziju:editing';
  const DEFAULT_SETTINGS = { template: 'classic', theme: 'paper', font: 'serif', size: 'md', align: 'auto' };
  const MAX_BACKUP_BYTES = 30 * 1024 * 1024;
  const SORT_OPTIONS = [
    { id: 'updated_desc', name: '最近编辑' },
    { id: 'updated_asc', name: '最早编辑' },
    { id: 'created_desc', name: '最近创建' },
    { id: 'created_asc', name: '最早创建' }
  ];

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

  const ICONS = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    install: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10.5 18h3"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>'
  };

  function icon(name, size = 20) {
    return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  const state = {
    view: 'library',
    route: '#/',
    historyDepth: 0,
    pieces: [],
    settings: { ...DEFAULT_SETTINGS },
    storageMode: 'idb',
    search: '',
    categoryFilter: 'all',
    sort: 'updated_desc',
    lastFieldId: 'ed-body',
    lastSelection: null,
    current: null,
    currentIsNew: false,
    currentDirty: false,
    composing: false,
    editRev: 0,
    saveTimer: null,
    saveState: 'idle',
    lastSavedAt: 0,
    readerId: null,
    sheetMode: null,
    exportPieceId: null,
    modalResolve: null,
    modalKind: null,
    installPrompt: null,
    overlayOpen: false,
    overlayOnClose: null,
    navToken: 0,
    onCompositionEnd: null
  };

  /* ---------- 小工具 ---------- */

  function pad2(n) { return String(n).padStart(2, '0'); }
  function countChars(text) { return String(text == null ? '' : text).replace(/\s/g, '').length; }
  function firstLine(text) {
    return String(text || '').split('\n').map((line) => line.trim()).find(Boolean) || '';
  }
  function newId() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function byUpdatedDesc(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }

  function loadSort() {
    try {
      const value = localStorage.getItem(SORT_KEY);
      return SORT_OPTIONS.some((item) => item.id === value) ? value : 'updated_desc';
    } catch (err) {
      return 'updated_desc';
    }
  }
  function saveSort() {
    try { localStorage.setItem(SORT_KEY, state.sort); } catch (err) { /* 忽略 */ }
  }
  function loadCustomCategories() {
    try {
      const raw = localStorage.getItem(CATEGORIES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }
  function saveCustomCategories() {
    try { localStorage.setItem(CATEGORIES_KEY, JSON.stringify(T.customCategories())); } catch (err) { /* 忽略 */ }
  }
  function sortPieces(list) {
    const mode = state.sort;
    const sorted = list.slice();
    if (mode === 'created_desc') sorted.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    else if (mode === 'created_asc') sorted.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    else if (mode === 'updated_asc') sorted.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    else sorted.sort(byUpdatedDesc);
    return sorted;
  }
  function sortName(id) {
    const found = SORT_OPTIONS.find((item) => item.id === id);
    return found ? found.name : SORT_OPTIONS[0].name;
  }

  function categoryChipsHTML(activeId) {
    const active = T.normCategory(activeId);
    return T.allCategories().map((cat) => `<button type="button" class="cat-chip${active === cat.id ? ' active' : ''}" data-cat="${esc(cat.id)}" aria-pressed="${active === cat.id}">${esc(cat.name)}</button>`).join('')
      + `<button type="button" class="cat-chip cat-chip--add" data-action="add-category">＋ 自定义</button>`;
  }

  function refreshEditorCategoryChips() {
    const box = document.querySelector('.ed-cats');
    const cur = state.current;
    if (!box || !cur) return;
    box.innerHTML = `<span class="ed-cats-label">分类</span>${categoryChipsHTML(cur.category)}`;
  }

  function createCustomCategory(name) {
    const trimmed = String(name || '').trim().slice(0, 16);
    if (!trimmed) return { ok: false, message: '请输入分类名' };
    if (T.allCategories().some((cat) => cat.name === trimmed)) {
      return { ok: false, message: '已有同名分类' };
    }
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    T.setCustomCategories(T.customCategories().concat({ id, name: trimmed }));
    saveCustomCategories();
    return { ok: true, category: { id, name: trimmed } };
  }

  function mergeCustomCategories(list) {
    if (!Array.isArray(list)) return;
    let merged = T.customCategories();
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' ? item.id.trim() : '';
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 16) : '';
      if (!id || !name) continue;
      if (T.allCategories().some((cat) => cat.id === id || cat.name === name)) continue;
      merged = merged.concat({ id, name });
    }
    T.setCustomCategories(merged);
    saveCustomCategories();
  }

  async function addCategoryFlow() {
    const name = await openPrompt({
      title: '新建分类',
      message: '输入分类名，最多 16 个字。它会出现在文稿库筛选和写作页里。',
      placeholder: '例如：随想',
      confirmText: '创建'
    });
    if (name == null) return;
    const result = createCustomCategory(name);
    if (!result.ok) { toast(result.message); return; }
    if (state.view === 'editor' && state.current) {
      state.current.category = result.category.id;
      refreshEditorCategoryChips();
      markDirty();
      scheduleEditorSave();
    } else if (state.view === 'library') {
      renderLibrary();
    } else if (state.view === 'settings') {
      await renderRoute();
    }
  }

  async function renameCategoryFlow(id) {
    const current = T.customCategories().find((cat) => cat.id === id);
    if (!current) return;
    const name = await openPrompt({
      title: '重命名分类',
      value: current.name,
      confirmText: '保存'
    });
    if (name == null) return;
    const trimmed = String(name).trim().slice(0, 16);
    if (!trimmed) return;
    if (T.allCategories().some((cat) => cat.id !== id && cat.name === trimmed)) {
      toast('已有同名分类');
      return;
    }
    T.setCustomCategories(T.customCategories().map((cat) => (cat.id === id ? { ...cat, name: trimmed } : cat)));
    saveCustomCategories();
    if (state.view === 'settings') await renderRoute();
    else if (state.view === 'library') renderLibrary();
  }

  async function deleteCategoryFlow(id) {
    if (T.CATEGORIES.some((cat) => cat.id === id)) return;
    const cat = T.category(id);
    if (!cat) return;
    const ok = await openModal({
      title: `删除分类「${cat.name}」？`,
      message: '这个分类下的字句会回到「文字」，字句本身不会被删除。',
      confirmText: '删除',
      danger: true
    });
    if (!ok) return;
    T.setCustomCategories(T.customCategories().filter((item) => item.id !== id));
    saveCustomCategories();
    if (state.categoryFilter === id) state.categoryFilter = 'all';
    for (const piece of state.pieces.filter((item) => item.category === id)) {
      piece.category = 'prose';
      try { await Store.put({ ...piece }); } catch (err) { console.error(err); }
    }
    if (state.current && state.current.category === id) state.current.category = 'prose';
    toast('分类已删除');
    if (state.view === 'settings' || state.view === 'library') await renderRoute();
  }

  function fmtCardDate(ts) {
    const d = new Date(ts || Date.now());
    const now = new Date();
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function fmtTime(ts) {
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function fmtFileStamp(d = new Date()) {
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
  }
  function safeFileName(name) {
    const cleaned = String(name || '无题')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    return cleaned || '无题';
  }

  function isNativeApp() {
    const cap = window.Capacitor;
    if (!cap) return false;
    try {
      if (typeof cap.isNativePlatform === 'function') return !!cap.isNativePlatform();
      if (typeof cap.getPlatform === 'function') return cap.getPlatform() !== 'web';
    } catch (err) { /* 忽略 */ }
    return false;
  }

  function normalizeSettings(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      template: T.normTemplate(s.template),
      theme: T.normTheme(s.theme),
      font: T.normFont(s.font),
      size: T.normSize(s.size),
      align: T.normAlign(s.align)
    };
  }

  function settingsTypeSummary() {
    const template = T.template(state.settings.template);
    const align = T.normAlign(state.settings.align);
    let text = `${template.name} · ${T.theme(state.settings.theme).name} · ${T.font(state.settings.font).name} · ${T.size(state.settings.size).name}`;
    if (align !== 'auto') text += ` · ${T.align(align).name}对齐`;
    return text;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return normalizeSettings(JSON.parse(raw));
    } catch (err) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (err) { /* 忽略 */ }
  }

  function normalizePiece(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = typeof raw.title === 'string' ? raw.title : '';
    const body = typeof raw.body === 'string' ? raw.body : '';
    if (!title.trim() && !body.trim()) return null;
    const now = Date.now();
    const created = Number.isFinite(raw.createdAt) ? raw.createdAt : now;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
      title,
      body,
      source: typeof raw.source === 'string' ? raw.source : '',
      category: T.normCategory(raw.category),
      createdAt: created,
      updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : created,
      template: T.normTemplate(raw.template),
      theme: T.normTheme(raw.theme),
      font: T.normFont(raw.font),
      size: T.normSize(raw.size),
      align: T.normAlign(raw.align),
      export: T.normExport(raw.export)
    };
  }

  function newPiece() {
    const now = Date.now();
    return {
      id: newId(),
      title: '',
      body: '',
      source: '',
      category: 'prose',
      createdAt: now,
      updatedAt: now,
      template: T.normTemplate(state.settings.template),
      theme: T.normTheme(state.settings.theme),
      font: T.normFont(state.settings.font),
      size: T.normSize(state.settings.size),
      align: T.normAlign(state.settings.align),
      export: { ...T.EXPORT_DEFAULTS }
    };
  }

  function upsertPiece(piece) {
    const index = state.pieces.findIndex((item) => item.id === piece.id);
    if (index >= 0) state.pieces[index] = piece;
    else state.pieces.push(piece);
    state.pieces.sort(byUpdatedDesc);
  }

  /* ---------- 提示、弹层 ---------- */

  function toast(message, duration = 2400) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    while (root.children.length >= 3) root.removeChild(root.firstElementChild);
    const item = document.createElement('div');
    item.className = 'toast';
    item.textContent = message;
    root.appendChild(item);
    window.setTimeout(() => {
      item.classList.add('toast--out');
      window.setTimeout(() => item.remove(), 260);
    }, duration);
  }

  function openOverlay(html, options) {
    const opts = options || {};
    const root = document.getElementById('overlay-root');
    root.innerHTML = `<div class="backdrop">${html}</div>`;
    state.overlayOpen = true;
    state.overlayOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    document.body.classList.add('no-scroll');
    const first = root.querySelector('button, a, input, textarea');
    if (first) {
      window.setTimeout(() => {
        try { first.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
      }, 40);
    }
  }

  function closeOverlay(result) {
    if (!state.overlayOpen) return;
    state.overlayOpen = false;
    const root = document.getElementById('overlay-root');
    if (root) root.innerHTML = '';
    document.body.classList.remove('no-scroll');
    state.sheetMode = null;
    state.exportPieceId = null;
    const resolve = state.modalResolve;
    const kind = state.modalKind;
    state.modalResolve = null;
    state.modalKind = null;
    const onClose = state.overlayOnClose;
    state.overlayOnClose = null;
    if (resolve) {
      if (kind === 'prompt') resolve(typeof result === 'string' ? result : null);
      else resolve(result === true);
    }
    if (onClose) {
      try { onClose(); } catch (err) { console.error(err); }
    }
  }

  function openModal(opts) {
    return new Promise((resolve) => {
      if (state.overlayOpen) closeOverlay(false);
      state.modalResolve = resolve;
      state.modalKind = 'confirm';
      openOverlay(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">${esc(opts.title)}</h2>
        <p class="modal-text">${esc(opts.message || '')}</p>
        <div class="modal-actions">
          <button type="button" class="btn" data-modal-cancel>${esc(opts.cancelText || '取消')}</button>
          <button type="button" class="btn ${opts.danger ? 'btn-danger-solid' : 'btn-primary'}" data-modal-confirm>${esc(opts.confirmText || '确定')}</button>
        </div>
      </div>`);
    });
  }

  function openPrompt(opts) {
    return new Promise((resolve) => {
      if (state.overlayOpen) closeOverlay(false);
      state.modalResolve = resolve;
      state.modalKind = 'prompt';
      openOverlay(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">${esc(opts.title)}</h2>
        ${opts.message ? `<p class="modal-text">${esc(opts.message)}</p>` : ''}
        <input id="modal-input" class="modal-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="${esc(opts.placeholder || '')}" value="${esc(opts.value || '')}" aria-label="${esc(opts.title)}">
        <div class="modal-actions">
          <button type="button" class="btn" data-modal-cancel>${esc(opts.cancelText || '取消')}</button>
          <button type="button" class="btn btn-primary" data-modal-confirm>${esc(opts.confirmText || '确定')}</button>
        </div>
      </div>`);
      window.setTimeout(() => {
        const input = document.getElementById('modal-input');
        if (!input) return;
        input.focus({ preventScroll: true });
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            const value = input.value.trim();
            if (value) closeOverlay(value);
          }
        });
      }, 30);
    });
  }

  /* ---------- 排版面板 ---------- */

  function templateThumbHTML(template) {
    return `<span class="tpl-thumb tpl-thumb--${template.id}" aria-hidden="true">
      <span class="tt-title"></span>
      <span class="tt-line tt-l1"></span>
      <span class="tt-line tt-l2"></span>
      <span class="tt-line tt-l3"></span>
      <span class="tt-foot"></span>
    </span>`;
  }

  function typeControlsHTML(cfg) {
    const templates = Object.values(T.TEMPLATES).map((template) => {
      const active = T.normTemplate(cfg.template) === template.id;
      return `<button type="button" class="tpl-opt${active ? ' active' : ''}" data-set-template="${template.id}" aria-pressed="${active}" title="${esc(template.hint || template.name)}">
        ${templateThumbHTML(template)}
        <span class="tpl-name">${esc(template.name)}</span>
      </button>`;
    }).join('');
    const themes = Object.values(T.THEMES).map((theme) => {
      const active = T.normTheme(cfg.theme) === theme.id;
      const bg = theme.bg2 ? `linear-gradient(160deg, ${theme.bg}, ${theme.bg2})` : theme.bg;
      return `<button type="button" class="theme-opt${active ? ' active' : ''}" data-set-theme="${theme.id}" aria-pressed="${active}">
        <span class="theme-swatch" style="background:${bg};color:${theme.text};border-color:${theme.line}">字</span>
        <span class="theme-name">${esc(theme.name)}</span>
      </button>`;
    }).join('');
    const fonts = Object.values(T.FONTS).map((font) => {
      const active = T.normFont(cfg.font) === font.id;
      return `<button type="button" class="font-opt${active ? ' active' : ''}" data-set-font="${font.id}" aria-pressed="${active}">
        <span class="font-glyph" style="font-family:${font.stack}">${esc(font.sample || '字')}</span>
        <span class="font-name">${esc(font.name)}</span>
      </button>`;
    }).join('');
    const sizes = Object.values(T.SIZES).map((size) => {
      const active = T.normSize(cfg.size) === size.id;
      return `<button type="button" class="seg-opt${active ? ' active' : ''}" data-set-size="${size.id}" aria-pressed="${active}">${esc(size.name)}</button>`;
    }).join('');
    const aligns = Object.values(T.ALIGNS).map((align) => {
      const active = T.normAlign(cfg.align) === align.id;
      return `<button type="button" class="seg-opt${active ? ' active' : ''}" data-set-align="${align.id}" aria-pressed="${active}">${esc(align.name)}</button>`;
    }).join('');
    return `
      <section class="sheet-section">
        <h3>版式</h3>
        <div class="tpl-grid">${templates}</div>
      </section>
      <section class="sheet-section">
        <h3>纸色</h3>
        <div class="theme-grid">${themes}</div>
      </section>
      <section class="sheet-section">
        <h3>字体</h3>
        <div class="font-row">${fonts}</div>
      </section>
      <section class="sheet-section">
        <h3>字号</h3>
        <div class="segmented">${sizes}</div>
      </section>
      <section class="sheet-section">
        <h3>对齐</h3>
        <div class="segmented segmented--4">${aligns}</div>
      </section>`;
  }

  function typeSheetInner(cfg) {
    return `
      <div class="sheet-head">
        <h2>排版</h2>
        <button type="button" class="icon-btn" data-sheet-close aria-label="关闭">${icon('x')}</button>
      </div>
      ${typeControlsHTML(cfg)}
      <button type="button" class="btn btn-primary btn-block" data-sheet-close>完成</button>`;
  }

  function exportToggleHTML(key, label, on) {
    return `<button type="button" class="chip-btn" data-export-toggle="${key}" aria-pressed="${on}">${esc(label)}</button>`;
  }

  function exportSheetInner(piece) {
    const exp = T.normExport(piece.export);
    return `
      <div class="sheet-head">
        <h2>导出排版</h2>
        <button type="button" class="icon-btn" data-sheet-close aria-label="关闭">${icon('x')}</button>
      </div>
      <div class="export-preview" id="export-preview"></div>
      <div class="export-meta" id="export-meta">预览</div>
      <div class="export-scroll">
        ${typeControlsHTML(piece)}
        <section class="sheet-section">
          <h3>细节</h3>
          <div class="chip-row">
            ${exportToggleHTML('showTitle', '标题', exp.showTitle)}
            ${exportToggleHTML('showSource', '出处', exp.showSource)}
            ${exportToggleHTML('showDate', '日期', exp.showDate)}
            ${exportToggleHTML('showCount', '字数', exp.showCount)}
            ${exportToggleHTML('showBrand', '落款', exp.showBrand)}
          </div>
          <div class="export-detail-row">
            <span>日期位置</span>
            <div class="segmented segmented--2">
              <button type="button" class="seg-opt${exp.datePos === 'left' ? ' active' : ''}" data-export-datepos="left" aria-pressed="${exp.datePos === 'left'}">左下角</button>
              <button type="button" class="seg-opt${exp.datePos === 'right' ? ' active' : ''}" data-export-datepos="right" aria-pressed="${exp.datePos === 'right'}">右下角</button>
            </div>
          </div>
          <p class="hint">日期只会出现在图片底部。</p>
        </section>
        <button type="button" class="btn btn-primary btn-block" data-action="do-export-image">生成图片</button>
      </div>`;
  }

  function currentExportPiece() {
    return state.pieces.find((piece) => piece.id === state.exportPieceId) || null;
  }

  function renderExportPreview() {
    const box = document.getElementById('export-preview');
    if (!box) return;
    const piece = currentExportPiece();
    if (!piece) return;
    const meta = document.getElementById('export-meta');
    try {
      const pages = Exporter.renderPages(piece, { limit: 1 });
      box.innerHTML = '';
      if (pages[0]) box.appendChild(pages[0]);
      if (meta) {
        const total = pages[0] ? Number(pages[0].dataset.pages || 1) : 1;
        meta.textContent = total > 1 ? `预览 · 第 1 页 / 共 ${total} 页 · 可上下滑动` : '预览 · 可上下滑动';
      }
    } catch (err) {
      console.error(err);
      box.innerHTML = '<p class="hint" style="padding:16px">预览失败，仍可尝试生成图片</p>';
    }
  }

  function refreshSheet() {
    const sheet = document.querySelector('#overlay-root .sheet');
    if (!sheet) return;
    if (state.sheetMode === 'export') {
      const piece = currentExportPiece();
      if (!piece) return;
      const scroller = sheet.querySelector('.export-scroll');
      const scrollTop = scroller ? scroller.scrollTop : 0;
      sheet.className = 'sheet sheet--export';
      sheet.innerHTML = exportSheetInner(piece);
      renderExportPreview();
      const nextScroller = sheet.querySelector('.export-scroll');
      if (nextScroller) nextScroller.scrollTop = scrollTop;
    } else {
      const cfg = state.sheetMode === 'defaults' ? state.settings : state.current;
      if (!cfg) return;
      const scrollTop = sheet.scrollTop;
      sheet.className = 'sheet sheet--type';
      sheet.innerHTML = typeSheetInner(cfg);
      sheet.scrollTop = scrollTop;
    }
  }

  function openTypeSheet(mode) {
    const cfg = mode === 'defaults' ? state.settings : state.current;
    if (!cfg) return;
    if (state.overlayOpen) closeOverlay(false);
    state.sheetMode = mode;
    openOverlay(`<div class="sheet sheet--type" role="dialog" aria-modal="true" aria-label="排版">${typeSheetInner(cfg)}</div>`);
  }

  function openExportSheet(piece) {
    if (!piece) return;
    if (state.overlayOpen) closeOverlay(false);
    state.sheetMode = 'export';
    state.exportPieceId = piece.id;
    openOverlay(`<div class="sheet sheet--export" role="dialog" aria-modal="true" aria-label="导出排版">${exportSheetInner(piece)}</div>`, {
      onClose: () => {
        if (state.view === 'reader' && state.readerId === piece.id) {
          renderReader();
        } else if (state.view === 'library') {
          renderPieceList();
        }
      }
    });
    renderExportPreview();
  }

  function openSortSheet() {
    if (state.overlayOpen) closeOverlay(false);
    state.sheetMode = 'sort';
    openOverlay(`<div class="sheet sheet--sort" role="dialog" aria-modal="true" aria-label="排序方式">
      <div class="sheet-head">
        <h2>排序方式</h2>
        <button type="button" class="icon-btn" data-sheet-close aria-label="关闭">${icon('x')}</button>
      </div>
      <div class="option-list">
        ${SORT_OPTIONS.map((option) => `<button type="button" class="option-item${state.sort === option.id ? ' active' : ''}" data-sort="${option.id}" aria-pressed="${state.sort === option.id}">
          <span class="option-check">${state.sort === option.id ? icon('check', 18) : ''}</span>
          <span>${esc(option.name)}</span>
        </button>`).join('')}
      </div>
      <p class="hint">按时间排序，选择会记住。</p>
    </div>`);
  }

  function changeSheetType(kind, value) {
    const mode = state.sheetMode;
    if (!mode) return;
    if (kind === 'template' && !T.TEMPLATES[value]) return;
    if (kind === 'theme' && !T.THEMES[value]) return;
    if (kind === 'font' && !T.FONTS[value]) return;
    if (kind === 'size' && !T.SIZES[value]) return;
    if (kind === 'align' && !T.ALIGNS[value]) return;

    if (mode === 'editor') {
      const cur = state.current;
      if (!cur) return;
      cur[kind] = value;
      const paper = document.getElementById('editor-paper');
      if (paper) T.applyPaper(paper, cur);
      markDirty();
      scheduleEditorSave();
      refreshSheet();
    } else if (mode === 'defaults') {
      state.settings[kind] = value;
      saveSettings();
      updateSettingsSummary();
      refreshSheet();
    } else if (mode === 'export') {
      const piece = currentExportPiece();
      if (!piece) return;
      piece[kind] = value;
      savePieceSilently(piece);
      refreshSheet();
    }
  }

  function changeExportOption(kind, value) {
    const piece = currentExportPiece();
    if (!piece) return;
    const exp = T.normExport(piece.export);
    if (kind === 'datePos') exp.datePos = value === 'right' ? 'right' : 'left';
    else if (Object.prototype.hasOwnProperty.call(exp, kind)) exp[kind] = !exp[kind];
    else return;
    piece.export = exp;
    savePieceSilently(piece);
    refreshSheet();
  }

  function updateSettingsSummary() {
    const el = document.querySelector('.setting-row .setting-value');
    if (el) el.textContent = settingsTypeSummary();
  }

  /* ---------- 顶栏、底栏 ---------- */

  function renderTopbar() {
    const el = document.getElementById('topbar');
    if (!el) return;
    const view = state.view;

    if (view === 'library' || view === 'settings') {
      el.className = 'topbar';
      el.innerHTML = `
        <a class="brand" href="#/" data-action="go-home" aria-label="字句，回到文稿">
          <span class="seal" aria-hidden="true">字</span>
          <span class="brand-text"><strong>字句</strong><small>写作本</small></span>
        </a>
        <nav class="topnav" aria-label="主导航">
          <a href="#/" data-action="go-home" class="${view === 'library' ? 'active' : ''}">文稿</a>
          <a href="#/settings" class="${view === 'settings' ? 'active' : ''}">设置</a>
        </nav>
        <div class="topbar-actions">
          <a class="btn btn-primary btn-small topbar-write" href="#/new">${icon('plus', 16)}<span>写一篇</span></a>
        </div>`;
      return;
    }

    if (view === 'editor') {
      el.className = 'topbar topbar--bar';
      el.innerHTML = `
        <button class="icon-btn" type="button" data-action="back" aria-label="返回">${icon('back')}</button>
        <div class="topbar-title">写作</div>
        <button class="btn btn-primary btn-small" type="button" data-action="editor-done">完成</button>`;
      return;
    }

    if (view === 'reader') {
      const piece = state.pieces.find((item) => item.id === state.readerId);
      const title = piece ? (piece.title || '').trim() : '';
      el.className = 'topbar topbar--bar';
      el.innerHTML = `
        <button class="icon-btn" type="button" data-action="back" aria-label="返回文稿">${icon('back')}</button>
        <div class="topbar-title">${esc(title || '阅读')}</div>
        <div class="topbar-right">
          <a class="top-action" href="#/edit/${encodeURIComponent(state.readerId)}" aria-label="编辑">编辑</a>
          <button class="top-action" type="button" data-action="export-image" aria-label="导出">导出</button>
          <button class="top-action top-action--danger" type="button" data-action="delete-piece" aria-label="删除">删除</button>
        </div>`;
    }
  }

  function renderTabbar() {
    const el = document.getElementById('tabbar');
    if (!el) return;
    const show = state.view === 'library' || state.view === 'settings';
    document.body.classList.toggle('has-tabbar', show);
    el.hidden = !show;
    if (!show) { el.innerHTML = ''; return; }
    el.innerHTML = `
      <a class="tab${state.view === 'library' ? ' active' : ''}" href="#/" data-action="go-home">${icon('book', 22)}<span>文稿</span></a>
      <a class="tab tab-write" href="#/new" aria-label="写一篇"><span class="write-fab">${icon('pen', 22)}</span></a>
      <a class="tab${state.view === 'settings' ? ' active' : ''}" href="#/settings">${icon('sliders', 22)}<span>设置</span></a>`;
  }

  function renderChrome() {
    renderTopbar();
    renderTabbar();
  }

  /* ---------- 文稿库 ---------- */

  function cardHTML(piece) {
    const title = (piece.title || '').trim();
    const body = (piece.body || '').trim();
    const source = T.sourceText(piece);
    let inner = '';
    if (title) {
      inner += `<div class="piece-card-title">${esc(title)}</div>`;
      if (body) inner += `<div class="piece-card-excerpt">${esc(body)}</div>`;
    } else if (body) {
      inner += `<div class="piece-card-excerpt piece-card-excerpt--lead">${esc(body)}</div>`;
    } else {
      inner += '<div class="piece-card-excerpt">（空）</div>';
    }
    if (source) inner += `<div class="piece-card-source">${esc(source)}</div>`;
    return `<a class="piece-card" href="#/read/${encodeURIComponent(piece.id)}">
      <div class="piece-card-paper ${T.paperClass(piece)}" style="${T.paperCssVars(piece)}">${inner}</div>
      <div class="piece-card-meta"><span>${esc(T.categoryName(piece.category))} · ${esc(fmtCardDate(piece.updatedAt))}</span><span>${countChars(piece.body)} 字</span></div>
    </a>`;
  }

  function emptyLibraryHTML() {
    return `<div class="empty">
      <div class="empty-mark" aria-hidden="true">句</div>
      <h2>还没有字句</h2>
      <p>从一句话开始。<br>不必给谁看，只需要写下来。</p>
      <a class="btn btn-primary" href="#/new">${icon('pen', 16)}<span>写下第一句</span></a>
    </div>`;
  }

  function renderPieceList() {
    const list = document.getElementById('piece-list');
    const countEl = document.getElementById('lib-count');
    if (!list) return;
    if (state.categoryFilter !== 'all' && !T.allCategories().some((cat) => cat.id === state.categoryFilter)) {
      state.categoryFilter = 'all';
    }
    const query = state.search.trim().toLowerCase();
    const cat = state.categoryFilter;
    const sorted = sortPieces(state.pieces);
    const filtered = sorted.filter((piece) => {
      if (cat !== 'all' && piece.category !== cat) return false;
      if (!query) return true;
      return `${piece.title || ''}\n${piece.body || ''}\n${piece.source || ''}\n${T.categoryName(piece.category)}`
        .toLowerCase()
        .includes(query);
    });

    if (countEl) {
      const totalChars = state.pieces.reduce((sum, piece) => sum + countChars(piece.body), 0);
      if (!state.pieces.length) countEl.textContent = '还没有字句';
      else if (query || cat !== 'all') countEl.textContent = `筛选出 ${filtered.length} 篇 · 共 ${state.pieces.length} 篇`;
      else countEl.textContent = `共 ${state.pieces.length} 篇 · ${totalChars.toLocaleString('zh-CN')} 字`;
    }

    if (!filtered.length) {
      if (!state.pieces.length) {
        list.innerHTML = emptyLibraryHTML();
      } else if (query) {
        const scope = cat !== 'all' ? `在「${esc(T.categoryName(cat))}」分类下` : '';
        list.innerHTML = `<div class="empty empty--search"><p>${scope}没有找到与「${esc(state.search.trim())}」有关的字句</p>${cat !== 'all' ? '<button type="button" class="btn btn-small" data-action="search-all">在全部字句中搜索</button>' : ''}</div>`;
      } else {
        list.innerHTML = `<div class="empty empty--search"><p>「${esc(T.categoryName(cat))}」分类下还没有字句</p></div>`;
      }
      return;
    }
    list.innerHTML = `<div class="piece-grid">${filtered.map(cardHTML).join('')}</div>`;
  }

  function renderLibrary() {
    const view = document.getElementById('view');
    view.className = 'view view--library';
    const filters = [{ id: 'all', name: '全部' }].concat(T.allCategories());
    view.innerHTML = `
      <section class="library">
        <header class="lib-head">
          <div>
            <h1>文稿</h1>
            <p class="muted" id="lib-count"></p>
          </div>
          <a class="btn btn-primary lib-write" href="#/new">${icon('plus', 16)}<span>写一篇</span></a>
        </header>
        <div class="search" role="search">
          ${icon('search', 18)}
          <input id="search-input" type="search" enterkeyhint="search" placeholder="搜索标题、正文、出处或分类" autocomplete="off" value="${esc(state.search)}" aria-label="搜索文稿">
          <button type="button" class="search-go" data-action="do-search">搜索</button>
        </div>
        <div class="cat-filter" role="group" aria-label="按分类筛选">
          ${filters.map((cat) => `<button type="button" class="chip-btn${state.categoryFilter === cat.id ? ' active' : ''}" data-cat-filter="${cat.id}" aria-pressed="${state.categoryFilter === cat.id}">${esc(cat.name)}</button>`).join('')}
          <button type="button" class="chip-btn chip-btn--add" data-action="add-category">＋ 自定义</button>
        </div>
        <div class="lib-tools">
          <button type="button" class="tool-select" data-action="open-sort-sheet" aria-label="排序方式">
            <span>排序</span>
            <strong class="tool-value">${esc(sortName(state.sort))}</strong>
            ${icon('chevron', 14)}
          </button>
        </div>
        <div id="piece-list"></div>
      </section>`;
    renderPieceList();
    const input = document.getElementById('search-input');
    if (input) {
      const apply = () => {
        state.search = input.value;
        renderPieceList();
      };
      input.addEventListener('input', apply);
      input.addEventListener('change', apply);
      input.addEventListener('search', apply);
      input.addEventListener('compositionend', apply);
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          apply();
          input.blur();
          scrollToResults();
        }
      });
    }
  }

  function scrollToResults() {
    const list = document.getElementById('piece-list');
    if (!list) return;
    const top = list.getBoundingClientRect().top + window.scrollY - 76;
    window.scrollTo(0, Math.max(0, top));
  }

  /* ---------- 编辑 ---------- */

  function rememberEditingId(id) {
    try { localStorage.setItem(EDITING_KEY, id); } catch (err) { /* 忽略 */ }
  }
  function forgetEditingId() {
    try { localStorage.removeItem(EDITING_KEY); } catch (err) { /* 忽略 */ }
  }
  function lastEditingId() {
    try { return localStorage.getItem(EDITING_KEY) || ''; } catch (err) { return ''; }
  }

  /* 记住光标 / 选区：Android 在失焦或弹出键盘时可能把本地选区重置到末尾 */
  function rememberSelection(el) {
    if (!el || typeof el.selectionStart !== 'number') return;
    const value = el.value || '';
    let start = typeof el.selectionStart === 'number' ? el.selectionStart : value.length;
    let end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
    if (end < start) end = start;
    start = Math.max(0, Math.min(start, value.length));
    end = Math.max(start, Math.min(end, value.length));
    if (el.id) state.lastFieldId = el.id;
    state.lastSelection = { id: el.id || '', start, end, dir: el.selectionDirection || 'none' };
  }

  function pasteSelectionFor(el) {
    const value = el.value || '';
    let sel = null;
    // 输入框还聚焦时，以它当前的原生选区为准；点击工具栏按钮导致失焦后，
    // 才使用之前记住的光标位置（Android 失焦时可能把选区重置到末尾）。
    if (document.activeElement === el && typeof el.selectionStart === 'number') {
      sel = { start: el.selectionStart, end: el.selectionEnd };
    } else if (state.lastSelection && state.lastSelection.id === el.id) sel = state.lastSelection;
    if (!sel) return { start: value.length, end: value.length };
    const start = Math.max(0, Math.min(sel.start, value.length));
    const end = Math.max(start, Math.min(sel.end, value.length));
    return { start, end };
  }

  /* 在光标 / 选区处插入纯文本（粘贴用，不依赖 WebView 的默认粘贴行为） */
  function insertTextIntoField(el, text, options) {
    if (!el) return false;
    const opts = options || {};
    const singleLine = !!opts.singleLine;
    let insert = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    if (singleLine) insert = insert.replace(/\n+/g, ' ');
    const value = el.value || '';
    let start;
    let end;
    if (typeof opts.start === 'number') {
      start = opts.start;
      end = typeof opts.end === 'number' ? opts.end : start;
    } else {
      const sel = pasteSelectionFor(el);
      start = sel.start;
      end = sel.end;
    }
    if (end < start) end = start;
    start = Math.max(0, Math.min(start, value.length));
    end = Math.max(0, Math.min(end, value.length));
    const next = value.slice(0, start) + insert + value.slice(end);
    el.value = next;
    const caret = start + insert.length;
    try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
    try { el.setSelectionRange(caret, caret); } catch (err) { /* 忽略 */ }
    if (el.id) state.lastFieldId = el.id;
    state.lastSelection = { id: el.id || '', start: caret, end: caret, dir: 'none' };
    el.dispatchEvent(new Event('input', { bubbles: true }));
    // Android 聚焦/键盘动画晚一点才落定，下一帧再确认一次光标，避免被带回末尾
    window.requestAnimationFrame(() => {
      if (document.activeElement !== el || state.composing) return;
      try { el.setSelectionRange(caret, caret); } catch (err) { /* 忽略 */ }
      rememberSelection(el);
    });
    return true;
  }

  async function pasteFromClipboard() {
    let text = null;
    const cap = window.Capacitor;
    if (isNativeApp() && cap && typeof cap.nativePromise === 'function') {
      try {
        const result = await cap.nativePromise('Clipboard', 'read', {});
        if (result && typeof result.value === 'string') text = result.value;
      } catch (err) {
        console.warn('读取剪贴板失败', err);
      }
    } else if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      try { text = await navigator.clipboard.readText(); } catch (err) { console.warn('读取剪贴板失败', err); }
    }
    if (text == null || text === '') {
      toast('系统剪贴板里没有文字。如果文字在输入法剪贴板里，请点键盘上的剪贴板/粘贴，或长按输入框选择「粘贴」', 4200);
      return;
    }
    const active = document.activeElement;
    let el = active && /^(ed-title|ed-body|ed-source)$/.test(active.id || '')
      ? active
      : document.getElementById(state.lastFieldId || 'ed-body');
    if (!el) el = document.getElementById('ed-body');
    if (!el) return;
    const sel = pasteSelectionFor(el);
    insertTextIntoField(el, text, { singleLine: el.id !== 'ed-body', start: sel.start, end: sel.end });
    toast('已粘贴');
  }

  function saveLabel() {
    if (state.saveState === 'saving') return '保存中…';
    if (state.saveState === 'error') return '保存失败';
    if (state.saveState === 'saved' && state.lastSavedAt) return `已保存 ${fmtTime(state.lastSavedAt)}`;
    return '尚未落笔';
  }

  function updateEditorStatus() {
    const cur = state.current;
    if (!cur) return;
    const countEl = document.getElementById('ed-count');
    if (countEl) countEl.textContent = `${countChars(cur.body)} 字`;
    const saveEl = document.getElementById('ed-save');
    if (saveEl) {
      saveEl.textContent = saveLabel();
      saveEl.className = `ed-save ed-save--${state.saveState}`;
    }
  }

  function markDirty() {
    state.currentDirty = true;
    state.editRev++;
  }

  function scheduleEditorSave(delay = 350) {
    if (!state.current) return;
    state.saveState = 'saving';
    updateEditorStatus();
    if (state.saveTimer) window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(() => {
      state.saveTimer = null;
      persistCurrent().catch(handleSaveError);
    }, delay);
  }

  /* 打字时不写 DOM、不改历史，只在停顿后统一同步与保存 */
  function queueEditorFlush(delay = 420) {
    if (!state.current) return;
    state.saveState = 'saving';
    if (state.saveTimer) window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(() => {
      state.saveTimer = null;
      persistCurrent().catch(handleSaveError);
    }, delay);
  }

  function handleSaveError(err) {
    console.error('保存失败', err);
    state.saveState = 'error';
    updateEditorStatus();
    toast('保存失败：本机存储不可用或空间不足');
  }

  function syncEditorFields() {
    const cur = state.current;
    if (!cur) return false;
    const titleEl = document.getElementById('ed-title');
    const bodyEl = document.getElementById('ed-body');
    const sourceEl = document.getElementById('ed-source');
    let changed = false;
    if (titleEl && cur.title !== titleEl.value) { cur.title = titleEl.value; changed = true; }
    if (bodyEl && cur.body !== bodyEl.value) { cur.body = bodyEl.value; changed = true; }
    if (sourceEl && (cur.source || '') !== sourceEl.value) { cur.source = sourceEl.value; changed = true; }
    updateEditorStatus();
    return changed;
  }

  function bindEditorInput(el) {
    el.addEventListener('input', (event) => {
      markDirty();
      rememberSelection(el);
      if (event && event.isComposing === false) state.composing = false;
      if (!state.composing) queueEditorFlush(420);
    });
    el.addEventListener('focus', () => {
      state.lastFieldId = el.id;
      rememberSelection(el);
    });
    const rememberLater = () => {
      window.setTimeout(() => {
        if (document.activeElement === el) rememberSelection(el);
      }, 0);
    };
    el.addEventListener('keyup', rememberLater);
    el.addEventListener('mouseup', rememberLater);
    el.addEventListener('touchend', rememberLater, { passive: true });
    el.addEventListener('click', rememberLater);
    el.addEventListener('select', () => rememberSelection(el));
    el.addEventListener('compositionstart', () => {
      state.composing = true;
      if (state.saveTimer) {
        window.clearTimeout(state.saveTimer);
        state.saveTimer = null;
      }
    });
    el.addEventListener('compositionend', () => {
      state.composing = false;
      markDirty();
      rememberSelection(el);
      queueEditorFlush(360);
      const done = state.onCompositionEnd;
      if (typeof done === 'function') done();
    });
    el.addEventListener('blur', () => {
      rememberSelection(el);
      state.composing = false;
      window.setTimeout(() => {
        if (state.view !== 'editor' || !state.current) return;
        if (syncEditorFields()) {
          markDirty();
          scheduleEditorSave(0);
        }
      }, 20);
    });
  }

  /* 离开编辑页前：让输入法提交、失焦、再读一次 DOM，避免标题 / 正文末尾丢失 */
  async function commitActiveEditor() {
    const active = document.activeElement;
    if (active && /^(ed-title|ed-body|ed-source)$/.test(active.id || '')) {
      try { active.blur(); } catch (err) { /* 忽略 */ }
    }
    if (state.composing) {
      await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (state.onCompositionEnd === finish) state.onCompositionEnd = null;
          resolve();
        };
        state.onCompositionEnd = finish;
        window.setTimeout(finish, 140);
      });
    }
    state.composing = false;
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (state.view === 'editor' && state.current) {
      if (syncEditorFields()) markDirty();
    }
  }

  function renderEditor() {
    const cur = state.current;
    const view = document.getElementById('view');
    view.className = 'view view--editor';
    view.innerHTML = `
      <section class="editor">
        <div class="editor-paper ${T.paperClass(cur)}" id="editor-paper" style="${T.paperCssVars(cur)}">
          <input id="ed-title" class="ed-title" type="text" placeholder="无题" value="${esc(cur.title)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="标题">
          <hr class="ed-rule" aria-hidden="true">
          <textarea id="ed-body" class="ed-body" placeholder="在这里写下你的字句……" spellcheck="false" aria-label="正文"></textarea>
          <input id="ed-source" class="ed-source" type="text" placeholder="出处 / 作者（可无）" value="${esc(cur.source || '')}" autocomplete="off" spellcheck="false" aria-label="出处或作者">
          <div class="ed-cats" role="group" aria-label="分类">
            <span class="ed-cats-label">分类</span>
            ${categoryChipsHTML(cur.category)}
          </div>
        </div>
      </section>
      <div class="editor-bar">
        <div class="editor-bar-inner">
          <div class="editor-status">
            <span id="ed-count"></span>
            <span class="status-sep" aria-hidden="true">·</span>
            <span id="ed-save" class="ed-save"></span>
          </div>
          <div class="editor-actions">
            <button type="button" class="btn btn-small" data-action="paste-text">${icon('clipboard', 16)}<span>粘贴</span></button>
            <button type="button" class="btn btn-small" data-action="open-type-sheet">${icon('sliders', 16)}<span>排版</span></button>
          </div>
        </div>
      </div>`;

    const titleEl = document.getElementById('ed-title');
    const bodyEl = document.getElementById('ed-body');
    const sourceEl = document.getElementById('ed-source');
    bodyEl.value = cur.body;
    state.lastFieldId = 'ed-body';
    state.lastSelection = null;
    const pasteBtn = view.querySelector('[data-action="paste-text"]');
    if (pasteBtn) {
      // 不抢走输入框焦点，键盘保持打开：系统剪贴板为空时可以直接用输入法自己的剪贴板
      const keepFocus = (event) => event.preventDefault();
      pasteBtn.addEventListener('pointerdown', keepFocus);
      pasteBtn.addEventListener('mousedown', keepFocus);
    }
    bindEditorInput(titleEl);
    bindEditorInput(bodyEl);
    bindEditorInput(sourceEl);
    updateEditorStatus();

    if (state.currentIsNew && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      window.setTimeout(() => {
        if (document.body.contains(titleEl)) titleEl.focus();
      }, 30);
    }
  }

  function setEditorCategory(categoryId) {
    const cur = state.current;
    if (!cur) return;
    cur.category = T.normCategory(categoryId);
    $$('[data-cat]', document.getElementById('editor-paper')).forEach((btn) => {
      const on = btn.dataset.cat === cur.category;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on);
    });
    markDirty();
    scheduleEditorSave();
  }

  /* 保存当前正在编辑的字句（不丢失输入） */
  async function persistCurrent() {
    if (state.saveTimer) {
      window.clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    const cur = state.current;
    if (!cur) return null;

    if (state.view === 'editor' && !state.composing) {
      if (syncEditorFields()) {
        state.currentDirty = true;
        state.editRev++;
      }
    }

    const rev = state.editRev;
    const title = cur.title || '';
    const body = cur.body || '';
    const empty = !title.trim() && !body.trim();
    const existed = state.pieces.some((piece) => piece.id === cur.id);

    if (empty) {
      if (existed) {
        await Store.remove(cur.id);
        state.pieces = state.pieces.filter((piece) => piece.id !== cur.id);
      }
      if (state.editRev === rev) {
        state.currentDirty = false;
        state.saveState = 'idle';
        state.lastSavedAt = 0;
      }
      if (lastEditingId() === cur.id) forgetEditingId();
      updateEditorStatus();
      return null;
    }

    const now = Date.now();
    const saved = {
      id: cur.id,
      title,
      body,
      source: cur.source || '',
      category: T.normCategory(cur.category),
      createdAt: cur.createdAt || now,
      updatedAt: now,
      template: T.normTemplate(cur.template),
      theme: T.normTheme(cur.theme),
      font: T.normFont(cur.font),
      size: T.normSize(cur.size),
      align: T.normAlign(cur.align),
      export: T.normExport(cur.export)
    };

    await Store.put(saved);
    upsertPiece(saved);

    const unchanged = state.editRev === rev;
    if (state.current && state.current.id === cur.id) {
      state.currentIsNew = false;
      if (unchanged) {
        state.current = { ...saved };
        state.currentDirty = false;
        state.saveState = 'saved';
        state.lastSavedAt = now;
      } else {
        state.current.createdAt = state.current.createdAt || saved.createdAt;
      }
    }

    // 编辑过程中不改地址（避免 Android WebView 因历史变化重置输入光标）；
    // 刷新/重开时用本地记录找回正在写的新篇。
    if (state.view === 'editor' && location.hash === '#/new') rememberEditingId(saved.id);
    updateEditorStatus();
    return saved;
  }

  async function leaveEditorSafely() {
    if (state.view !== 'editor' || !state.current) return;
    await commitActiveEditor();
    if (!state.current) return;
    if (state.currentDirty || state.currentIsNew) {
      await persistCurrent();
    }
  }

  async function finishEditor() {
    const cur = state.current;
    if (!cur) { await back(); return; }
    try {
      await commitActiveEditor();
      if (state.currentDirty || state.currentIsNew) await persistCurrent();
    } catch (err) {
      handleSaveError(err);
      return;
    }
    const exists = state.pieces.some((piece) => piece.id === cur.id);
    if (!exists) {
      if (readDepth() > 0) history.back();
      else await navigate('#/', { replace: true, skipEditorSave: true, from: null });
      return;
    }
    const st = history.state;
    const from = st && st.ziju ? st.from : null;
    const readerRoute = `#/read/${encodeURIComponent(cur.id)}`;
    if (from === readerRoute && st && st.depth > 0) {
      history.back();
    } else {
      await navigate(readerRoute, { replace: true, skipEditorSave: true });
    }
  }

  /* ---------- 阅读 ---------- */

  function renderReader() {
    const piece = state.pieces.find((item) => item.id === state.readerId);
    if (!piece) { navigate('#/', { replace: true }); return; }
    const view = document.getElementById('view');
    view.className = 'view view--reader';
    const title = (piece.title || '').trim();
    const source = T.sourceText(piece);
    view.innerHTML = `
      <article class="reader">
        <div class="reader-paper ${T.paperClass(piece)}" style="${T.paperCssVars(piece)}">
          ${title ? `<h1 class="reader-title">${esc(title)}</h1><div class="paper-rule" aria-hidden="true"></div>` : ''}
          <div class="reader-content">
            <div class="reader-body">${esc(piece.body)}</div>
            ${source ? `<div class="reader-source">${esc(source)}</div>` : ''}
          </div>
          <footer class="reader-footer">
            <span>${esc(T.categoryName(piece.category))} · ${countChars(piece.body)} 字</span>
            <span class="reader-date">${esc(Exporter.dateLine(piece.createdAt, true))}</span>
          </footer>
        </div>
      </article>`;
    document.title = `${title || T.categoryName(piece.category)} · 字句`;
  }

  async function confirmDelete(piece) {
    const name = (piece.title || '').trim() || firstLine(piece.body) || '无题';
    const short = name.length > 18 ? name.slice(0, 18) + '…' : name;
    const ok = await openModal({
      title: '删除这篇字句？',
      message: `「${short}」删除后无法恢复。`,
      confirmText: '删除',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.remove(piece.id);
      state.pieces = state.pieces.filter((item) => item.id !== piece.id);
      toast('已删除');
      if (state.view === 'reader' && state.readerId === piece.id) {
        if (readDepth() > 0) history.back();
        else await navigate('#/', { replace: true, from: null });
      } else if (state.view === 'library') {
        renderPieceList();
      }
    } catch (err) {
      console.error(err);
      toast('删除失败');
    }
  }

  /* ---------- 文件导出 ---------- */

  let cachedNativeFs = null;

  function nativeFilesystem() {
    const cap = window.Capacitor;
    if (!cap || !isNativeApp()) return null;
    if (cachedNativeFs) return cachedNativeFs;
    // Capacitor 的 native-bridge 直接提供 nativePromise，无需再打包 @capacitor/core。
    if (typeof cap.nativePromise === 'function') {
      cachedNativeFs = {
        writeFile: (options) => cap.nativePromise('Filesystem', 'writeFile', options)
      };
      return cachedNativeFs;
    }
    let fs = cap.Plugins && cap.Plugins.Filesystem;
    if ((!fs || typeof fs.writeFile !== 'function') && typeof cap.registerPlugin === 'function') {
      try { fs = cap.registerPlugin('Filesystem'); } catch (err) { fs = null; }
    }
    if (fs && typeof fs.writeFile === 'function') {
      cachedNativeFs = fs;
      return fs;
    }
    return null;
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
      reader.readAsDataURL(blob);
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function saveBlob(blob, filename) {
    const fs = nativeFilesystem();
    if (fs) {
      const data = await blobToBase64(blob);
      await fs.writeFile({
        path: `字句/${filename}`,
        data,
        directory: 'DOCUMENTS',
        recursive: true
      });
      return 'native';
    }
    downloadBlob(blob, filename);
    return 'web';
  }

  async function savePieceSilently(piece) {
    const saved = {
      ...piece,
      source: piece.source || '',
      category: T.normCategory(piece.category),
      template: T.normTemplate(piece.template),
      theme: T.normTheme(piece.theme),
      font: T.normFont(piece.font),
      size: T.normSize(piece.size),
      align: T.normAlign(piece.align),
      export: T.normExport(piece.export)
    };
    try {
      await Store.put(saved);
    } catch (err) {
      console.error(err);
      toast('保存失败：本机存储不可用');
    }
  }

  async function exportImage(piece) {
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const pages = Exporter.renderPages(piece);
      if (!pages.length) return;
      const base = safeFileName((piece.title || '').trim() || firstLine(piece.body));
      let native = false;
      for (let index = 0; index < pages.length; index++) {
        const blob = await new Promise((resolve, reject) => {
          pages[index].toBlob((result) => {
            if (result) resolve(result);
            else reject(new Error('生成图片失败'));
          }, 'image/png');
        });
        const name = `${base}${pages.length > 1 ? `-${index + 1}` : ''}.png`;
        const where = await saveBlob(blob, name);
        if (where === 'native') native = true;
        if (pages.length > 1) await new Promise((resolve) => window.setTimeout(resolve, 250));
      }
      if (native) toast(`已保存 ${pages.length} 张图片到 文档/字句`);
      else toast(pages.length > 1 ? `已生成 ${pages.length} 张长图` : '长图已生成');
    } catch (err) {
      console.error(err);
      toast('生成图片失败，请重试');
    }
  }

  async function finishExportImage() {
    const piece = currentExportPiece();
    if (!piece) return;
    closeOverlay(false);
    await exportImage(piece);
  }

  /* ---------- 备份 ---------- */

  async function exportBackup() {
    const data = {
      app: 'ziju',
      name: '字句',
      version: 3,
      exportedAt: new Date().toISOString(),
      settings: { ...state.settings },
      categories: T.customCategories(),
      pieces: state.pieces.map((piece) => ({ ...piece, export: { ...T.normExport(piece.export) } }))
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const name = `字句-备份-${fmtFileStamp()}.json`;
    try {
      const where = await saveBlob(blob, name);
      toast(where === 'native' ? `已保存到 文档/字句/${name}` : '备份已开始下载');
    } catch (err) {
      console.error(err);
      toast('导出备份失败，请重试');
    }
  }

  function pickImport() {
    const input = document.getElementById('import-file');
    if (!input) return;
    input.value = '';
    input.click();
  }

  async function importBackup(file) {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) { toast('备份文件过大'); return; }
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (err) {
      toast('无法解析备份文件');
      return;
    }
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.pieces) ? data.pieces : null);
    if (!list) { toast('这不是「字句」的备份文件'); return; }
    if (data && Array.isArray(data.categories)) mergeCustomCategories(data.categories);
    const normalized = list.map(normalizePiece).filter(Boolean);
    if (!normalized.length) { toast('备份里没有可导入的字句'); return; }

    let added = 0;
    let updated = 0;
    let kept = 0;
    let failed = 0;
    for (const piece of normalized) {
      const existing = state.pieces.find((item) => item.id === piece.id);
      try {
        if (!existing) {
          await Store.put(piece);
          state.pieces.push(piece);
          added++;
        } else if (piece.updatedAt > existing.updatedAt) {
          await Store.put(piece);
          Object.assign(existing, piece);
          updated++;
        } else {
          kept++;
        }
      } catch (err) {
        console.error(err);
        failed++;
      }
    }
    state.pieces.sort(byUpdatedDesc);
    let message = `导入完成：新增 ${added} 篇`;
    if (updated) message += `，更新 ${updated} 篇`;
    if (kept) message += `，跳过 ${kept} 篇`;
    if (failed) message += `，失败 ${failed} 篇`;
    toast(message, 3400);
    if (state.view === 'library' || state.view === 'settings') await renderRoute();
  }

  async function clearAll() {
    const ok = await openModal({
      title: '清空所有字句？',
      message: '本机上的全部字句和排版设置都会被删除，且无法恢复。建议先导出一份备份。',
      confirmText: '全部删除',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.clear();
      state.pieces = [];
      state.settings = { ...DEFAULT_SETTINGS };
      state.categoryFilter = 'all';
      T.setCustomCategories([]);
      saveCustomCategories();
      saveSettings();
      toast('已清空');
      if (state.view === 'settings' || state.view === 'library') await renderRoute();
      else await navigate('#/', { replace: true, from: null });
    } catch (err) {
      console.error(err);
      toast('清空失败');
    }
  }

  /* ---------- 设置 ---------- */

  function renderSettings() {
    const view = document.getElementById('view');
    view.className = 'view view--settings';
    const totalChars = state.pieces.reduce((sum, piece) => sum + countChars(piece.body), 0);
    const storageText = state.storageMode === 'idb'
      ? '浏览器数据库'
      : (state.storageMode === 'local' ? '本地存储' : '临时内存');
    view.innerHTML = `
      <section class="settings">
        <header class="page-head"><h1>设置</h1></header>

        <div class="panel">
          <h2>新篇排版</h2>
          <button type="button" class="setting-row" data-action="open-default-type">
            <span>版式 · 纸色 · 字体 · 字号</span>
            <span class="setting-value">${esc(settingsTypeSummary())}</span>
          </button>
          <p class="hint">只用于之后新写的字句；已有字句保留各自的版式、纸色、字体和字号。对齐默认为「自动」，跟随版式。</p>
        </div>

        <div class="panel">
          <h2>自定义分类</h2>
          <p class="hint" style="margin-top:0">内置分类之外，可以添加自己的分类（相当于自定义文件夹），用于写作时归类和在文稿库筛选。</p>
          ${T.customCategories().length
            ? `<div class="cat-manage-list">${T.customCategories().map((cat) => `<div class="cat-manage-row"><span class="cat-manage-name">${esc(cat.name)}</span><span class="cat-manage-actions"><button type="button" class="link-btn" data-action="rename-category" data-id="${esc(cat.id)}">重命名</button><button type="button" class="link-btn link-btn--danger" data-action="delete-category" data-id="${esc(cat.id)}">删除</button></span></div>`).join('')}</div>`
            : '<p class="hint" style="margin-top:8px">还没有自定义分类。</p>'}
          <div class="btn-row">
            <button type="button" class="btn" data-action="add-category">${icon('plus', 16)}<span>新建分类</span></button>
          </div>
        </div>

        <div class="panel">
          <h2>数据</h2>
          <div class="data-line">
            <span>本机字句</span>
            <span class="setting-value">${state.pieces.length} 篇 · ${totalChars.toLocaleString('zh-CN')} 字</span>
          </div>
          <div class="btn-row">
            <button type="button" class="btn" data-action="export-backup">${icon('download', 16)}<span>导出备份</span></button>
            <button type="button" class="btn" data-action="import-backup">${icon('upload', 16)}<span>导入备份</span></button>
          </div>
          <p class="hint">文字只保存在这台设备（${storageText}）。清除浏览器数据、换设备或卸载应用前，记得先导出备份。备份是一份 JSON 文件，包含分类、版式与导出设置；导入时按篇合并，保留较新的版本。</p>
        </div>

        <div class="panel">
          <h2>安装</h2>
          <p class="hint" style="margin-top:0">手机浏览器菜单中选择「添加到主屏幕」，或电脑浏览器地址栏的安装图标，即可像应用一样全屏打开；没有网络时也能写。</p>
          ${state.installPrompt ? `<div class="btn-row"><button type="button" class="btn btn-primary" data-action="install-app">${icon('install', 16)}<span>安装到桌面</span></button></div>` : ''}
        </div>

        <div class="panel">
          <h2>关于</h2>
          <p class="about-lead">字句是一个只写给自己看的小本子。</p>
          <p class="about-text">它参考了「一言」安静、讲究文字的排版方式与版式模板思路，但去掉了账号、社区、推荐、关注、点赞、评论、分享等所有社交功能。打开它，只有你的字句。</p>
          <p class="about-text">不联网、无账号、无统计。写下的每一个字，都只留在这台设备上。</p>
          <div class="chips"><span>无账号</span><span>无广告</span><span>无社交</span><span>仅本机</span></div>
        </div>

        <div class="panel panel--danger">
          <h2>清空</h2>
          <p class="hint" style="margin-top:0">删除本机上的全部字句与设置，无法恢复。</p>
          <button type="button" class="btn btn-danger" data-action="clear-all">${icon('trash', 16)}<span>清空所有字句</span></button>
        </div>

        <p class="version">字句 · 写作本 v1.5.0</p>
      </section>`;
  }

  async function installApp() {
    const prompt = state.installPrompt;
    if (!prompt) return;
    state.installPrompt = null;
    try {
      prompt.prompt();
      await prompt.userChoice;
    } catch (err) { /* 忽略 */ }
    if (state.view === 'settings') await renderRoute();
  }

  /* ---------- 路由 ---------- */

  function parseHash(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    const parts = raw.split('/').filter(Boolean);
    const safeDecode = (value) => {
      try { return decodeURIComponent(value); } catch (err) { return value; }
    };
    if (!parts.length) return { view: 'library', hash: '#/' };
    const head = parts[0];
    if (head === 'settings') return { view: 'settings', hash: '#/settings' };
    if (head === 'new') return { view: 'editor', isNew: true, hash: '#/new' };
    if (head === 'edit' && parts[1]) {
      return { view: 'editor', id: safeDecode(parts[1]), hash: `#/edit/${parts[1]}` };
    }
    if (head === 'read' && parts[1]) {
      return { view: 'reader', id: safeDecode(parts[1]), hash: `#/read/${parts[1]}` };
    }
    return { view: 'library', hash: '#/' };
  }

  function normalizeRouteHash(hash) {
    const parsed = parseHash(hash);
    return parsed.view === 'library' ? '#/' : parsed.hash;
  }
  function currentHash() {
    const h = location.hash || '#/';
    return h === '#' ? '#/' : h;
  }
  function readDepth() {
    const st = history.state;
    return st && st.ziju && Number.isFinite(st.depth) ? st.depth : 0;
  }

  function initHistory() {
    const st = history.state;
    const hash = normalizeRouteHash(currentHash());
    if (st && st.ziju) {
      state.historyDepth = Number.isFinite(st.depth) ? st.depth : 0;
      if ((location.hash || '#/') !== hash || st.hash !== hash) {
        history.replaceState({ ...st, hash }, '', hash);
      }
    } else {
      state.historyDepth = 0;
      history.replaceState({ ziju: true, depth: 0, hash, from: null }, '', hash);
    }
    state.route = hash;
  }

  async function navigate(hash, opts) {
    const options = opts || {};
    const target = normalizeRouteHash(hash);
    if (target === currentHash() && !options.force) return;
    const token = ++state.navToken;
    if (state.view === 'editor' && !options.skipEditorSave) {
      try {
        await leaveEditorSafely();
      } catch (err) {
        handleSaveError(err);
        return;
      }
    }
    if (token !== state.navToken) return;
    const prev = currentHash();
    const st = history.state;
    const tpl = st && st.ziju ? st : null;
    if (options.replace) {
      const depth = tpl && Number.isFinite(tpl.depth) ? tpl.depth : state.historyDepth;
      history.replaceState({
        ziju: true,
        depth,
        hash: target,
        from: options.from !== undefined ? options.from : (tpl ? tpl.from : null)
      }, '', target);
      state.historyDepth = depth;
    } else {
      const depth = (tpl && Number.isFinite(tpl.depth) ? tpl.depth : 0) + 1;
      history.pushState({ ziju: true, depth, hash: target, from: prev }, '', target);
      state.historyDepth = depth;
    }
    await renderRoute();
  }

  async function renderRoute() {
    const parsed = parseHash(location.hash);

    if ((parsed.view === 'reader' || parsed.view === 'editor') && parsed.id) {
      const exists = state.pieces.some((piece) => piece.id === parsed.id);
      if (!exists) {
        history.replaceState({
          ziju: true,
          depth: state.historyDepth,
          hash: '#/',
          from: history.state && history.state.ziju ? history.state.from : null
        }, '', '#/');
        return renderRoute();
      }
    }

    if (state.view === 'editor' && parsed.view !== 'editor') {
      if (state.saveTimer) { window.clearTimeout(state.saveTimer); state.saveTimer = null; }
      forgetEditingId();
      state.current = null;
      state.currentIsNew = false;
      state.currentDirty = false;
      state.composing = false;
      state.onCompositionEnd = null;
    }

    state.route = parsed.view === 'library' ? '#/' : parsed.hash;
    state.view = parsed.view;
    state.historyDepth = readDepth();
    window.scrollTo(0, 0);

    if (parsed.view === 'library') {
      renderChrome();
      renderLibrary();
      document.title = '字句 · 写作本';
      return;
    }

    if (parsed.view === 'settings') {
      renderChrome();
      renderSettings();
      document.title = '设置 · 字句';
      return;
    }

    if (parsed.view === 'reader') {
      state.readerId = parsed.id;
      renderChrome();
      renderReader();
      return;
    }

    if (parsed.isNew) {
      state.current = newPiece();
      state.currentIsNew = true;
      state.currentDirty = false;
      state.saveState = 'idle';
      state.lastSavedAt = 0;
    } else {
      const piece = state.pieces.find((item) => item.id === parsed.id);
      state.current = { ...piece, export: { ...T.normExport(piece.export) } };
      state.currentIsNew = false;
      state.currentDirty = false;
      state.saveState = 'saved';
      state.lastSavedAt = piece.updatedAt;
    }
    state.editRev = 0;
    state.composing = false;
    state.onCompositionEnd = null;
    renderChrome();
    renderEditor();
    document.title = `${(state.current.title || '').trim() || '写作'} · 字句`;
  }

  async function back() {
    if (state.overlayOpen) { closeOverlay(false); return; }
    if (state.view === 'editor') {
      try {
        await leaveEditorSafely();
      } catch (err) {
        handleSaveError(err);
        return;
      }
    }
    state.historyDepth = readDepth();
    if (state.historyDepth > 0) {
      history.back();
      return;
    }
    if (state.view === 'library') {
      if (isNativeApp()) exitNativeApp();
      else history.back();
      return;
    }
    await navigate('#/', { replace: true, skipEditorSave: true, from: null });
  }

  async function goHome() {
    if (state.view === 'library') {
      window.scrollTo(0, 0);
      return;
    }
    if (state.view === 'editor') {
      try {
        await leaveEditorSafely();
      } catch (err) {
        handleSaveError(err);
        return;
      }
    }
    const st = history.state;
    if (st && st.ziju && st.depth > 0 && st.from === '#/') {
      history.back();
      return;
    }
    await navigate('#/', { replace: true, skipEditorSave: true, from: null });
  }

  async function openLink(href) {
    const target = normalizeRouteHash(href);
    if (target === '#/') { await goHome(); return; }
    if (target === normalizeRouteHash(currentHash())) return;
    await navigate(target);
  }

  async function handlePopState() {
    const token = ++state.navToken;
    state.historyDepth = readDepth();

    if (state.overlayOpen) {
      closeOverlay(false);
      const depth = state.historyDepth + 1;
      history.pushState({ ziju: true, depth, hash: state.route, from: null }, '', state.route);
      state.historyDepth = depth;
      return;
    }

    if (state.view === 'editor' && state.current) {
      try {
        await leaveEditorSafely();
      } catch (err) {
        handleSaveError(err);
      }
    }
    if (token !== state.navToken) return;
    await renderRoute();
  }

  function exitNativeApp() {
    const cap = window.Capacitor;
    if (cap && typeof cap.nativePromise === 'function') {
      cap.nativePromise('App', 'exitApp', {}).catch(() => {});
    }
  }

  async function handleNativeBack() {
    if (state.overlayOpen) { closeOverlay(false); return; }
    if (state.view === 'library') { exitNativeApp(); return; }
    await back();
  }

  function registerNativeBack() {
    const cap = window.Capacitor;
    if (!cap || !isNativeApp() || typeof cap.nativeCallback !== 'function') return;
    try {
      cap.nativeCallback('App', 'addListener', { eventName: 'backButton' }, () => {
        handleNativeBack();
      });
    } catch (err) {
      console.warn('系统返回键监听失败', err);
    }
  }

  /* ---------- 点击事件 ---------- */

  async function onDocumentClick(event) {
    const target = event.target;
    if (!target || !target.closest) return;

    const actionEl = target.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.dataset.action;
      let handled = true;
      if (action === 'back') {
        event.preventDefault();
        await back();
      } else if (action === 'go-home') {
        event.preventDefault();
        await goHome();
      } else if (action === 'editor-done') {
        event.preventDefault();
        await finishEditor();
      } else if (action === 'export-image') {
        event.preventDefault();
        const piece = state.pieces.find((item) => item.id === state.readerId);
        if (piece) openExportSheet(piece);
      } else if (action === 'delete-piece') {
        event.preventDefault();
        const piece = state.pieces.find((item) => item.id === state.readerId);
        if (piece) await confirmDelete(piece);
      } else if (action === 'open-type-sheet') {
        event.preventDefault();
        openTypeSheet('editor');
      } else if (action === 'open-default-type') {
        event.preventDefault();
        openTypeSheet('defaults');
      } else if (action === 'export-backup') {
        event.preventDefault();
        exportBackup();
      } else if (action === 'import-backup') {
        event.preventDefault();
        pickImport();
      } else if (action === 'clear-all') {
        event.preventDefault();
        clearAll();
      } else if (action === 'install-app') {
        event.preventDefault();
        installApp();
      } else if (action === 'do-export-image') {
        event.preventDefault();
        await finishExportImage();
      } else if (action === 'do-search') {
        event.preventDefault();
        const input = document.getElementById('search-input');
        if (input) {
          state.search = input.value;
          renderPieceList();
          input.blur();
        }
        scrollToResults();
      } else if (action === 'search-all') {
        event.preventDefault();
        state.categoryFilter = 'all';
        renderLibrary();
      } else if (action === 'open-sort-sheet') {
        event.preventDefault();
        openSortSheet();
      } else if (action === 'paste-text') {
        event.preventDefault();
        await pasteFromClipboard();
      } else if (action === 'add-category') {
        event.preventDefault();
        await addCategoryFlow();
      } else if (action === 'rename-category') {
        event.preventDefault();
        await renameCategoryFlow(actionEl.dataset.id);
      } else if (action === 'delete-category') {
        event.preventDefault();
        await deleteCategoryFlow(actionEl.dataset.id);
      } else {
        handled = false;
      }
      if (handled) return;
    }

    const catBtn = target.closest('[data-cat]');
    if (catBtn && state.view === 'editor' && state.current) {
      event.preventDefault();
      setEditorCategory(catBtn.dataset.cat);
      return;
    }

    const filterBtn = target.closest('[data-cat-filter]');
    if (filterBtn) {
      event.preventDefault();
      const value = filterBtn.dataset.catFilter;
      state.categoryFilter = T.allCategories().some((cat) => cat.id === value) ? value : 'all';
      renderLibrary();
      return;
    }

    const link = target.closest('a[href]');
    if (link) {
      const href = link.getAttribute('href') || '';
      if (href.startsWith('#/')) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        await openLink(href);
      }
    }
  }

  async function onOverlayClick(event) {
    if (!state.overlayOpen) return;
    const target = event.target;
    if (!target || !target.closest) return;
    const backdrop = target.closest('.backdrop');
    if (!backdrop) return;
    if (target === backdrop) { closeOverlay(false); return; }
    if (target.closest('[data-sheet-close]')) { closeOverlay(false); return; }
    if (target.closest('[data-modal-cancel]')) { closeOverlay(false); return; }
    if (target.closest('[data-modal-confirm]')) {
      if (state.modalKind === 'prompt') {
        const input = document.getElementById('modal-input');
        const value = input ? input.value.trim() : '';
        if (!value) {
          if (input) {
            try { input.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
          }
          return;
        }
        closeOverlay(value);
      } else {
        closeOverlay(true);
      }
      return;
    }

    const templateBtn = target.closest('[data-set-template]');
    if (templateBtn) { changeSheetType('template', templateBtn.dataset.setTemplate); return; }
    const themeBtn = target.closest('[data-set-theme]');
    if (themeBtn) { changeSheetType('theme', themeBtn.dataset.setTheme); return; }
    const fontBtn = target.closest('[data-set-font]');
    if (fontBtn) { changeSheetType('font', fontBtn.dataset.setFont); return; }
    const sizeBtn = target.closest('[data-set-size]');
    if (sizeBtn) { changeSheetType('size', sizeBtn.dataset.setSize); return; }
    const alignBtn = target.closest('[data-set-align]');
    if (alignBtn) { changeSheetType('align', alignBtn.dataset.setAlign); return; }

    const toggleBtn = target.closest('[data-export-toggle]');
    if (toggleBtn) { changeExportOption(toggleBtn.dataset.exportToggle); return; }
    const dateBtn = target.closest('[data-export-datepos]');
    if (dateBtn) { changeExportOption('datePos', dateBtn.dataset.exportDatepos); return; }
    const sortOption = target.closest('[data-sort]');
    if (sortOption) {
      const value = sortOption.dataset.sort;
      state.sort = SORT_OPTIONS.some((option) => option.id === value) ? value : 'updated_desc';
      saveSort();
      closeOverlay(false);
      if (state.view === 'library') renderLibrary();
      return;
    }

  }

  function bindEvents() {
    window.addEventListener('popstate', handlePopState);
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('selectionchange', () => {
      const active = document.activeElement;
      if (active && /^(ed-title|ed-body|ed-source)$/.test(active.id || '')) rememberSelection(active);
    });
    const overlay = document.getElementById('overlay-root');
    if (overlay) overlay.addEventListener('click', onOverlayClick);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.overlayOpen) {
        closeOverlay(false);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && state.view === 'editor' && !state.overlayOpen) {
        event.preventDefault();
        if (state.currentDirty) persistCurrent().then(() => toast('已保存')).catch(handleSaveError);
        else toast('已保存');
      }
    });

    const importInput = document.getElementById('import-file');
    if (importInput) {
      importInput.addEventListener('change', async () => {
        const file = importInput.files && importInput.files[0];
        importInput.value = '';
        if (file) await importBackup(file);
      });
    }

    const flushOnHide = () => {
      if (state.view === 'editor' && state.current) {
        if (!state.composing) syncEditorFields();
        if (state.currentDirty || state.currentIsNew) persistCurrent().catch(() => {});
      }
    };
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushOnHide();
    });

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.installPrompt = event;
      if (state.view === 'settings') renderRoute();
    });

    window.addEventListener('appinstalled', () => {
      state.installPrompt = null;
      toast('「字句」已安装到本机');
      if (state.view === 'settings') renderRoute();
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    if (isNativeApp()) return;
    const register = () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.warn('离线缓存注册失败', err));
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }

  /* ---------- 启动 ---------- */

  async function init() {
    state.settings = loadSettings();
    state.sort = loadSort();
    T.setCustomCategories(loadCustomCategories());
    try {
      state.storageMode = await Store.init();
      const raw = await Store.getAll();
      state.pieces = raw.map(normalizePiece).filter(Boolean).sort(byUpdatedDesc);
    } catch (err) {
      console.error('读取本机存储失败', err);
      state.storageMode = 'memory';
      state.pieces = [];
    }

    initHistory();
    if (currentHash() === '#/new') {
      const draftId = lastEditingId();
      if (draftId && state.pieces.some((piece) => piece.id === draftId)) {
        const hash = `#/edit/${encodeURIComponent(draftId)}`;
        const st = history.state && history.state.ziju ? history.state : null;
        history.replaceState({
          ziju: true,
          depth: st && Number.isFinite(st.depth) ? st.depth : 0,
          hash,
          from: st ? st.from : null
        }, '', hash);
        state.route = hash;
      }
    }
    bindEvents();
    registerNativeBack();
    registerServiceWorker();
    await renderRoute();

    if (state.storageMode === 'memory') {
      toast('当前环境无法保存文字，关闭页面后会丢失', 4200);
    }
  }

  init();
})();
