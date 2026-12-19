/* 字句 · 纸色、字体、字号、版式、分类定义（界面与图片导出共用） */
(function (global) {
  'use strict';

  const THEMES = {
    paper: {
      id: 'paper', name: '素纸',
      bg: '#fbf8f1', text: '#2b2620', muted: '#7e7360', line: '#e7dfd0'
    },
    ink: {
      id: 'ink', name: '墨夜',
      bg: '#15161a', text: '#efe9dd', muted: '#a6a093', line: '#2d2f37'
    },
    celadon: {
      id: 'celadon', name: '青笺',
      bg: '#e9f0e8', text: '#233229', muted: '#5f7468', line: '#d2dfd3'
    },
    dusk: {
      id: 'dusk', name: '暮色',
      bg: '#f3e8e2', bg2: '#e7e3ee', text: '#3a2e33', muted: '#806d74', line: '#e3d6d8'
    }
  };

  const FONTS = {
    serif: {
      id: 'serif', name: '宋体', sample: '字',
      stack: "'Songti SC', 'Noto Serif SC', 'Source Han Serif SC', 'STSong', 'SimSun', serif"
    },
    sans: {
      id: 'sans', name: '黑体', sample: '字',
      stack: "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
    },
    kai: {
      id: 'kai', name: '楷体', sample: '字',
      stack: "'Kaiti SC', 'KaiTi', 'STKaiti', '楷体', 'BiauKai', serif"
    },
    fangsong: {
      id: 'fangsong', name: '仿宋', sample: '字',
      stack: "'FangSong', 'STFangsong', 'FangSong_GB2312', '仿宋', serif"
    }
  };

  const SIZES = {
    sm: { id: 'sm', name: '小', px: 16 },
    md: { id: 'md', name: '中', px: 18 },
    lg: { id: 'lg', name: '大', px: 21 }
  };

  /* 版式：决定标题 / 正文 / 出处 / 日期的位置与装饰，纸色 / 字体 / 字号仍可自由搭配 */
  const TEMPLATES = {
    classic: { id: 'classic', name: '素笺', align: 'left', hint: '经典左对齐，标题下一条细线' },
    center: { id: 'center', name: '居中', align: 'center', hint: '整体居中，适合短句、语录' },
    quote: { id: 'quote', name: '引语', align: 'left', hint: '大引号装饰，适合摘抄' },
    letter: { id: 'letter', name: '信笺', align: 'left', hint: '横格信纸与页边线' },
    card: { id: 'card', name: '卡片', align: 'left', hint: '双线内框卡片' },
    calendar: { id: 'calendar', name: '日历', align: 'left', hint: '日期数字水印' },
    caption: { id: 'caption', name: '字幕', align: 'center', hint: '上下黑边，居中字幕' }
  };

  const ALIGNS = {
    auto: { id: 'auto', name: '自动' },
    left: { id: 'left', name: '左' },
    center: { id: 'center', name: '中' },
    right: { id: 'right', name: '右' }
  };

  const CATEGORIES = [
    { id: 'prose', name: '文字' },
    { id: 'sayings', name: '语录' },
    { id: 'lyric', name: '歌词' },
    { id: 'movie', name: '电影' },
    { id: 'poem', name: '诗' }
  ];
  let customCategories = [];

  const EXPORT_DEFAULTS = {
    datePos: 'left',
    showTitle: true,
    showSource: true,
    showDate: true,
    showCount: true,
    showBrand: true
  };

  function normTheme(id) { return THEMES[id] ? id : 'paper'; }
  function normFont(id) { return FONTS[id] ? id : 'serif'; }
  function normSize(id) { return SIZES[id] ? id : 'md'; }
  function normTemplate(id) { return TEMPLATES[id] ? id : 'classic'; }
  function normAlign(id) { return ALIGNS[id] ? id : 'auto'; }
  function setCustomCategories(list) {
    const seenIds = new Set(CATEGORIES.map((item) => item.id));
    const seenNames = new Set(CATEGORIES.map((item) => item.name));
    const next = [];
    if (Array.isArray(list)) {
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        const name = typeof item.name === 'string' ? item.name.trim().slice(0, 16) : '';
        if (!id || !name || seenIds.has(id) || seenNames.has(name)) continue;
        seenIds.add(id);
        seenNames.add(name);
        next.push({ id, name });
      }
    }
    customCategories = next;
  }
  function customCategoryList() { return customCategories.map((item) => ({ ...item })); }
  function allCategories() { return CATEGORIES.concat(customCategories); }
  function normCategory(id) {
    if (allCategories().some((item) => item.id === id)) return id;
    const byName = allCategories().find((item) => item.name === id);
    return byName ? byName.id : 'prose';
  }
  function normExport(raw) {
    const e = raw && typeof raw === 'object' ? raw : {};
    return {
      datePos: e.datePos === 'right' ? 'right' : 'left',
      showTitle: e.showTitle !== false,
      showSource: e.showSource !== false,
      showDate: e.showDate !== false,
      showCount: e.showCount !== false,
      showBrand: e.showBrand !== false
    };
  }

  function resolveAlign(piece) {
    const align = piece && piece.align;
    if (align === 'left' || align === 'center' || align === 'right') return align;
    return TEMPLATES[normTemplate(piece && piece.template)].align;
  }
  function resolveSourceAlign(piece) {
    const align = resolveAlign(piece);
    return align === 'left' ? 'right' : align;
  }
  function sourceText(piece) {
    const src = String((piece && piece.source) || '').trim();
    if (!src) return '';
    return resolveSourceAlign(piece) === 'center' ? `— ${src} —` : `— ${src}`;
  }
  function categoryName(id) {
    const found = allCategories().find((item) => item.id === normCategory(id));
    return found ? found.name : '文字';
  }
  function dayNumber(createdAt) {
    const d = new Date(createdAt || Date.now());
    return String(d.getDate());
  }
  function template(id) { return TEMPLATES[normTemplate(id)]; }
  function align(id) { return ALIGNS[normAlign(id)]; }
  function category(id) { return allCategories().find((item) => item.id === normCategory(id)); }

  function backgroundCss(theme) {
    return theme.bg2
      ? `linear-gradient(160deg, ${theme.bg} 0%, ${theme.bg2} 100%)`
      : theme.bg;
  }

  function paperCssVars(piece) {
    const t = THEMES[normTheme(piece && piece.theme)];
    const f = FONTS[normFont(piece && piece.font)];
    const s = SIZES[normSize(piece && piece.size)];
    return [
      `--p-bg:${backgroundCss(t)}`,
      `--p-bg-solid:${t.bg2 || t.bg}`,
      `--p-text:${t.text}`,
      `--p-muted:${t.muted}`,
      `--p-line:${t.line}`,
      `--p-font:${f.stack}`,
      `--p-size:${s.px}px`,
      `--p-day:"${dayNumber(piece && piece.createdAt)}"`
    ].join(';');
  }

  function applyPaperVars(el, piece) {
    if (!el) return;
    const t = THEMES[normTheme(piece && piece.theme)];
    const f = FONTS[normFont(piece && piece.font)];
    const s = SIZES[normSize(piece && piece.size)];
    el.style.setProperty('--p-bg', backgroundCss(t));
    el.style.setProperty('--p-bg-solid', t.bg2 || t.bg);
    el.style.setProperty('--p-text', t.text);
    el.style.setProperty('--p-muted', t.muted);
    el.style.setProperty('--p-line', t.line);
    el.style.setProperty('--p-font', f.stack);
    el.style.setProperty('--p-size', s.px + 'px');
    el.style.setProperty('--p-day', `"${dayNumber(piece && piece.createdAt)}"`);
  }

  function applyPaper(el, piece) {
    if (!el) return;
    applyPaperVars(el, piece);
    for (const cls of Array.from(el.classList)) {
      if (cls.startsWith('tpl-') || cls.startsWith('align-') || cls.startsWith('src-')) el.classList.remove(cls);
    }
    el.classList.add(
      'tpl-' + normTemplate(piece && piece.template),
      'align-' + resolveAlign(piece),
      'src-' + resolveSourceAlign(piece)
    );
  }

  function paperClass(piece) {
    return `paper tpl-${normTemplate(piece && piece.template)} align-${resolveAlign(piece)} src-${resolveSourceAlign(piece)}`;
  }

  function theme(id) { return THEMES[normTheme(id)]; }
  function font(id) { return FONTS[normFont(id)]; }
  function size(id) { return SIZES[normSize(id)]; }

  global.ZijuType = {
    THEMES, FONTS, SIZES, TEMPLATES, ALIGNS, CATEGORIES, EXPORT_DEFAULTS,
    setCustomCategories, customCategories: customCategoryList, allCategories,
    normTheme, normFont, normSize, normTemplate, normAlign, normCategory, normExport,
    resolveAlign, resolveSourceAlign, sourceText, categoryName, dayNumber,
    theme, font, size, template, align, category,
    backgroundCss, paperCssVars, applyPaperVars, applyPaper, paperClass
  };
})(window);
