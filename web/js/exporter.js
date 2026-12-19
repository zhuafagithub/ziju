/* 字句 · 生成长图（Canvas 本地绘制，不上传任何内容）
   支持版式模板、对齐、出处、日期位置与显示项自定义、超长自动分页。 */
(function (global) {
  'use strict';

  const T = global.ZijuType;
  const W = 1080;
  const MAX_H = 12000;
  const UI_STACK = "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', sans-serif";
  const BODY_PX = { sm: 32, md: 36, lg: 42 };
  const CLOSERS = '，。！？；：、）》】」』”’…—,.!?;:)]}%';
  const CONT_HEADER_H = 170;
  const FOOTER_VISIBLE_H = 216;
  const FOOTER_HIDDEN_H = 104;
  const FOOTER_SIZE = 25;
  const FOOTER_SMALL = 22;
  const SEAL_BG = '#b23a2a';
  const SEAL_FG = '#fbf6ec';

  /* 与 CSS 模板一一对应的版式参数 */
  const TPL = {
    classic: { padX: 96, top: 120, titleK: 1.62, rule: true },
    center: { padX: 96, top: 140, titleK: 1.58, rule: true },
    quote: { padX: 100, top: 212, titleK: 1.42, rule: false, quote: true },
    letter: { padX: 112, top: 120, titleK: 1.62, rule: true, ruled: true },
    card: { padX: 148, top: 172, titleK: 1.62, rule: true, frame: 46 },
    calendar: { padX: 96, top: 130, titleK: 1.58, rule: true, numeral: true },
    caption: { padX: 110, top: 196, titleK: 1.55, rule: false, bars: 64 }
  };

  function normalizeText(text) {
    return String(text == null ? '' : text).replace(/\r\n?/g, '\n');
  }

  function tokenize(text) {
    const out = [];
    const re = /[A-Za-z0-9\u00C0-\u024F]+(?:['’\-][A-Za-z0-9\u00C0-\u024F]+)*|\s+|[\s\S]/gu;
    let match;
    while ((match = re.exec(text))) out.push(match[0]);
    return out;
  }

  function wrapParagraph(para, ctx, maxWidth, font) {
    if (!para.trim()) return [''];
    ctx.font = font;
    const lines = [];
    let line = '';
    let full = false;
    const flush = () => {
      lines.push(line.replace(/\s+$/, ''));
      line = '';
      full = false;
    };
    for (const token of tokenize(para)) {
      if (/^\s+$/.test(token)) {
        if (line && !full) line += ' ';
        continue;
      }
      let units = [token];
      if (token.length > 1 && ctx.measureText(token).width > maxWidth) units = Array.from(token);
      for (const unit of units) {
        if (full) {
          if (CLOSERS.includes(unit[0])) { line += unit; continue; }
          flush();
        }
        if (!line) {
          line = unit;
          if (ctx.measureText(line).width > maxWidth) full = true;
          continue;
        }
        const candidate = line + unit;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
        } else if (CLOSERS.includes(unit[0])) {
          line = candidate;
          full = true;
        } else {
          flush();
          line = unit;
        }
      }
    }
    if (line.trim()) flush();
    return lines.length ? lines : [''];
  }

  function wrapText(text, ctx, maxWidth, font) {
    const lines = [];
    for (const para of normalizeText(text).split('\n')) {
      if (!para.trim()) { lines.push(''); continue; }
      lines.push(...wrapParagraph(para, ctx, maxWidth, font));
    }
    while (lines.length && lines[0] === '') lines.shift();
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  function countChars(text) {
    return String(text == null ? '' : text).replace(/\s/g, '').length;
  }

  function dateLine(ts, withWeek) {
    const d = new Date(ts || Date.now());
    const week = '日一二三四五六'[d.getDay()];
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日` + (withWeek ? ` · 星期${week}` : '');
  }

  function paintBackground(ctx, theme, width, height) {
    if (theme.bg2) {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, theme.bg);
      gradient.addColorStop(1, theme.bg2);
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = theme.bg;
    }
    ctx.fillRect(0, 0, width, height);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function xFor(align, padX) {
    if (align === 'center') return W / 2;
    if (align === 'right') return W - padX;
    return padX;
  }

  function drawShortRule(ctx, align, x, y, width, height, color) {
    let left = x;
    if (align === 'center') left = W / 2 - width / 2;
    else if (align === 'right') left = W - x - width;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(left), Math.round(y), width, height);
  }

  function drawSeal(ctx, x, y, size) {
    ctx.save();
    ctx.fillStyle = SEAL_BG;
    roundRectPath(ctx, x, y, size, size, size * 0.22);
    ctx.fill();
    ctx.fillStyle = SEAL_FG;
    ctx.font = `600 ${Math.round(size * 0.68)}px ${T.FONTS.serif.stack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('字', x + size / 2, y + size / 2 + size * 0.035);
    ctx.restore();
  }

  function paginate(items, firstHeaderH, footerH) {
    const pages = [];
    let current = [];
    let used = 0;
    let capacity = MAX_H - firstHeaderH - footerH;
    const startPage = () => {
      pages.push(current);
      current = [];
      used = 0;
      capacity = MAX_H - CONT_HEADER_H - footerH;
    };
    for (const item of items) {
      if (item.kind === 'gap' && current.length === 0) continue;
      if (used + item.h <= capacity) {
        current.push(item);
        used += item.h;
        continue;
      }
      if (item.kind === 'gap') continue;
      if (current.length) startPage();
      current.push(item);
      used += item.h;
    }
    if (current.length || !pages.length) pages.push(current);
    for (const page of pages) {
      while (page.length && page[page.length - 1].kind === 'gap') page.pop();
    }
    return pages;
  }

  function renderPages(piece, options) {
    const opts = options || {};
    const limit = Number.isFinite(opts.limit) ? Math.max(1, opts.limit) : Infinity;
    const tplId = T.normTemplate(piece.template);
    const tpl = TPL[tplId] || TPL.classic;
    const align = T.resolveAlign(piece);
    const sourceAlign = T.resolveSourceAlign(piece);
    const theme = T.theme(piece.theme);
    const fontDef = T.font(piece.font);
    const sizeDef = T.size(piece.size);
    const exp = T.normExport(piece.export);
    const bodySize = BODY_PX[sizeDef.id] || 36;
    const titleSize = Math.round(bodySize * tpl.titleK);
    const titleLH = Math.round(titleSize * 1.42);
    const bodyLH = Math.round(bodySize * 2.02);
    const metaSize = 26;
    const metaLH = 38;
    const sourceSize = Math.round(bodySize * 0.86);
    const sourceLH = Math.round(sourceSize * 1.65);
    const padX = tpl.padX;
    const contentW = W - padX * 2;
    const stack = fontDef.stack;
    const titleFont = `600 ${titleSize}px ${stack}`;
    const bodyFont = `400 ${bodySize}px ${stack}`;
    const sourceFont = `400 ${sourceSize}px ${stack}`;
    const metaFont = `400 ${metaSize}px ${UI_STACK}`;

    const measure = document.createElement('canvas').getContext('2d');

    const titleText = exp.showTitle ? normalizeText(piece.title).trim() : '';
    const titleLines = titleText ? wrapText(titleText, measure, contentW, titleFont) : [];
    const bodyText = normalizeText(piece.body);
    const bodyLines = wrapText(bodyText, measure, contentW, bodyFont);
    const sourceDisplay = exp.showSource ? T.sourceText(piece) : '';
    const sourceLines = sourceDisplay ? wrapText(sourceDisplay, measure, contentW, sourceFont) : [];
    const wordCount = countChars(bodyText);

    /* 首页标题区 */
    let y = tpl.top;
    if (titleLines.length) {
      y += titleLines.length * titleLH;
      y += 24;
      if (tpl.rule) y += 2 + 42;
    }
    const firstHeaderH = y + 26;

    /* 正文 / 出处的排版项 */
    const items = [];
    for (const line of bodyLines) items.push({ kind: 'body', text: line, h: bodyLH });
    if (sourceLines.length) {
      items.push({ kind: 'gap', h: Math.round(bodySize * 1.35) });
      for (const line of sourceLines) items.push({ kind: 'source', text: line, h: sourceLH });
    }

    const footerVisible = !!(exp.showDate || exp.showCount || exp.showBrand);
    const footerH = footerVisible ? FOOTER_VISIBLE_H : FOOTER_HIDDEN_H;
    const pageItems = paginate(items, firstHeaderH, footerH);
    const totalPages = pageItems.length;
    const dateText = dateLine(piece.createdAt, true);
    const countText = `共 ${wordCount} 字`;

    const result = [];
    for (let index = 0; index < totalPages && index < limit; index++) {
      const slice = pageItems[index];
      const startH = index === 0 ? firstHeaderH : CONT_HEADER_H;
      const usedH = slice.reduce((sum, item) => sum + item.h, 0);
      const height = startH + usedH + footerH;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      paintBackground(ctx, theme, W, height);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      /* ---------- 底层装饰 ---------- */
      if (tpl.frame) {
        ctx.save();
        ctx.strokeStyle = theme.line;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2;
        roundRectPath(ctx, tpl.frame, tpl.frame, W - tpl.frame * 2, height - tpl.frame * 2, 26);
        ctx.stroke();
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1;
        roundRectPath(ctx, tpl.frame + 10, tpl.frame + 10, W - (tpl.frame + 10) * 2, height - (tpl.frame + 10) * 2, 18);
        ctx.stroke();
        ctx.restore();
      }
      if (tpl.bars) {
        ctx.save();
        ctx.globalAlpha = 0.94;
        ctx.fillStyle = theme.text;
        ctx.fillRect(0, 0, W, tpl.bars);
        ctx.fillRect(0, height - tpl.bars, W, tpl.bars);
        ctx.restore();
      }
      if (index === 0 && tpl.quote) {
        ctx.save();
        ctx.fillStyle = theme.line;
        ctx.globalAlpha = 0.95;
        ctx.font = `600 ${Math.round(bodySize * 4.3)}px ${stack}`;
        ctx.textAlign = 'left';
        ctx.fillText('“', padX - 8, 30);
        ctx.restore();
      }
      if (index === 0 && tpl.numeral) {
        ctx.save();
        ctx.fillStyle = theme.muted;
        ctx.globalAlpha = 0.16;
        ctx.font = `600 ${Math.round(bodySize * 5.4)}px ${stack}`;
        ctx.textAlign = 'right';
        ctx.fillText(T.dayNumber(piece.createdAt), W - padX + 12, 16);
        ctx.restore();
      }
      if (tpl.ruled) {
        ctx.save();
        ctx.fillStyle = theme.line;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(padX - 34, startH - 14, 2, usedH + 30);
        let ry = startH;
        for (const item of slice) {
          if (item.kind !== 'gap') {
            ctx.globalAlpha = 0.55;
            ctx.fillRect(padX - 4, ry + item.h - 14, contentW + 8, 2);
          }
          ry += item.h;
        }
        ctx.restore();
      }

      /* ---------- 页眉 ---------- */
      ctx.fillStyle = theme.text;
      if (index === 0) {
        let ty = tpl.top;
        if (titleLines.length) {
          ctx.font = titleFont;
          ctx.textAlign = align;
          const tx = xFor(align, padX);
          for (const line of titleLines) {
            ctx.fillText(line, tx, ty);
            ty += titleLH;
          }
          ty += 24;
          if (tpl.rule) {
            drawShortRule(ctx, align, padX, ty, 64, 2, theme.line);
          }
        }
      } else {
        ctx.save();
        ctx.font = metaFont;
        ctx.fillStyle = theme.muted;
        ctx.textAlign = align;
        ctx.fillText('（续）', xFor(align, padX), 104);
        ctx.restore();
      }

      /* ---------- 正文 / 出处 ---------- */
      let by = startH;
      for (const item of slice) {
        if (item.kind === 'body') {
          ctx.font = bodyFont;
          ctx.fillStyle = theme.text;
          ctx.textAlign = align;
          ctx.fillText(item.text, xFor(align, padX), by);
        } else if (item.kind === 'source') {
          ctx.font = sourceFont;
          ctx.fillStyle = theme.muted;
          ctx.textAlign = sourceAlign;
          ctx.fillText(item.text, xFor(sourceAlign, padX), by);
        }
        by += item.h;
      }

      /* ---------- 页脚（日期在左下角或右下角） ---------- */
      if (footerVisible) {
        const dividerY = by + 74;
        drawShortRule(ctx, align, padX, dividerY, 64, 2, theme.line);
        const footerY = dividerY + 32;
        ctx.font = `400 ${FOOTER_SIZE}px ${UI_STACK}`;
        ctx.fillStyle = theme.muted;
        let leftText = '';
        let rightText = '';
        if (exp.datePos === 'left') {
          if (exp.showDate) leftText = dateText;
          if (exp.showCount) rightText = countText;
        } else {
          if (exp.showCount) leftText = countText;
          if (exp.showDate) rightText = dateText;
        }
        if (leftText) {
          ctx.textAlign = 'left';
          ctx.fillText(leftText, padX, footerY);
        }
        if (rightText) {
          ctx.textAlign = 'right';
          ctx.fillText(rightText, W - padX, footerY);
        }
        const pageSuffix = totalPages > 1 ? `${index + 1} / ${totalPages}` : '';
        const centerText = exp.showBrand
          ? ('字句' + (pageSuffix ? ` · ${pageSuffix}` : ''))
          : pageSuffix;
        if (centerText) {
          ctx.save();
          ctx.font = `400 ${FOOTER_SMALL}px ${UI_STACK}`;
          const textW = ctx.measureText(centerText).width;
          const sealSize = exp.showBrand ? 24 : 0;
          const sealGap = exp.showBrand ? 8 : 0;
          const totalW = textW + sealSize + sealGap;
          let cx = W / 2 - totalW / 2;
          if (exp.showBrand) {
            drawSeal(ctx, cx, footerY + 1, sealSize);
            cx += sealSize + sealGap;
          }
          ctx.fillStyle = theme.muted;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(centerText, cx, footerY + 1);
          ctx.restore();
        }
      }

      canvas.dataset.page = String(index + 1);
      canvas.dataset.pages = String(totalPages);
      result.push(canvas);
    }
    return result;
  }

  global.ZijuExporter = {
    renderPages,
    countChars,
    normalizeText,
    dateLine,
    wrapText,
    MAX_H,
    W
  };
})(window);
