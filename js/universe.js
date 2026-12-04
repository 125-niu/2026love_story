// 照片宇宙：照片沿椭圆轨道环绕，带真实景深（前大后小、后段变暗、按深度遮挡）
// 算法参考 ReactBits 的 Orbit Images 组件，改写为无依赖的 canvas 实现。
let _universeCancel = null;

window.LoveUniverse = function (canvas, photos, herName, onSelect) {
  if (_universeCancel) { try { _universeCancel(); } catch (e) { } _universeCancel = null; }

  const ctx = canvas.getContext('2d');
  const list = (photos || []).filter(p => p && p.file);

  /* ---- 景深参数（与 ReactBits 一致的比例） ---- */
  const FRONT_GROW = 0.34;   // 转到前面时放大
  const BACK_SHRINK = 0.42;  // 转到后面时缩小
  const BACK_DIM = 0.55;     // 转到后面时变暗
  const INTRO_MS = 1050;     // 入场：从中心散开
  const IDLE_SPEED = 0.00019; // 每毫秒弧度（约 33 秒一圈）

  let stopped = false;
  let raf = 0;
  let w = 0, h = 0, cx = 0, cy = 0;

  let baseAngle = -Math.PI / 2;
  let spin = 0;                 // 拖拽产生的角速度
  let dragging = false;
  let dragLastX = 0;
  let dragMoved = 0;
  let startedAt = 0;
  let lastT = 0;

  let mouse = { x: -999, y: -999 };
  let hovered = -1;

  const imgCache = list.map((p, i) => {
    const img = new Image();
    img.src = p.file;
    img.onerror = () => { img.src = window.makePlaceholder ? window.makePlaceholder(i, p.caption) : ''; };
    return img;
  });

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    w = rect.width; h = rect.height;
    cx = w / 2; cy = h / 2;
  }

  // 几何：椭圆轨道 + 中心星球
  function geo() {
    const m = Math.min(w, h);
    const R = Math.max(34, m * 0.115);                  // 中心星球半径
    // 横向尽量舒展，但不超出画布；纵向压扁形成俯视透视
    const rx = Math.max(R * 1.8, Math.min(w * 0.385, h * 0.72));
    const ry = Math.min(rx * 0.60, h * 0.34);
    // 照片基准半径：随画布缩放，并随数量收缩，避免拥挤
    let photoR = Math.min(54, Math.max(22, m * 0.072));
    const n = Math.max(1, list.length);
    if (n > 8) photoR *= Math.max(0.52, Math.sqrt(8 / n));
    return { R, rx, ry, photoR };
  }

  function roundRect(x, y, ww, hh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + ww, y, x + ww, y + hh, r);
    ctx.arcTo(x + ww, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r);
    ctx.arcTo(x, y, x + ww, y, r);
    ctx.closePath();
  }

  function drawPhoto(img, x, y, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    try {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const s = Math.max((2 * r) / iw, (2 * r) / ih);
      const dw = iw * s, dh = ih * s;
      ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh);
    } catch (e) { }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlaceholderDot(x, y, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(160,174,192,.55)';
    ctx.fill();
    ctx.restore();
  }

  function frame(now) {
    if (stopped) return;
    if (typeof now !== 'number' || !isFinite(now)) now = performance.now ? performance.now() : Date.now();
    if (!startedAt) { startedAt = now; lastT = now; }

    // 时间步长防护：时间戳异常（为负/过大）时退回一帧的默认值，避免坐标炸掉
    const rawDt = now - lastT;
    const dt = (rawDt > 0 && rawDt < 200) ? rawDt : 16;
    lastT = now;

    const intro = Math.max(0, Math.min(1, (now - startedAt) / INTRO_MS));
    const spread = 1 - Math.pow(1 - intro, 4);   // easeOutQuart
    const appear = Math.max(0, Math.min(1, intro * 1.6));

    // 惯性
    if (!dragging) {
      baseAngle += (IDLE_SPEED + spin) * dt;
      spin *= Math.pow(0.94, dt / 16);
      if (Math.abs(spin) < 1e-6) spin = 0;
    }

    ctx.clearRect(0, 0, w, h);
    const { R, rx, ry, photoR } = geo();

    // ── 中心光晕 + 星球 ──
    const halo = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 2.1);
    halo.addColorStop(0, 'rgba(120,145,180,.16)');
    halo.addColorStop(1, 'rgba(120,145,180,0)');
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = halo; ctx.fill();

    // ── 轨道（两条，一前一后，先画后面那条）──
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(30,42,62,.10)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.stroke();
    ctx.restore();

    // ── 计算每张照片的位置与深度 ──
    const n = list.length;
    const items = [];
    const count = n || 9;   // 没照片时用 9 个空位，让画面不空
    for (let i = 0; i < count; i++) {
      // 逆时针均匀分布，加上入场散开
      const a = baseAngle - (i / count) * Math.PI * 2;
      const ex = cx + Math.cos(a) * rx * spread;
      const ey = cy + Math.sin(a) * ry * spread;

      // 深度：sin(a) > 0 表示在椭圆下半（离观察者近 = 前面）
      const depth = Math.sin(a);              // -1 后 … 1 前
      const front = (depth + 1) / 2;          // 0 后 … 1 前
      const scale = 1 + (FRONT_GROW * front - BACK_SHRINK * (1 - front));
      const alpha = (1 - BACK_DIM * (1 - front)) * appear;

      items.push({ i, x: ex, y: ey, depth, scale, alpha });
    }

    // 深度排序：后面的先画，前面的压在上面
    items.sort((p, q) => p.depth - q.depth);

    // 悬停判定要在绘制前确定，避免按下层元素尺寸判断
    hovered = -1;
    for (const it of items) {
      const r = photoR * it.scale;
      if (Math.hypot(mouse.x - it.x, mouse.y - it.y) < r + 6) hovered = it.i;
    }

    // 画一张照片（含悬停放大）
    const paint = it => {
      const r = photoR * it.scale;
      const isHover = it.i === hovered;
      const rr = isHover ? r * 1.14 : r;
      const aa = isHover ? Math.min(1, it.alpha + 0.25) : it.alpha;
      const img = imgCache[it.i];
      if (!(img && img.complete && (img.naturalWidth || img.width))) {
        drawPlaceholderDot(it.x, it.y, rr * 0.8, aa);
        return;
      }
      if (isHover) {
        ctx.save();
        ctx.shadowBlur = 26;
        ctx.shadowColor = 'rgba(60,80,110,.35)';
        drawPhoto(img, it.x, it.y, rr, aa);
        ctx.restore();
      } else {
        drawPhoto(img, it.x, it.y, rr, aa);
      }
    };

    // ── 星球后面的照片先画 ──
    for (const it of items) if (it.depth < 0) paint(it);

    // ── 中心星球（中间层）──
    const g = ctx.createRadialGradient(cx - R * 0.26, cy - R * 0.3, 2, cx, cy, R);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, '#eef1f5');
    g.addColorStop(0.58, '#b6bec9');
    g.addColorStop(0.82, '#6b7480');
    g.addColorStop(1, '#262c34');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    ctx.lineWidth = 1.5; ctx.stroke();

    if (herName) {
      ctx.save();
      ctx.font = '600 ' + Math.max(13, R * 0.27) + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.shadowBlur = 14;
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.fillText(herName, cx, cy);
      ctx.restore();
    }

    // ── 星球前面的照片压在上面 ──
    for (const it of items) if (it.depth >= 0) paint(it);

    // ── 悬停说明卡 ──
    if (hovered >= 0 && list[hovered]) {
      const m = list[hovered];
      const lines = wrapLines(String(m.caption || ''), 236);
      const boxW = 268;
      const boxH = 30 + lines.length * 17 + 16;
      const bx = Math.min(Math.max(mouse.x, boxW / 2 + 8), w - boxW / 2 - 8);
      const by = Math.max(mouse.y - 26, boxH + 8);

      ctx.save();
      ctx.shadowBlur = 22;
      ctx.shadowColor = 'rgba(30,42,62,.22)';
      roundRect(bx - boxW / 2, by - boxH, boxW, boxH, 12);
      ctx.fillStyle = 'rgba(255,255,255,.97)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRect(bx - boxW / 2, by - boxH, boxW, boxH, 12);
      ctx.strokeStyle = 'rgba(30,42,62,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      let ty = by - boxH + 20;
      if (m.date) {
        ctx.fillStyle = '#a17d3e';
        ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(fmtDate(m.date), bx, ty);
        ty += 16;
      }
      ctx.fillStyle = '#1b2330';
      ctx.font = '12.5px -apple-system, "PingFang SC", sans-serif';
      for (const ln of lines) { ctx.fillText(ln, bx, ty); ty += 17; }
      ctx.restore();
    }


    raf = requestAnimationFrame(frame);
  }
  function fmtDate(v) {
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v || '');
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  }

  function wrapLines(text, maxW) {
    if (!text) return [''];
    const out = [];
    let line = '';
    for (const ch of [...text]) {
      if (ctx.measureText(line + ch).width > maxW && line) {
        out.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    if (line) out.push(line);
    return out.slice(0, 3);
  }

  /* ---- 交互 ---- */
  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    const t = e.touches && e.touches[0] ? e.touches[0] : e;
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  }

  function onDown(e) {
    dragging = true;
    dragMoved = 0;
    const p = localPoint(e);
    dragLastX = p.x;
    spin = 0;
    canvas.style.cursor = 'grabbing';
  }
  function onMove(e) {
    const p = localPoint(e);
    mouse = p;
    if (dragging) {
      const dx = p.x - dragLastX;
      dragLastX = p.x;
      dragMoved += Math.abs(dx);
      baseAngle += dx * 0.006;
      spin = dx * 0.00016;      // 松手后的惯性
    }
    if (e.cancelable && dragging) e.preventDefault();
  }
  function onUp() {
    dragging = false;
    canvas.style.cursor = 'grab';
  }
  function onClick() {
    if (dragMoved > 6) return;  // 拖动过就不算点击
    if (hovered >= 0 && list[hovered] && onSelect) onSelect(list[hovered]);
  }

  canvas.style.cursor = 'grab';
  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('mouseleave', () => { mouse = { x: -999, y: -999 }; });
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('touchstart', onDown, { passive: true });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onUp);
  window.addEventListener('resize', resize);

  const cancel = function () {
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    canvas.removeEventListener('mousedown', onDown);
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('touchstart', onDown);
    canvas.removeEventListener('touchmove', onMove);
    canvas.removeEventListener('touchend', onUp);
    window.removeEventListener('resize', resize);
  };
  _universeCancel = cancel;

  resize();
  // 先同步画一帧：页面一打开就有画面，不会闪空白；随后交给 rAF 持续动画
  try {
    frame(performance.now ? performance.now() : Date.now());
  } catch (e) {
    // 记录首帧异常，方便排查（不打断页面）
    if (typeof window !== 'undefined') window.__frameErr = String((e && e.stack) || e);
  }
  if (!raf) raf = requestAnimationFrame(frame);
  return cancel;
};
