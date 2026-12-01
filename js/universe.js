// 照片宇宙：以她为中心旋转的星星，每颗星是一张照片，点开看大图（银色主题）
let _universeCancel = null;
window.LoveUniverse = function (canvas, photos, herName, onSelect) {
  // 重新创建前先停掉上一个实例的动画，避免照片更新后叠影
  if (_universeCancel) { try { _universeCancel(); } catch (e) {} _universeCancel = null; }
  const ctx = canvas.getContext('2d');
  let stopped = false;
  let w, h, cx, cy;
  let particles = [];
  let mouse = { x: -999, y: -999 };
  let hovered = -1;
  const imgCache = {};

  // 预加载照片缩略图
  (photos || []).forEach((p, i) => {
    const img = new Image();
    img.src = p.file;
    img.onerror = () => { img.src = window.makePlaceholder(i, p.caption); };
    imgCache[i] = img;
  });

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    w = canvas.width = rect.width * dpr;
    h = canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    w = rect.width; h = rect.height;
    cx = w / 2; cy = h / 2;
    build();
  }

  // 中心星球半径（占画布较小边的比例）
  function coreRadius() { return Math.min(92, Math.min(w, h) * .17); }
  // 三条轨道的半径系数（避开放大后的中心）
  const RING = [.56, .76, .96];

  function build() {
    const n = Math.max(photos.length, 16);
    const maxR = Math.min(w, h) * .42;
    particles = Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2;
      const ring = i % 3;
      const radius = maxR * RING[ring] + (Math.random() - .5) * 12;
      return {
        angle, radius,
        speed: .0012 + Math.random() * .0012,
        photoIndex: i < photos.length ? i : -1,
        x: 0, y: 0, r: 0
      };
    });
  }

  // 把图片裁成圆形
  function drawCircleImage(img, x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    try {
      const iw = img.width || 1, ih = img.height || 1;
      const s = Math.max((2 * r) / iw, (2 * r) / ih);
      const dw = iw * s, dh = ih * s;
      ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh);
    } catch (e) { /* 图片尚未加载 */ }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232,235,239,.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function draw() {
    if (stopped) return;
    ctx.clearRect(0, 0, w, h);

    // 中心星球（她）—— 放大并带光晕
    const R = coreRadius();
    const halo = ctx.createRadialGradient(cx, cy, R * .7, cx, cy, R * 1.7);
    halo.addColorStop(0, 'rgba(216,222,231,.28)');
    halo.addColorStop(1, 'rgba(216,222,231,0)');
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.7, 0, Math.PI * 2);
    ctx.fillStyle = halo; ctx.fill();

    const g = ctx.createRadialGradient(cx - R * .26, cy - R * .3, 2, cx, cy, R);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(.28, '#eef1f5');
    g.addColorStop(.58, '#b6bec9');
    g.addColorStop(.82, '#6b7480');
    g.addColorStop(1, '#262c34');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1.5; ctx.stroke();
    // 名字写在星球上
    ctx.font = `600 ${Math.max(14, R * .24)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.shadowBlur = 12; ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.fillText(herName, cx, cy);
    ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';

    // 轨道
    for (let k = 0; k < 3; k++) {
      const r = Math.min(w, h) * .42 * RING[k];
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * .55, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(216,222,231,.08)';
      ctx.stroke();
    }

    hovered = -1;
    for (const p of particles) {
      p.angle += p.speed;
      const x = cx + Math.cos(p.angle) * p.radius;
      const y = cy + Math.sin(p.angle) * p.radius * .55;
      p.x = x; p.y = y;
      const isPhoto = p.photoIndex >= 0;
      const baseR = isPhoto ? 26 : 2.5;
      p.r = baseR;
      const dist = Math.hypot(mouse.x - x, mouse.y - y);
      if (isPhoto && dist < baseR + 10) hovered = p.photoIndex;

      if (isPhoto && imgCache[p.photoIndex] && imgCache[p.photoIndex].complete) {
        const r = baseR + (dist < baseR + 10 ? 5 : 0);
        p.r = r;
        ctx.shadowBlur = 18;
        ctx.shadowColor = 'rgba(232,235,239,.7)';
        drawCircleImage(imgCache[p.photoIndex], x, y, r);
        ctx.shadowBlur = 0;
      } else {
        ctx.beginPath();
        ctx.arc(x, y, baseR + (dist < baseR + 10 ? 2 : 0), 0, Math.PI * 2);
        ctx.fillStyle = isPhoto ? 'rgba(232,235,239,.85)' : 'rgba(200,206,214,.5)';
        ctx.fill();
      }
    }

    // 悬停显示照片说明
    if (hovered >= 0 && photos[hovered]) {
      const m = photos[hovered];
      const bx = Math.min(Math.max(mouse.x, 130), w - 130);
      const by = Math.max(mouse.y - 20, 44);
      ctx.fillStyle = 'rgba(12,14,18,.95)';
      ctx.strokeStyle = 'rgba(216,222,231,.45)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx - 130, by - 46, 260, 56, 10);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e6d9bc';
      ctx.font = '11px sans-serif';
      ctx.fillText(m.date || '', bx, by - 26);
      ctx.fillStyle = '#e8ebef';
      ctx.font = '12px sans-serif';
      wrapText(ctx, m.caption || '', bx, by - 8, 240, 15);
    }

    requestAnimationFrame(draw);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, x, y, maxW, lh) {
    let line = '', yy = y;
    for (const ch of [...text]) {
      if (ctx.measureText(line + ch).width > maxW) { ctx.fillText(line, x, yy); line = ch; yy += lh; }
      else line += ch;
    }
    ctx.fillText(line, x, yy);
  }

  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  canvas.addEventListener('mouseleave', () => { mouse = { x: -999, y: -999 }; });
  canvas.addEventListener('click', () => {
    if (hovered >= 0 && photos[hovered] && onSelect) onSelect(photos[hovered]);
  });
  window.addEventListener('resize', resize);

  const cancel = function () {
    stopped = true;
    window.removeEventListener('resize', resize);
  };
  _universeCancel = cancel;

  resize();
  draw();
  return cancel;
};
