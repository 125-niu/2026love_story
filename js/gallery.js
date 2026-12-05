// ============================================================
// 照片墙 · 弧形图像长廊（Circular Gallery）
// 交互参考 ReactBits 的 Circular Gallery 组件：
//   弧形排列 · 拖拽 / 滚轮 / 方向键 · 吸附居中 · 点击放大 ·
//   边缘渐隐 · 卡片投影 · 高亮环
// 用 canvas 2D 重写，零依赖，静态托管即可用。
// ============================================================
let _wallCancel = null;

window.PhotoWall = function (canvas, photos, opts) {
  opts = opts || {};
  // onDelete(index, item)：放大后点删除按钮时回调，由调用方更新数据并重建墙
  const onDelete = typeof opts.onDelete === 'function' ? opts.onDelete : null;
  if (_wallCancel) { try { _wallCancel(); } catch (e) { } _wallCancel = null; }

  const ctx = canvas.getContext('2d');
  const real = (photos || []).filter(p => p && p.file);

  // 没照片时铺一排占位卡，画面不空
  const items = real.length ? real.slice() : Array.from({ length: 8 }, (_, i) => ({
    file: window.makePlaceholder ? window.makePlaceholder(i, '我们的照片') : '',
    caption: '', date: '', _ph: true
  }));

  /* ---------------- 可调参数 ---------------- */
  const CFG = {
    bend: 2.6,          // 弧的深度，越大越弯
    itemSize: 0.92,     // 卡片高度（基准是画布高度的 0.6）
    itemAspect: 0.78,   // 卡片 宽 / 高
    gap: 0.24,          // 卡片间距（相对卡片宽度）
    scrollSpeed: 2,     // 拖拽灵敏度
    ease: 0.09,         // 跟随缓动
    fadeEdges: 0.1,     // 两侧渐隐宽度（相对画布宽度）
    radius: 0.05,       // 圆角（相对卡片短边）
    shadow: 0.3
  };
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  const SERIF = '"Songti SC", "Source Han Serif SC", "Noto Serif SC", STSong, Georgia, serif';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = v => v * v * (3 - 2 * v);
  const wrap = (v, n) => ((v % n) + n) % n;

  const state = {
    scroll: 0, target: 0, velocity0: 0,
    open: 0, openTarget: 0,
    active: 0, intro: 0,
    hovered: null, hover: new Map(),
    drag: null, ring: 0, keyboard: false
  };

  let w = 1, h = 1, cx = 0, cy = 0, stopped = false, raf = 0, last = 0;
  let visible = true;
  let metrics = { w: 1, h: 1, spacing: 1 };
  let cards = [];
  let openFrame = { w: 1, h: 1, y: 0 };
  let closeHit = null;
  let deleteHit = null;

  /* ---------------- 图片 ---------------- */
  const entries = items.map((p, i) => {
    const e = { img: null, ready: 0, aspect: 0.78, loaded: false };
    const img = new Image();
    img.onload = () => {
      e.loaded = true;
      e.aspect = (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1);
      e.img = img;
      e.ready = 1;
    };
    img.onerror = () => {
      // 加载失败就退回占位图，保证墙上不会出现空洞
      if (window.makePlaceholder && !p._ph) {
        const ph = new Image();
        ph.onload = () => { e.loaded = true; e.aspect = 0.75; e.img = ph; e.ready = 1; };
        ph.src = window.makePlaceholder(i, p.caption);
      }
    };
    img.src = p.file;
    return e;
  });

  /* ---------------- 尺寸 ---------------- */
  function measure() {
    const ch = 0.6 * h * CFG.itemSize;
    const cw = ch * CFG.itemAspect;
    const scale = Math.min(1, (w * 0.82) / Math.max(cw, 1));
    metrics = { w: cw * scale, h: ch * scale, spacing: cw * scale * (1 + CFG.gap) };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nw = Math.max(1, Math.round(rect.width));
    const nh = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(nw * dpr);
    canvas.height = Math.round(nh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    w = nw; h = nh; cx = w / 2; cy = h / 2;
    const before = metrics.spacing;
    measure();
    // 宽度变化时按比例换算滚动位置，避免跳位
    if (before > 1 && metrics.spacing > 1 && metrics.spacing !== before) {
      const k = metrics.spacing / before;
      state.scroll *= k; state.target *= k;
    }
    layout();
    paint();
  }

  /* ---------------- 弧形几何 ---------------- */
  // 与 ReactBits 的 Circular Gallery 一致：中心最高、两侧顺着弧线下沉并带倾斜
  // （ReactBits 用 y 向上的坐标，这里 canvas 是 y 向下，所以弧高取正、角度取正）
  function arcOf(x) {
    const depth = (CFG.bend * h) / 16.57;
    if (!depth) return { dy: 0, angle: 0 };
    const half = Math.max(w, h * 1.9) / 2;
    const R = (half * half + depth * depth) / (2 * depth);
    const reach = Math.min(Math.abs(x), half, R * 0.999);
    const arc = R - Math.sqrt(Math.max(0, R * R - reach * reach));
    const ang = Math.asin(Math.min(1, reach / Math.max(R, 1)));
    return { dy: arc, angle: Math.sign(x) * ang };
  }

  const captionSize = () => clamp(h * 0.045, 15, 22);

  function frameFor(item, entry) {
    const margin = Math.max(18, Math.min(w, h) * 0.06);
    const aspect = entry && entry.aspect ? entry.aspect : (metrics.w / Math.max(metrics.h, 1));
    const capSpace = captionSize() * (item.date ? 2.9 : 2.1);
    const ow = Math.max(1, Math.min(w - margin * 2, (h - margin * 2 - capSpace) * aspect));
    return { w: ow, h: ow / Math.max(aspect, 0.05), y: capSpace / 2 };
  }

  /* ---------------- 布局 ---------------- */
  function layout() {
    const count = items.length;
    if (!count) { cards = []; return; }
    const spacing = Math.max(metrics.spacing, 1);
    const introEase = 1 - Math.pow(1 - state.intro, 3);
    const scroll = state.scroll - (1 - introEase) * spacing * 1.2;

    const actIdx = wrap(state.active, count);
    openFrame = frameFor(items[actIdx], entries[actIdx]);
    const spread = Math.max(0, openFrame.w / 2 - metrics.w / 2);
    const activeX = state.active * spacing - scroll;

    const first = Math.floor((scroll - w / 2 - spacing * 2) / spacing);
    const lastSlot = Math.ceil((scroll + w / 2 + spacing * 2) / spacing);
    const next = [];

    for (let slot = first; slot <= lastSlot; slot++) {
      const idx = wrap(slot, count);
      const item = items[idx];
      const focus = slot === state.active ? ease(clamp(state.open, 0, 1)) : 0;

      let x = slot * spacing - scroll;
      const dir = Math.sign(x - activeX) || 1;
      x += dir * state.open * (1 - focus) * spread;

      const arc = arcOf(x);
      const hoverV = state.hover.get(slot) || 0;
      const lift = 1 + hoverV * 0.04 * (1 - focus);
      const order = Math.abs(x) / spacing;
      const shown = ease(clamp(state.intro * 2.2 - order * 0.22, 0, 1));

      const cw = mix(metrics.w, openFrame.w, focus) * lift;
      const chh = mix(metrics.h, openFrame.h, focus) * lift;

      // 两侧渐隐
      const edgeW = Math.max(1, w * CFG.fadeEdges);
      const fade = clamp((w / 2 - Math.abs(x)) / edgeW, 0, 1);
      const edge = ease(fade);

      next.push({
        slot, idx, item, entry: entries[idx],
        x: mix(x, 0, focus),
        // 入场只做轻微上浮与缩放，不改透明度，保证首帧就一定画出来
        y: mix(arc.dy, openFrame.y, focus) + (1 - shown) * metrics.h * 0.14,
        angle: arc.angle * (1 - focus),
        w: cw * (0.94 + 0.06 * shown), h: chh * (0.94 + 0.06 * shown),
        alpha: mix(1, 0.1, state.open * (1 - focus)) * mix(edge, 1, focus),
        dim: state.open * (1 - focus) * 0.45,
        focus,
        ring: slot === state.active ? state.ring : 0
      });
    }

    // 先画远处的、再画中心的
    next.sort((a, b) => a.focus - b.focus || Math.abs(b.x) - Math.abs(a.x));
    cards = next;
  }

  /* ---------------- 绘制 ---------------- */
  function roundRect(x, y, ww, hh, r) {
    const rr = Math.max(0, Math.min(r, ww / 2, hh / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + ww, y, x + ww, y + hh, rr);
    ctx.arcTo(x + ww, y + hh, x, y + hh, rr);
    ctx.arcTo(x, y + hh, x, y, rr);
    ctx.arcTo(x, y, x + ww, y, rr);
    ctx.closePath();
  }

  function drawCover(img, aspect, x, y, ww, hh) {
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const s = Math.max(ww / iw, hh / ih);
    const dw = iw * s, dh = ih * s;
    try { ctx.drawImage(img, x + (ww - dw) / 2, y + (hh - dh) / 2, dw, dh); } catch (e) { }
  }

  function drawCard(card) {
    if (!(card.alpha > 0.01)) return;
    const cw = card.w, chh = card.h;
    const r = CFG.radius * Math.min(metrics.w, metrics.h);

    ctx.save();
    ctx.translate(cx + card.x, cy + card.y);
    ctx.rotate(card.angle);
    ctx.globalAlpha = clamp(card.alpha, 0, 1);

    // 投影：先铺一层带阴影的纸片
    if (CFG.shadow > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(96,80,56,.30)';
      ctx.shadowBlur = Math.max(10, chh * 0.09);
      ctx.shadowOffsetY = Math.max(5, chh * 0.045);
      roundRect(-cw / 2, -chh / 2, cw, chh, r);
      ctx.fillStyle = '#fffdf8';
      ctx.fill();
      ctx.restore();
    }

    // 图片（等比裁剪填满）
    ctx.save();
    roundRect(-cw / 2, -chh / 2, cw, chh, r);
    ctx.clip();
    const e = card.entry;
    if (e && e.loaded && e.img) {
      drawCover(e.img, e.aspect, -cw / 2, -chh / 2, cw, chh);
    } else {
      ctx.fillStyle = 'rgba(232,227,215,.9)';
      ctx.fillRect(-cw / 2, -chh / 2, cw, chh);
    }
    if (card.dim > 0.002) {
      ctx.fillStyle = 'rgba(28,38,54,' + card.dim.toFixed(3) + ')';
      ctx.fillRect(-cw / 2, -chh / 2, cw, chh);
    }
    ctx.restore();

    // 描边 / 高亮环
    roundRect(-cw / 2, -chh / 2, cw, chh, r);
    if (card.ring > 0.01) {
      ctx.strokeStyle = 'rgba(161,125,62,' + (0.85 * card.ring).toFixed(3) + ')';
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,.62)';
      ctx.lineWidth = 1;
    }
    ctx.stroke();

    // 卡片下方的说明（打开时隐去）
    const labelA = (1 - clamp(state.open, 0, 1)) * clamp(card.alpha, 0, 1);
    if (labelA > 0.02 && card.item.caption) {
      const size = Math.max(11, metrics.h * 0.072);
      ctx.save();
      ctx.globalAlpha = labelA;
      ctx.font = '500 ' + size.toFixed(1) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#4e5a6b';
      ctx.fillText(String(card.item.caption), 0, chh / 2 + size * 0.62, cw * 1.06);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawOpenCaption() {
    const a = ease(clamp((state.open - 0.45) / 0.55, 0, 1));
    if (!(a > 0.01)) return;
    const idx = wrap(state.active, items.length);
    const item = items[idx];
    const size = captionSize();
    const baseY = cy + openFrame.y + openFrame.h / 2 + size * 0.9;

    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let y = baseY;
    if (item.caption) {
      ctx.font = '600 ' + size.toFixed(1) + 'px ' + SERIF;
      ctx.fillStyle = '#1b2330';
      ctx.fillText(String(item.caption), cx, y, w * 0.86);
      y += size * 1.5;
    }
    if (item.date) {
      ctx.font = '400 ' + (size * 0.72).toFixed(1) + 'px ' + FONT;
      ctx.fillStyle = '#a17d3e';
      ctx.fillText(fmtDate(item.date), cx, y, w * 0.86);
    }
    ctx.restore();
  }

  // 右上角两个圆按钮：关闭（×）和删除（垃圾桶）。只有放大时才出现。
  function drawOpenButtons() {
    const a = clamp((state.open - 0.5) / 0.5, 0, 1);
    if (!(a > 0.01)) { closeHit = null; deleteHit = null; return; }
    const s = 32, gap = 10, right = 20, top = 18;

    // 关闭按钮
    const cxBtn = w - right - s, cyBtn = top;
    closeHit = { x: cxBtn, y: cyBtn, s };
    ctx.save();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(cxBtn + s / 2, cyBtn + s / 2, s / 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,253,248,.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(124,104,74,.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = '#4e5a6b';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const p = s * 0.3;
    ctx.beginPath();
    ctx.moveTo(cxBtn + p, cyBtn + p);
    ctx.lineTo(cxBtn + s - p, cyBtn + s - p);
    ctx.moveTo(cxBtn + s - p, cyBtn + p);
    ctx.lineTo(cxBtn + p, cyBtn + s - p);
    ctx.stroke();
    ctx.restore();

    // 删除按钮（没有回调时不显示，比如占位卡）
    if (!onDelete || (items[wrap(state.active, items.length)] || {})._ph) {
      deleteHit = null;
      return;
    }
    const dx = cxBtn - gap - s, dy = top;
    deleteHit = { x: dx, y: dy, s };
    ctx.save();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(dx + s / 2, dy + s / 2, s / 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,250,248,.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(162,84,63,.42)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 垃圾桶图标：盖子 + 桶身 + 两条竖线
    ctx.strokeStyle = '#a2543f';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    const m = s * 0.28, n = s - m;
    ctx.beginPath();
    ctx.moveTo(dx + m, dy + m + 2);
    ctx.lineTo(dx + n, dy + m + 2);           // 盖
    ctx.moveTo(dx + s / 2, dy + m - 2);
    ctx.lineTo(dx + s / 2, dy + m + 2);       // 提手
    ctx.moveTo(dx + m + 2, dy + m + 4);
    ctx.lineTo(dx + m + 4, dy + n - 1);
    ctx.lineTo(dx + n - 4, dy + n - 1);
    ctx.lineTo(dx + n - 2, dy + m + 4);       // 桶身
    ctx.moveTo(dx + s / 2 - 3, dy + m + 7);
    ctx.lineTo(dx + s / 2 - 3, dy + n - 4);
    ctx.moveTo(dx + s / 2 + 3, dy + m + 7);
    ctx.lineTo(dx + s / 2 + 3, dy + n - 4);   // 两条纹
    ctx.stroke();
    ctx.restore();
  }

  function paint() {
    ctx.clearRect(0, 0, w, h);
    for (const c of cards) drawCard(c);
    drawOpenCaption();
    drawOpenButtons();
    // 调试快照（无头验证用）
    window.__wall = {
      items: items.length, real: real.length,
      active: state.active, open: +state.open.toFixed(3),
      spacing: +metrics.spacing.toFixed(1),
      cardW: +metrics.w.toFixed(1), cardH: +metrics.h.toFixed(1),
      hasDelete: !!onDelete,
      closeHit: closeHit, deleteHit: deleteHit,
      cw: +w.toFixed(1), ch: +h.toFixed(1),
      cards: cards.map(c => ({
        idx: c.idx, x: +c.x.toFixed(1), y: +c.y.toFixed(1),
        w: +c.w.toFixed(1), h: +c.h.toFixed(1),
        a: +c.alpha.toFixed(3), angle: +c.angle.toFixed(3), focus: +c.focus.toFixed(2)
      }))
    };
  }

  function fmtDate(v) {
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v || '');
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  }

  /* ---------------- 动画 ---------------- */
  function frame(now) {
    raf = 0;
    if (stopped) return;
    if (typeof now !== 'number' || !isFinite(now)) now = performance.now ? performance.now() : Date.now();
    if (!last) last = now;
    const rawDt = now - last;
    const dt = (rawDt > 0 && rawDt < 200) ? rawDt : 16;
    last = now;

    if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / 1100);

    const follow = 1 - Math.pow(1 - CFG.ease, dt / 16);
    state.scroll += (state.target - state.scroll) * follow;
    if (Math.abs(state.target - state.scroll) < 0.4) state.scroll = state.target;

    const of = 1 - Math.exp(-dt / 140);
    state.open += (state.openTarget - state.open) * of;
    if (Math.abs(state.open - state.openTarget) < 0.002) state.open = state.openTarget;

    const ringGoal = state.keyboard ? 1 : 0;
    state.ring += (ringGoal - state.ring) * (1 - Math.exp(-dt / 110));

    state.hover.forEach((v, slot) => {
      const goal = slot === state.hovered ? 1 : 0;
      const nv = v + (goal - v) * (1 - Math.exp(-dt / 120));
      if (Math.abs(goal - nv) < 0.002) {
        if (goal === 0) state.hover.delete(slot); else state.hover.set(slot, 1);
      } else {
        state.hover.set(slot, nv);
      }
    });

    if (!state.drag) {
      const slot = Math.round(state.scroll / Math.max(metrics.spacing, 1));
      if (slot !== state.active) state.active = slot;
    }

    layout();
    paint();
    ticks++;
    wake();
  }

  // rAF 在某些环境下不推进（无头浏览器 / 后台标签页），用定时器兜底驱动
  let ticks = 0, timer = 0, rafBeat = -1;
  function wake() {
    if (stopped || !visible) return;
    if (!raf) raf = requestAnimationFrame(frame);
    if (!timer) {
      timer = setInterval(() => {
        if (stopped || !visible) return;
        if (ticks === rafBeat) frame(performance.now ? performance.now() : Date.now());
        rafBeat = ticks;
      }, 32);
    }
  }
  function sleep() {
    if (timer) { clearInterval(timer); timer = 0; }
  }

  /* ---------------- 交互 ---------------- */
  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function nearest() {
    return Math.round(state.target / Math.max(metrics.spacing, 1));
  }

  function setSlot(slot, announce) {
    state.target = slot * metrics.spacing;
    if (slot !== state.active) {
      state.active = slot;
      if (announce !== false) state.keyboard = true;
    }
    wake();
  }

  function close() { state.openTarget = 0; wake(); }

  function hit(p) {
    for (let i = cards.length - 1; i >= 0; i--) {
      const c = cards[i];
      if (c.alpha < 0.05) continue;
      const dx = p.x - (cx + c.x);
      const dy = p.y - (cy + c.y);
      const co = Math.cos(-c.angle), si = Math.sin(-c.angle);
      const lx = co * dx - si * dy;
      const ly = si * dx + co * dy;
      if (Math.abs(lx) <= c.w / 2 && Math.abs(ly) <= c.h / 2) return c;
    }
    return null;
  }

  function snapNow() {
    const s = nearest();
    state.active = s;
    state.target = s * metrics.spacing;
  }

  function onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const p = localPoint(e);
    if (closeHit && p.x >= closeHit.x && p.x <= closeHit.x + closeHit.s &&
      p.y >= closeHit.y && p.y <= closeHit.y + closeHit.s) {
      close();
      return;
    }
    if (deleteHit && p.x >= deleteHit.x && p.x <= deleteHit.x + deleteHit.s &&
      p.y >= deleteHit.y && p.y <= deleteHit.y + deleteHit.s) {
      const idx = wrap(state.active, items.length);
      if (onDelete) onDelete(idx, items[idx]);
      close();
      return;
    }
    state.drag = {
      id: e.pointerId, x0: e.clientX, y0: e.clientY,
      start: state.target, moved: false, p: localPoint(e)
    };
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    const d = state.drag;
    if (d && d.id === e.pointerId) {
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      if (!d.moved && Math.hypot(dx, dy) > 6) {
        d.moved = true;
        canvas.style.cursor = 'grabbing';
      }
      if (d.moved) {
        state.target = d.start - dx * (CFG.scrollSpeed / 2);
        state.active = Math.round(state.target / Math.max(metrics.spacing, 1));
        if (e.cancelable) e.preventDefault();
        wake();
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const p = localPoint(e);
      // 放大状态：悬停在按钮上显示手型
      const onBtn = [closeHit, deleteHit].some(b => b &&
        p.x >= b.x && p.x <= b.x + b.s && p.y >= b.y && p.y <= b.y + b.s);
      if (onBtn) { canvas.style.cursor = 'pointer'; return; }
      const c = hit(p);
      const slot = c ? c.slot : null;
      if (slot !== state.hovered) {
        state.hovered = slot;
        if (slot !== null && !state.hover.has(slot)) state.hover.set(slot, 0);
        canvas.style.cursor = slot !== null ? 'zoom-in' : 'grab';
        wake();
      }
    }
  }

  function onUp(e) {
    const d = state.drag;
    if (!d || d.id !== e.pointerId) return;
    state.drag = null;
    canvas.style.cursor = 'grab';
    if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    if (d.moved) {
      snapNow();
      wake();
      return;
    }
    const c = hit(d.p);
    if (!c) { if (state.open > 0.5) close(); return; }
    setSlot(c.slot);
    state.openTarget = 1;
    state.hovered = null;
    wake();
  }

  function onLeave() {
    state.hovered = null;
    canvas.style.cursor = 'grab';
    wake();
  }

  function onWheel(e) {
    if (state.open > 0.5) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!delta) return;
    e.preventDefault();
    state.target += delta * unit * (CFG.scrollSpeed / 2) * 0.5;
    state.active = Math.round(state.target / Math.max(metrics.spacing, 1));
    clearTimeout(onWheel._t);
    onWheel._t = setTimeout(snapNow, 140);
    wake();
  }

  function onKey(e) {
    if (e.key === 'Escape' && state.open > 0.5) { close(); return; }
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 })[e.key];
    if (!step) return;
    e.preventDefault();
    state.keyboard = true;
    setSlot(nearest() + step);
    state.openTarget = 0;
  }

  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'pan-y';
  if (canvas.addEventListener) {
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
  }
  const keyTarget = canvas.tabIndex >= 0 ? canvas : window;
  if (keyTarget && keyTarget.addEventListener) keyTarget.addEventListener('keydown', onKey);
  window.addEventListener('resize', resize);
  const ro = window.ResizeObserver ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(canvas);

  const cancel = function () {
    stopped = true;
    sleep();
    if (raf) cancelAnimationFrame(raf);
    if (canvas.removeEventListener) {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
    }
    if (keyTarget && keyTarget.removeEventListener) keyTarget.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    if (ro) ro.disconnect();
  };
  _wallCancel = cancel;

  resize();
  // 首帧同步画出来，避免白屏；随后交给 rAF
  try {
    layout();
    paint();
  } catch (e) {
    if (typeof window !== 'undefined') window.__wallErr = String((e && e.stack) || e);
  }
  wake();
  return cancel;
};
