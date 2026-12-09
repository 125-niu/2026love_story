// ============================================================
// 恋爱宇宙 · 主逻辑
// 分区导航 / 全部功能 / 通用内容编辑器（添加·编辑·删除）
// ============================================================
(function () {
  'use strict';

  /* ---------------- 基础工具 ---------------- */
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const pad2 = n => String(n).padStart(2, '0');
  const DAY = 86400000;

  function todayStr(d) {
    const x = d ? new Date(d) : new Date();
    return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
  }
  function parseDate(s) {
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtDate(v) {
    if (!v) return '';
    const d = (v instanceof Date) ? v : parseDate(v);
    if (!d) return String(v);
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  }
  function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------------- 配置读写 ---------------- */
  const DEFAULT = clone(window.CONFIG || {});
  const STORE_KEY = 'love_universe_config_v1';
  let C = loadConfig();
  let currentView = 'home';
  let storageFull = false;
  let start = new Date(C.startDate).getTime();
  if (isNaN(start)) start = 0;

  /* ---------------- 视角：谁在看这个网站 ---------------- */
  // 数据里「我」= 刘玉衡，「她」= 檀可妮（固定不变）
  // 显示时按当前访客换算：访客永远是「我」，另一半是「她 / 他」
  let role = '';
  let booted = false;
  try { role = localStorage.getItem('love_role') || ''; } catch (e) { role = ''; }

  function selfTok() { return role === 'her' ? '她' : '我'; }
  function otherTok() { return role === 'her' ? '我' : '她'; }
  function dispWho(w) {
    if (!w) return '';
    if (w === '我们') return '我们';
    if (w === selfTok()) return '我';
    return role === 'her' ? '他' : '她';
  }
  function selfName() { return role === 'her' ? (C.herName || '她') : (C.myName || '我'); }
  function otherName() { return role === 'her' ? (C.myName || '我') : (C.herName || '她'); }
  function initials(name) { return String(name || '·').slice(-1); }

  function deepMerge(base, over) {
    if (Array.isArray(over)) return over.slice();
    if (!over || typeof over !== 'object') return over === undefined ? base : over;
    const out = (base && typeof base === 'object' && !Array.isArray(base)) ? Object.assign({}, base) : {};
    Object.keys(over).forEach(k => {
      const b = out[k], o = over[k];
      out[k] = (o && typeof o === 'object' && !Array.isArray(o) && b && typeof b === 'object' && !Array.isArray(b))
        ? deepMerge(b, o) : o;
    });
    return out;
  }
  function normalize(c) {
    ['anniversaries', 'countdowns', 'photos', 'moments', 'moods', 'letters',
      'checklist', 'wishes', 'songs', 'movies', 'quotes', 'lucks', 'wheelOptions',
      'capsules', 'places', 'achievements', 'notes']
      .forEach(k => { if (!Array.isArray(c[k])) c[k] = []; });
    c.quiz = c.quiz || {};
    if (!Array.isArray(c.quiz.questions)) c.quiz.questions = [];
    c.cover = c.cover || {};
    c.accessGate = c.accessGate || {};
    c.publish = c.publish || {};
    return c;
  }
  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return normalize(deepMerge(clone(DEFAULT), JSON.parse(raw)));
    } catch (e) { /* localStorage 不可用就用默认值 */ }
    return normalize(clone(DEFAULT));
  }
  function saveConfig() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(C));
      storageFull = false;
    } catch (e) {
      storageFull = true;
      toast(cloudOn()
        ? '本机暂存空间不足，正在上传到云端；如果还提示，删几张旧照片再试'
        : '这台设备存不下了：照片太多。建议开启云同步（照片墙上方 ☁ 按钮），或删几张旧照片');
    }
    cloudPush();
  }

  /* ---------------- 云同步（Cloudflare Pages Functions） ---------------- */
  const CLOUD_API = String((window.CLOUD_CONFIG && window.CLOUD_CONFIG.api) || '').replace(/\/$/, '');
  const CLOUD = {
    key: 'love_cloud_token',
    token: '',
    status: 'off',      // off | idle | syncing | ok | auth | error
    lastAt: 0,
    lastError: '',
    busy: 0
  };
  try { CLOUD.token = localStorage.getItem(CLOUD.key) || ''; } catch (e) { }

  function cloudOn() { return !!CLOUD.token && !!CLOUD_API; }
  function cloudSetToken(t) {
    CLOUD.token = String(t || '').trim();
    try {
      if (CLOUD.token) localStorage.setItem(CLOUD.key, CLOUD.token);
      else localStorage.removeItem(CLOUD.key);
    } catch (e) { }
    CLOUD.status = CLOUD.token ? 'idle' : 'off';
    CLOUD.lastError = '';
  }
  function cloudWhen(ts) {
    if (!ts) return '还没同步过';
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return `上次同步 ${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function cloudTone() {
    if (!cloudOn()) return { cls: 'off', txt: '未开启 · 只存本机' };
    if (CLOUD.status === 'auth') return { cls: 'bad', txt: '口令不对' };
    if (CLOUD.status === 'error') return { cls: 'bad', txt: '同步失败' };
    if (CLOUD.busy) return { cls: 'busy', txt: '同步中…' };
    if (CLOUD.status === 'ok') return { cls: 'ok', txt: '已连接' };
    return { cls: 'idle', txt: '等待第一次同步' };
  }
  function cloudBadge() {
    const t = cloudTone();
    const el = $('cloudBadge');
    if (el) { el.className = 'cloud-badge ' + t.cls; el.textContent = t.txt; }
    const st = $('cloudStat');
    if (st) {
      st.textContent = cloudOn()
        ? `${cloudWhen(CLOUD.lastAt)}${CLOUD.lastError ? ' · ' + CLOUD.lastError : ''}`
        : '现在内容只存在这台设备的浏览器里，换设备就看不到。';
    }
    // 顶部栏 / 总览的全局同步按钮
    ['topCloudBtn', 'hubCloudBtn'].forEach(id => {
      const b = $(id); if (!b) return;
      b.className = 'cloud-pill ' + t.cls;
      b.textContent = cloudOn()
        ? (CLOUD.busy ? '☁ 同步中…' : (CLOUD.status === 'ok' ? '☁ 已同步' : '☁ ' + t.txt))
        : '☁ 未同步' + (id === 'hubCloudBtn' ? ' · 点此开启' : '');
      b.title = cloudOn()
        ? `上次同步 ${cloudWhen(CLOUD.lastAt)}。点一下立即同步`
        : '点此开启云同步，让所有设备共享内容';
    });
  }

  // 全局同步按钮：没开就引导开启，开了就手动同步一次
  function bindGlobalCloudBtns() {
    ['topCloudBtn', 'hubCloudBtn'].forEach(id => {
      const b = $(id); if (!b || b.dataset.bound) return;
      b.dataset.bound = '1';
      b.onclick = async () => {
        if (!cloudOn()) {
          const code = prompt('输入同步口令，开启后所有设备共享内容：');
          if (!code || !code.trim()) return;
          cloudSetToken(code);
          toast('正在连接云端…');
          const got = await cloudPull(true);
          if (got) toast('已连接，之后所有改动自动同步');
          else if (CLOUD.status === 'ok') { await cloudPushNow(true); toast('已连接云端'); }
          else toast('连不上：' + (CLOUD.lastError || '检查口令或网络'));
          cloudBadge();
          if (currentView === 'admin') renderAdmin();
          return;
        }
        // 已开启：手动双向同步（先推本地，再拉云端）
        await cloudPushNow(true);
        await cloudPull(true);
        toast('已同步');
      };
    });
  }

  async function cloudPull(silent) {
    if (!cloudOn()) return false;
    CLOUD.busy++;
    cloudBadge();
    try {
      const r = await fetch(CLOUD_API + '/api/data?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const data = j && j.data;
      const hasData = data && Object.keys(data).length > 0;
      if (hasData) {
        const next = normalize(deepMerge(clone(DEFAULT), data));
        if (JSON.stringify(next) !== JSON.stringify(C)) {
          C = next;
          try { localStorage.setItem(STORE_KEY, JSON.stringify(C)); } catch (e) { }
          start = new Date(C.startDate).getTime(); if (isNaN(start)) start = 0;
          refreshAll();
          renderView(currentView);
          if (currentView === 'admin') renderAdmin();
          if (!silent) toast('已拉取云端最新内容');
        }
      }
      CLOUD.status = 'ok'; CLOUD.lastAt = Date.now(); CLOUD.lastError = '';
      return true;
    } catch (e) {
      CLOUD.status = 'error';
      CLOUD.lastError = String((e && e.message) || e);
      return false;
    } finally {
      CLOUD.busy--;
      cloudBadge();
    }
  }

  let cloudPushTimer = 0;
  function cloudPush() {
    if (!cloudOn()) return;
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(() => cloudPushNow(true), 700);
  }
  async function cloudPushNow(silent) {
    if (!cloudOn()) return false;
    CLOUD.busy++;
    cloudBadge();
    try {
      const r = await fetch(CLOUD_API + '/api/data', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + CLOUD.token
        },
        body: JSON.stringify({ data: C, by: role || 'me' })
      });
      if (r.status === 401) {
        CLOUD.status = 'auth'; CLOUD.lastError = '口令不对';
        toast('同步口令不对，内容只存在本机');
        return false;
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      CLOUD.status = 'ok'; CLOUD.lastAt = Date.now(); CLOUD.lastError = '';
      if (!silent) toast('已上传到云端');
      return true;
    } catch (e) {
      CLOUD.status = 'error';
      CLOUD.lastError = String((e && e.message) || e);
      if (!silent) toast('上传失败：' + CLOUD.lastError);
      return false;
    } finally {
      CLOUD.busy--;
      cloudBadge();
    }
  }

  // 切回页面 / 定时拉取，别人改了这边自动更新
  function cloudWatch() {
    if (!CLOUD_API) return;   // 没配后台就完全不启用同步
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && cloudOn()) cloudPull(true);
    });
    window.addEventListener('focus', () => { if (cloudOn()) cloudPull(true); });
    setInterval(() => {
      if (cloudOn() && !document.hidden && !CLOUD.busy) cloudPull(true);
    }, 60000);
  }

  /* ---------------- 照片存在哪儿（本机 vs 网站） ---------------- */
  function isLocalPhoto(src) { return /^data:/i.test(String(src || '')); }
  function countLocalPhotos() {
    let n = 0;
    (C.photos || []).forEach(p => { if (isLocalPhoto(p && p.file)) n++; });
    (C.moments || []).forEach(m => (m.photos || []).forEach(s => { if (isLocalPhoto(s)) n++; }));
    (C.anniversaries || []).forEach(a => (a.photos || []).forEach(s => { if (isLocalPhoto(s)) n++; }));
    return n;
  }
  function storeBytes() {
    try { return (localStorage.getItem(STORE_KEY) || '').length * 2; } catch (e) { return 0; }
  }
  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }

  /* ---------------- 小提示 / 撒花 / 灯箱 ---------------- */
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function confetti() {
    const box = $('confetti'), colors = ['#ffffff', '#e8ebef', '#c8ced6', '#e6d9bc', '#9aa3ae'];
    for (let i = 0; i < 80; i++) {
      const el = document.createElement('i');
      el.style.left = Math.random() * 100 + '%'; el.style.top = '-10px';
      el.style.background = colors[i % colors.length];
      el.style.animationDuration = (2 + Math.random() * 2) + 's';
      el.style.animationDelay = (Math.random() * .5) + 's';
      box.appendChild(el); setTimeout(() => el.remove(), 4500);
    }
  }
  function openLightbox(p) {
    if (!p) return;
    const img = $('lightboxImg');
    img.onerror = () => { img.onerror = null; img.src = window.makePlaceholder(0, p.caption); };
    img.src = p.file || p.src || '';
    $('lightboxCaption').textContent = [(p.caption || ''), p.date ? fmtDate(p.date) : ''].filter(Boolean).join(' · ');
    $('lightbox').classList.add('show');
  }
  $('lightboxClose').onclick = () => $('lightbox').classList.remove('show');
  $('lightbox').onclick = e => { if (e.target === $('lightbox')) $('lightbox').classList.remove('show'); };

  /* ---------------- 视图清单 ---------------- */
  const GROUPS = ['我们的时间', '我们的记忆', '一起做的事', '一起玩', '惊喜与心意'];
  const VIEWS = [
    { id: 'home', name: '我们的日子', icon: '◷', en: 'OUR DAYS', desc: '在一起之后的每一秒', g: 0 },
    { id: 'calendar', name: '恋爱日历', icon: '▤', en: 'CALENDAR', desc: '日历·纪念日·心情', g: 0 },
    { id: 'memories', name: '恋爱记忆', icon: '❧', en: 'MEMORIES', desc: '点滴攒成一本我们的书', g: 1 },
    { id: 'universe', name: '照片墙', icon: '▤', en: 'PHOTO WALL', desc: '一张一张，都是我们', g: 1 },
    { id: 'places', name: '走过的地图', icon: '✧', en: 'OUR MAP', desc: '我们一起去过的地方', g: 1 },
    { id: 'letters', name: '悄悄话', icon: '✉', en: 'LETTERS', desc: '想对你说，没说出口', g: 1 },
    { id: 'checklist', name: '恋爱清单', icon: '☑', en: 'BUCKET LIST', desc: '做过和还没做的事', g: 2 },
    { id: 'wishlist', name: '心愿单', icon: '♡', en: 'WISHLIST', desc: '想给你的，想去的', g: 2 },
    { id: 'songs', name: '我们的歌', icon: '♪', en: 'SONGS', desc: '每一首都是一段回忆', g: 2 },
    { id: 'movies', name: '一起看的电影', icon: '▷', en: 'MOVIES', desc: '光暗下来的两小时', g: 2 },
    { id: 'capsules', name: '时间胶囊', icon: '◈', en: 'TIME CAPSULE', desc: '写给未来的信', g: 4 },
    { id: 'achievements', name: '成就徽章', icon: '★', en: 'ACHIEVEMENTS', desc: '我们解锁的每一枚', g: 4 },
    { id: 'board', name: '留言板', icon: '✎', en: 'NOTES', desc: '随时给你留一句话', g: 4 },
    { id: 'quiz', name: '我们的问答', icon: '✦', en: 'QUIZ', desc: '答对全部有惊喜', g: 3 },
    { id: 'memory', name: '记忆翻牌', icon: '▣', en: 'MEMORY', desc: '把照片翻成一对对', g: 3 },
    { id: 'wheel', name: '命运转盘', icon: '✺', en: 'WHEEL', desc: '选不出来就交给宇宙', g: 3 },
    { id: 'luck', name: '恋爱签', icon: '☾', en: 'LUCK', desc: '每天一签，顺顺利利', g: 3 }
  ];

  /* ---------------- 答案门 ---------------- */
  (function initGate() {
    const gate = $('gate'), cfg = (window.CONFIG && window.CONFIG.accessGate) || {};
    if (!cfg.enabled || !cfg.answer) { gate.style.display = 'none'; ensureRole(); return; }
    if (sessionStorage.getItem('love_gate_ok') === '1') { gate.style.display = 'none'; ensureRole(); return; }
    $('gateQuestion').textContent = cfg.question || '只有我们知道的答案';
    const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
    function submit() {
      const val = norm($('gateInput').value);
      if (!val) { $('gateErr').textContent = '先输入点什么吧'; return; }
      const list = (Array.isArray(cfg.answers) ? cfg.answers : []).concat(cfg.answer ? [cfg.answer] : []);
      if (list.some(a => norm(a) === val && norm(a) !== '')) {
        sessionStorage.setItem('love_gate_ok', '1');
        gate.style.opacity = '0';
        setTimeout(() => { gate.style.display = 'none'; ensureRole(); }, 500);
      } else {
        $('gateErr').textContent = cfg.hintWrong || '不对哦，再想想';
        $('gateInput').value = '';
      }
    }
    $('gateBtn').onclick = submit;
    $('gateInput').addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  })();

  /* ---------------- 导航（总览卡片 + 顶部标签） ---------------- */
  // 总览左半的中英短句（想换就改 data.js 里的 hub.notes）
  const HUB_NOTES = [
    { cn: '有你的地方，就是宇宙的中心。', en: 'WHEREVER YOU ARE IS THE CENTRE OF IT ALL' },
    { cn: '我们把日子一天天数着，也一天天留着。', en: 'WE COUNT THE DAYS — AND WE KEEP THEM' },
    { cn: '慢慢挑，每个角落都为你留着一盏灯。', en: 'TAKE YOUR TIME · A LIGHT IS ON IN EVERY CORNER' }
  ];

  function hubNotes() {
    const list = (C.hub && Array.isArray(C.hub.notes) ? C.hub.notes : [])
      .filter(n => n && (n.cn || n.en));
    return list.length ? list : HUB_NOTES;
  }

  function renderHubLeft() {
    const box = $('hubNotes');
    if (box) {
      box.innerHTML = hubNotes().map(n => `<div class="hl-note">
          ${n.cn ? `<p class="hl-cn">${esc(n.cn)}</p>` : ''}
          ${n.en ? `<p class="hl-en">${esc(n.en)}</p>` : ''}
        </div>`).join('');
    }
    const meta = $('hubMeta');
    if (meta) {
      const sd = new Date(C.startDate).getTime();
      const d = isNaN(sd) ? 0 : Math.max(0, Math.floor((Date.now() - sd) / DAY));
      meta.innerHTML = `相恋 <b>${d}</b> 天<span>·</span>${VIEWS.length} 个角落`;
    }
  }

  // 卡片跟随鼠标：倾斜 + 箔光位置
  let tiltCard = null;
  function bindHubTilt() {
    const box = $('hubBody');
    if (!box || box.dataset.tilt === '1') return;
    box.dataset.tilt = '1';
    const reset = el => {
      if (!el) return;
      ['--mx', '--my', '--rx', '--ry'].forEach(p => el.style.removeProperty(p));
    };
    box.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const card = e.target.closest && e.target.closest('.hub-card');
      if (tiltCard && tiltCard !== card) reset(tiltCard);
      tiltCard = card || null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      card.style.setProperty('--rx', ((0.5 - py) * 6).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((px - 0.5) * 8).toFixed(2) + 'deg');
    });
    box.addEventListener('pointerleave', () => { reset(tiltCard); tiltCard = null; });
  }

  function buildNav() {
    $('tabs').innerHTML = VIEWS.map(v =>
      `<button class="tab" data-view="${v.id}">${v.icon} ${v.name}</button>`).join('');
    let gIdx = 0, nIdx = 0;
    $('hubBody').innerHTML = GROUPS.map((g, gi) => {
      const items = VIEWS.filter(v => v.g === gi);
      if (!items.length) return '';
      gIdx++;
      return `<div class="hub-group">
        <div class="hub-group-head"><span class="hub-gnum">${pad2(gIdx)}</span><h3>${g}</h3><i aria-hidden="true"></i></div>
        <div class="hub-cards">${items.map(v => {
        nIdx++;
        return `<button class="hub-card" data-view="${v.id}">
            <span class="hc-top"><span class="hc-icon">${v.icon}</span><span class="hc-no">${pad2(nIdx)}</span></span>
            <span class="hc-name">${v.name}</span>
            <span class="hc-en">${v.en}</span>
            <span class="hc-desc">${v.desc}</span>
            <span class="hc-go" aria-hidden="true">→</span>
          </button>`;
      }).join('')}</div>
      </div>`;
    }).join('');
    renderHubLeft();
    bindHubTilt();
    document.querySelectorAll('[data-view]').forEach(el => {
      el.onclick = () => showView(el.dataset.view);
    });
  }

  function showView(view) {
    currentView = view;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
    // 进分区时把封面 / 总览都收起来，避免两层叠在一起
    $('cover').classList.add('hidden');
    $('hub').classList.remove('active');
    $('app').classList.add('active');
    const v = VIEWS.find(x => x.id === view);
    if (v) $('appBrand').textContent = `${C.herName || ''} · ${v.name}`;
    const tab = document.querySelector('.tab.active');
    if (tab && tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'center' });
    renderView(view);
  }

  function renderView(view) {
    const fn = RENDER[view];
    if (typeof fn === 'function') { try { fn(); } catch (e) { console.error(view, e); } }
  }

  /* ---------------- 01 我们的日子 ---------------- */
  function tick() {
    if (!start) return;
    const diff = Math.max(0, Date.now() - start);
    setNum('days', Math.floor(diff / DAY));
    setNum('hours', Math.floor(diff / 3600000) % 24);
    setNum('mins', Math.floor(diff / 60000) % 60);
    setNum('secs', Math.floor(diff / 1000) % 60);
  }
  function setNum(id, n) {
    const el = $(id), v = String(n).padStart(2, '0');
    if (el && el.textContent !== v) el.textContent = v;
  }

  function quoteOfDay() {
    const list = (C.quotes || []).filter(q => q && q.text);
    if (!list.length) return { text: '想写一句只属于我们的话。', by: '' };
    const d = new Date();
    const doy = Math.floor((startOfDay(d) - new Date(d.getFullYear(), 0, 0)) / DAY);
    return list[doy % list.length];
  }
  function randomQuote() {
    const list = (C.quotes || []).filter(q => q && q.text);
    if (!list.length) return { text: '去「管理设置」里加几句情话吧。', by: '' };
    return list[Math.floor(Math.random() * list.length)];
  }

  // 里程碑：只算整百天（100 / 200 / 300 …），不再混进 365、520、1314 这些
  const MILESTONE_STEP = 100;      // 每 100 天一个
  const MILESTONE_MAX = 3000;      // 算到 3000 天为止
  const MILESTONE_GRACE = 30;      // 刚过去的整百天，30 天内还留在列表里

  function upcomingAnniversary() {
    const now = startOfDay(new Date());
    let best = null;
    (C.anniversaries || []).forEach(a => {
      const d0 = parseDate(a.date); if (!d0) return;
      let d = startOfDay(d0);
      if (a.repeat === 'yearly') {
        d.setFullYear(now.getFullYear());
        if (d < now) d.setFullYear(now.getFullYear() + 1);
      }
      const days = Math.round((d - now) / DAY);
      if (days < 0) return;
      if (!best || days < best.days) best = { days, title: a.title, emoji: a.emoji, dateText: fmtDate(d) };
    });
    return best;
  }

  function renderHome() {
    $('homeTitle').textContent = '我们已经相爱';
    $('homeNote').textContent = C.homeNote || (C.cover && C.cover.subtitle) || '';
    $('homeDate').textContent = start ? '从 ' + fmtDate(new Date(start)) + ' 开始' : '';

    const togetherDays = start ? Math.floor(Math.max(0, Date.now() - start) / DAY) : 0;
    const stats = [
      ['在一起', togetherDays + ' 天'],
      ['恋爱点滴', (C.moments || []).length + ' 条'],
      ['照片', (C.photos || []).length + ' 张'],
      ['完成清单', (C.checklist || []).filter(x => x.done).length + ' 件']
    ];
    $('homeStats').innerHTML = stats.map(([l, v]) =>
      `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');

    const q = quoteOfDay();
    const nx = upcomingAnniversary();
    const recent = (C.moments || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    const todayK = todayStr();
    const moodOf = w => (C.moods || []).find(m =>
      (m.date || '').slice(0, 10) === todayK && (m.who || '我') === w);
    const moodCells = [selfTok(), otherTok()].map(t => {
      const rec = moodOf(t);
      const cls = t === '我' ? 'me' : 'her';
      return `<div class="hm-item"><span class="hm-who ${cls}">${esc(dispWho(t))}</span>
        <span class="hm-emoji">${rec ? esc(rec.mood || '·') : '·'}</span></div>`;
    }).join('');

    $('homeCards').innerHTML = `
      <div class="home-card">
        <div class="hc-label">今日情话</div>
        <p class="hc-quote" id="homeQuote">${esc(q.text)}</p>
        <div class="hc-foot"><span>${esc(q.by || '')}</span><button class="hc-btn" id="quoteNext">换一句</button></div>
      </div>
      <div class="home-card">
        <div class="hc-label">下一个纪念日</div>
        ${nx ? `<p class="hc-big">${nx.days}<small>天</small></p>
            <p class="hc-sub">${esc(nx.emoji || '✧')} ${esc(nx.title || '')}</p>
            <p class="hc-mini">${esc(nx.dateText)}</p>`
        : `<p class="hc-mini">还没有纪念日，去「恋爱日历」里加一个吧</p>`}
      </div>
      <div class="home-card">
        <div class="hc-label">今日心情</div>
        <div class="hm-pair">${moodCells}</div>
        <p class="hc-mini">${(moodOf('我') || moodOf('她')) ? '今天已经记下了' : '还没记，去「恋爱日历」点一下'}</p>
      </div>
      <div class="home-card">
        <div class="hc-label">最近的记忆</div>
        ${recent ? `<p class="hc-sub">${recent.author ? whoBadge(recent.author) : ''}${esc(recent.title || '')}</p>
            <p class="hc-mini">${esc(fmtDate(recent.date))}</p>
            <p class="hc-text">${esc((recent.text || '').slice(0, 70))}${(recent.text || '').length > 70 ? '…' : ''}</p>`
        : `<p class="hc-mini">还没有记录，去「恋爱记忆」写第一条吧</p>`}
      </div>`;

    const qb = $('quoteNext');
    if (qb) qb.onclick = () => { $('homeQuote').textContent = randomQuote().text; };
  }

  /* ---------------- 02 纪念日 / 倒计时 ---------------- */
  const editBtn = (list, i) => `<button class="item-edit" data-edit="${list}:${i}" title="编辑">✎</button>`;

  function renderAnniversaries() {
    const box = $('annivList');
    const now = startOfDay(new Date());
    const items = [];

    (C.anniversaries || []).forEach((a, idx) => {
      const d0 = parseDate(a.date); if (!d0) return;
      let d = startOfDay(d0);
      if (a.repeat === 'yearly') {
        d.setFullYear(now.getFullYear());
        if (d < now) d.setFullYear(now.getFullYear() + 1);
      }
      items.push({
        kind: 'anniv', idx, days: Math.round((d - now) / DAY),
        emoji: a.emoji || '✧', title: a.title || '', desc: a.desc || '',
        who: a.who || '我们',
        dateText: fmtDate(d) + (a.repeat === 'yearly' ? ' · 每年' : '')
      });
    });

    if (start) {
      // 最多两张：刚过去的那一个整百天 + 下一个整百天
      let prev = null, next = null;
      for (let n = MILESTONE_STEP; n <= MILESTONE_MAX; n += MILESTONE_STEP) {
        const d = new Date(start + n * DAY); d.setHours(0, 0, 0, 0);
        const item = {
          kind: 'milestone', days: Math.round((d - now) / DAY), emoji: '✦',
          title: `在一起 ${n} 天`, desc: '', dateText: fmtDate(d)
        };
        if (item.days > 0) { next = item; break; }
        prev = item;
      }
      if (prev && prev.days >= -MILESTONE_GRACE) items.push(prev);
      if (next) items.push(next);
    }

    const up = items.filter(x => x.days >= 0).sort((a, b) => a.days - b.days);
    const past = items.filter(x => x.days < 0).sort((a, b) => b.days - a.days);
    const all = up.concat(past);

    if (!all.length) {
      box.innerHTML = '<p class="empty-note">还没有纪念日，点上面「添加纪念日」吧</p>';
    } else {
      box.innerHTML = all.map(x => {
        const label = x.days === 0 ? '就是今天' : x.days > 0 ? `还有 ${x.days} 天` : `已过去 ${-x.days} 天`;
        return `<div class="anniv-card ${x.days >= 0 ? 'upcoming' : 'past'} ${x.kind === 'milestone' ? 'milestone' : ''}">
          <div class="anniv-emoji">${esc(x.emoji)}</div>
          <div class="anniv-body">
            <div class="anniv-date">${esc(x.dateText)}</div>
            <div class="anniv-title">${esc(x.title)}${x.who && x.who !== '我们' ? whoBadge(x.who) : ''}</div>
            <div class="anniv-desc">${esc(x.desc)}</div>
          </div>
          <div class="anniv-count">${label}</div>
          ${x.kind === 'anniv' ? editBtn('anniversaries', x.idx) : ''}
        </div>`;
      }).join('');
    }

    const cbox = $('countdownList');
    const cds = (C.countdowns || []).map((c, i) => {
      const d = parseDate(c.date); if (!d) return null;
      return { c, i, days: Math.round((startOfDay(d) - now) / DAY), dateText: fmtDate(d) };
    }).filter(Boolean).sort((a, b) => a.days - b.days);

    cbox.innerHTML = cds.length ? cds.map(({ c, i, days, dateText }) => `
      <div class="cd-item ${days >= 0 ? '' : 'past'}">
        <div class="cd-emoji">${esc(c.emoji || '⏳')}</div>
        <div class="cd-body">
          <div class="cd-title">${esc(c.title || '')}</div>
          <div class="cd-desc">${esc(dateText)} · ${esc(c.desc || '')}</div>
        </div>
        <div class="cd-num">${days >= 0 ? days + ' <small>天</small>' : '已过'}</div>
        ${editBtn('countdowns', i)}
      </div>`).join('')
      : '<p class="empty-note">还没有倒计时，点「添加倒计时」加一个</p>';
  }

  /* ---------------- 03 恋爱日历 ---------------- */
  let calY = new Date().getFullYear(), calM = new Date().getMonth();

  function dayMap() {
    const map = {};
    const put = (key, ev) => { (map[key] = map[key] || []).push(ev); };
    (C.moments || []).forEach(m => {
      const k = (m.date || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) put(k, {
        type: 'moment', title: m.title, text: m.text,
        author: m.author || '我', photos: m.photos || []
      });
    });
    (C.moods || []).forEach(m => {
      const k = (m.date || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) put(k, {
        type: 'mood', title: m.mood, mood: m.mood, who: m.who || '我', text: m.text
      });
    });
    (C.anniversaries || []).forEach(a => {
      const k = (a.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      if (a.repeat === 'yearly') {
        for (let y = 2000; y <= 2100; y++) put(`${y}-${k.slice(5)}`, { type: 'anniv', title: a.title, text: a.desc, emoji: a.emoji });
      } else {
        put(k, { type: 'anniv', title: a.title, text: a.desc, emoji: a.emoji });
      }
    });
    // 在一起的天数标记
    if (start) {
      const d = new Date(start); const t = todayStr();
      put(t, { type: 'today', title: '今天', text: '又和你过了一天' });
      void d;
    }
    return map;
  }

  let calSelected = todayStr();

  function weekName(key) {
    const d = parseDate(key);
    return d ? '星期' + '日一二三四五六'[d.getDay()] : '';
  }

  // 最近的一个纪念日
  function annivNext() {
    const now = startOfDay(new Date());
    let best = null;
    (C.anniversaries || []).forEach((a, i) => {
      const d0 = parseDate(a.date); if (!d0) return;
      let d = startOfDay(d0);
      if (a.repeat === 'yearly') {
        d.setFullYear(now.getFullYear());
        if (d < now) d.setFullYear(now.getFullYear() + 1);
      }
      const days = Math.round((d - now) / DAY);
      if (days < 0) return;
      if (!best || days < best.days) best = { days, d, a, i };
    });
    return best;
  }

  function renderCalHero() {
    const nx = annivNext();
    const together = start ? Math.floor(Math.max(0, Date.now() - start) / DAY) : 0;
    let main;
    if (nx) {
      const yearly = nx.a.repeat === 'yearly';
      const pct = yearly ? Math.max(3, Math.min(100, Math.round((1 - nx.days / 365) * 100))) : 100;
      main = `<div class="ch-main">
          <div class="ch-label">距离下一个纪念日</div>
          <div class="ch-title">${esc(nx.a.emoji || '✧')} ${esc(nx.a.title || '')}</div>
          <div class="ch-date">${esc(fmtDate(nx.d))}${yearly ? ' · 每年' : ''}</div>
        </div>
        <div class="ch-num">
          <div class="ch-days">${nx.days}<small>天</small></div>
          <div class="ch-prog"><i style="width:${pct}%"></i></div>
        </div>`;
    } else {
      main = `<div class="ch-main">
          <div class="ch-label">还没有纪念日</div>
          <div class="ch-title">把值得记住的日子收进来</div>
          <div class="ch-date">在下面点「＋ 纪念日」添加</div>
        </div>`;
    }
    $('calHero').innerHTML = `<div class="ch-inner">${main}</div>
      <div class="ch-together">我们已经在一起 <b>${together}</b> 天</div>`;
  }

  function renderCalGrid() {
    const map = dayMap();
    const first = new Date(calY, calM, 1);
    const startDow = first.getDay();
    const daysIn = new Date(calY, calM + 1, 0).getDate();
    $('calTitle').textContent = `${calY} 年 ${calM + 1} 月`;

    const heads = ['日', '一', '二', '三', '四', '五', '六']
      .map(h => `<div class="cal-dow">${h}</div>`).join('');
    let cells = '';
    for (let i = 0; i < startDow; i++) cells += '<div class="cal-cell blank"></div>';
    const todayKey = todayStr();
    for (let d = 1; d <= daysIn; d++) {
      const key = `${calY}-${pad2(calM + 1)}-${pad2(d)}`;
      const evs = map[key] || [];
      const types = [...new Set(evs.map(e => e.type))];
      cells += `<button class="cal-cell ${key === todayKey ? 'today' : ''} ${key === calSelected ? 'sel' : ''} ${evs.length ? 'has' : ''}" data-day="${key}">
        <span class="cal-num">${d}</span>
        <span class="cal-dots">${types.slice(0, 3).map(t => `<i class="dot d-${t}"></i>`).join('')}</span>
      </button>`;
    }
    $('calGrid').innerHTML = heads + cells;
    $('calGrid').querySelectorAll('[data-day]').forEach(btn => {
      btn.onclick = () => {
        calSelected = btn.dataset.day;
        renderCalGrid();
        renderDayDetail(calSelected);
      };
    });
  }

  function evHtml(e) {
    const tag = { moment: '点滴', mood: '心情', anniv: '纪念', today: '今天' }[e.type] || '';
    const badge = e.type === 'moment' && e.author ? whoBadge(e.author) : '';
    const head = e.type === 'anniv'
      ? `${esc(e.emoji || '')} ${esc(e.title || '')}`
      : `${esc(e.title || '')}`;
    const photos = (e.photos || []).length
      ? `<div class="cal-ev-photos">${e.photos.slice(0, 4).map(s =>
        `<img src="${esc(s)}" alt="" data-photo="${esc(s)}">`).join('')}</div>` : '';
    return `<div class="cal-ev"><span class="cal-ev-tag">${tag}</span>${badge}<b>${head}</b>
      <p>${esc(e.text || '')}</p>${photos}</div>`;
  }

  function findMood(dateKey, who) {
    return (C.moods || []).findIndex(m =>
      (m.date || '').slice(0, 10) === dateKey && (m.who || '我') === who);
  }

  function whoBadge(who) {
    const w = who || '我们';
    const cls = w === '我' ? 'me' : w === '她' ? 'her' : 'us';
    return `<span class="who-badge ${cls}">${esc(dispWho(w))}</span>`;
  }

  function moodLine(key, who, moods, canMood) {
    const rec = moods.find(m => (m.who || '我') === who);
    const isSelf = who === selfTok();
    const chips = canMood ? `<div class="mood-row">${MOODS.map(m =>
      `<button class="mood-chip${rec && rec.mood === m ? ' on' : ''}" data-mood="${m}" data-who="${who}">${m}</button>`
    ).join('')}</div>` : '';
    const state = rec
      ? `<span class="ml-now">${esc(rec.mood || '')} ${esc(rec.text || '')}</span>`
      : `<span class="ml-now empty">还没记</span>`;
    return `<div class="mood-line">
      <div class="ml-head">${whoBadge(who)}${state}</div>
      ${chips}
    </div>`;
  }

  function renderDayDetail(key) {
    if (!key) { $('calDetail').innerHTML = ''; return; }
    const all = dayMap()[key] || [];
    const moods = all.filter(e => e.type === 'mood');
    const evs = all.filter(e => e.type !== 'today' && e.type !== 'mood');
    const isToday = key === todayStr();
    const canMood = key <= todayStr();
    let html = `<div class="cd-head">
        <div class="cd-date">${esc(fmtDate(key))}</div>
        <div class="cd-week">${weekName(key)}${isToday ? ' · 今天' : ''}</div>
      </div>`;
    html += evs.map(evHtml).join('');
    if (!evs.length && !moods.length) html += '<p class="cal-hint">这天还没有记录</p>';
    if (canMood) {
      html += `<div class="cd-mood">
          <div class="cd-mood-label">${isToday ? '今天的心情' : '这天的心情'}（分开记）</div>
          ${moodLine(key, selfTok(), moods, canMood)}
          ${moodLine(key, otherTok(), moods, canMood)}
        </div>`;
    }
    $('calDetail').innerHTML = html;
    $('calDetail').querySelectorAll('[data-mood]').forEach(b => {
      b.onclick = () => {
        const who = b.dataset.who || '我';
        const idx = findMood(key, who);
        openEditor('moods', idx, { date: key, who, mood: b.dataset.mood });
      };
    });
    $('calDetail').querySelectorAll('[data-photo]').forEach(img => {
      img.onclick = () => openLightbox({ file: img.dataset.photo, caption: '' });
    });
  }

  function moodBarsFor(who) {
    const counts = {};
    (C.moods || []).forEach(m => {
      if ((m.who || '我') !== who || !m.mood) return;
      counts[m.mood] = (counts[m.mood] || 0) + 1;
    });
    const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    if (!keys.length) return '<p class="cal-hint">还没有记录</p>';
    const max = Math.max(1, ...keys.map(k => counts[k]));
    return keys.map(k => `<div class="mood-bar"><span class="mb-emoji">${esc(k)}</span>
      <i style="width:${Math.round(counts[k] / max * 100)}%"></i>
      <span class="mb-num">${counts[k]}</span></div>`).join('');
  }

  function renderMoodBlocks() {
    const st = selfTok(), ot = otherTok();
    const clsOf = t => t === '我' ? 'me' : 'her';
    const titleOf = t => t === st ? '我的心情' : dispWho(t) + '的心情';
    $('moodChart').innerHTML =
      `<div class="mood-col"><h5 class="mood-col-h ${clsOf(st)}">${titleOf(st)}</h5>${moodBarsFor(st)}</div>
       <div class="mood-col"><h5 class="mood-col-h ${clsOf(ot)}">${titleOf(ot)}</h5>${moodBarsFor(ot)}</div>`;

    const list = (C.moods || []).map((m, i) => ({ m, i }))
      .sort((a, b) => (b.m.date || '').localeCompare(a.m.date || ''));
    $('moodList').innerHTML = list.length ? list.slice(0, 60).map(({ m, i }) => `
      <div class="mood-item">
        <span class="mi-emoji">${esc(m.mood || '·')}</span>
        <div class="mi-body">
          <div class="mi-date">${whoBadge(m.who || '我')} ${esc(fmtDate(m.date))}</div>
          ${m.text ? `<div class="mi-text">${esc(m.text)}</div>` : ''}
        </div>
        ${editBtn('moods', i)}
      </div>`).join('')
      : '<p class="empty-note">还没有心情记录</p>';
  }

  function renderCalendar() {
    renderCalHero();
    renderCalGrid();
    renderDayDetail(calSelected);
    renderAnniversaries();
    renderMoodBlocks();
  }
  $('calPrev').onclick = () => { calM--; if (calM < 0) { calM = 11; calY--; } renderCalendar(); };
  $('calNext').onclick = () => { calM++; if (calM > 11) { calM = 0; calY++; } renderCalendar(); };

  /* ---------------- 04 恋爱记忆（点滴 → 成书） ---------------- */
  let memMode = 'diary';
  let memFilter = 'all';

  function renderMemories() {
    const n = (C.moments || []).length;
    if ($('memCount')) $('memCount').textContent = n;
    renderMemDiary();
    renderMemBook();
    renderMemToolbar();
    setMemMode(memMode, true);
  }

  function renderMemToolbar() {
    const box = $('memToolbar'); if (!box) return;
    if (memMode === 'diary') {
      const st = selfTok(), ot = otherTok();
      const opts = [['all', '全部'], [st, '我写的'], [ot, dispWho(ot) + '写的']];
      box.innerHTML = `<div class="mem-filter">${opts.map(([v, l]) =>
        `<button class="fchip${memFilter === v ? ' active' : ''}" data-filter="${v}">${l}</button>`).join('')}</div>
        <button class="mini-add" data-new="moments">＋ 记录今天</button>`;
      box.querySelectorAll('[data-filter]').forEach(b => {
        b.onclick = () => { memFilter = b.dataset.filter; renderMemDiary(); renderMemToolbar(); };
      });
    } else {
      box.innerHTML = `<button class="mini-add" id="memoirExport">↓ 导出 Markdown</button>
        <button class="mini-add" id="memoirPrint">⎙ 打印 / 存 PDF</button>`;
      $('memoirExport').onclick = exportMemoir;
      $('memoirPrint').onclick = () => window.print();
    }
  }

  function setMemMode(mode, silent) {
    memMode = mode;
    document.querySelectorAll('#memSeg .seg-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.seg === mode));
    const d = $('memPaneDiary'), bk = $('memPaneBook');
    if (d) d.classList.toggle('active', mode === 'diary');
    if (bk) bk.classList.toggle('active', mode === 'book');
    if (!silent) renderMemToolbar();
  }

  function renderMemDiary() {
    const box = $('momentsList'); if (!box) return;
    let list = (C.moments || []).map((m, i) => ({ m, i }))
      .sort((a, b) => (b.m.date || '').localeCompare(a.m.date || ''));
    const total = list.length;
    if (memFilter !== 'all') list = list.filter(({ m }) => (m.author || '我') === memFilter);
    if (!total) {
      box.innerHTML = '<p class="empty-note">还没有记忆，点上面的「记录今天」写下第一篇</p>';
      return;
    }
    if (!list.length) {
      box.innerHTML = `<p class="empty-note">还没有「${esc(dispWho(memFilter))}」写的记忆</p>`;
      return;
    }
    box.innerHTML = list.map(({ m, i }, n) => {
      const photos = (m.photos || []).map((src, k) =>
        `<img class="moment-photo" src="${esc(src)}" alt="" loading="lazy" data-m="${i}" data-k="${k}"
           onerror="this.onerror=null;this.src='${window.makePlaceholder(k, m.title)}'">`).join('');
      return `<article class="moment-card">
        <div class="mc-top">
          <span class="mc-date">${esc(fmtDate(m.date))}</span>
          ${whoBadge(m.author || '我')}
          <span class="mc-no">No.${pad2(list.length - n)}</span>
          ${editBtn('moments', i)}
        </div>
        <h3 class="mc-title">${esc(m.title || '')}</h3>
        <p class="mc-text">${esc(m.text || '').replace(/\n/g, '<br>')}</p>
        ${photos ? `<div class="mc-photos">${photos}</div>` : ''}
      </article>`;
    }).join('');
    box.querySelectorAll('.moment-photo').forEach(img => {
      img.onclick = () => {
        const m = (C.moments || [])[+img.dataset.m];
        if (m && m.photos && m.photos[+img.dataset.k]) {
          openLightbox({ file: m.photos[+img.dataset.k], caption: m.title, date: m.date });
        }
      };
    });
  }

  /* ---------------- 05 照片墙（弧形长廊） ---------------- */
  let wallStarted = false, wallDirty = false;

  function wallCountText() {
    const n = (C.photos || []).length;
    if (!n) return '还没有照片 · 点「＋ 添加照片」挂上墙';
    const suffix = cloudOn() ? ' · 已开云同步' : '';
    return `${n} 张照片 · 拖着看，点开可放大/删除${suffix}`;
  }
  function startWall() {
    if (!window.PhotoWall) return false;
    const canvas = $('wallCanvas');
    if (!canvas) return false;
    // 视图刚切过来时可能还没完成布局，宽度为 0 就先返回 false 让调用方重试
    if (!canvas.getBoundingClientRect().width) { wallDirty = true; return false; }
    window.PhotoWall(canvas, C.photos || [], {
      onDelete: (idx, item) => {
        if (!confirm('确定删掉这张照片吗？')) return;
        const list = C.photos || [];
        if (idx < 0 || idx >= list.length) return;
        list.splice(idx, 1);            // 只删配置里的引用，云端文件保留（可能别的设备还在用）
        saveConfig();                   // 存本机 + 自动推送云端
        const cc = $('universeCount'); if (cc) cc.textContent = wallCountText();
        wallDirty = true;
        startWall();
        toast(cloudOn() ? '已删除，并同步到所有设备' : '已删除（本机）');
      }
    });
    wallStarted = true; wallDirty = false;
    return true;
  }
  function updateWallSyncBtn() {
    const b = $('wallSyncBtn'); if (!b) return;
    if (cloudOn()) {
      b.textContent = '☁ 已开启多设备同步';
      b.classList.add('on');
      b.onclick = null;
    } else {
      b.textContent = '☁ 开启多设备同步';
      b.classList.remove('on');
      b.onclick = () => {
        const code = prompt('输入同步口令后，网页里加的照片在所有设备都能看到。\n口令在「管理设置 → 云同步」里也能填：');
        if (!code || !code.trim()) return;
        cloudSetToken(code);
        toast('正在连接云端…');
        cloudPull(true).then(got => {
          if (got) { toast('已连接，照片会自动同步到所有设备'); }
          else if (CLOUD.status === 'ok') { cloudPushNow(true); toast('已连接云端'); }
          else { toast('连不上：' + (CLOUD.lastError || '检查口令或网络')); }
          const c = $('universeCount'); if (c) c.textContent = wallCountText();
          updateWallSyncBtn();
        });
      };
    }
  }
  function renderWall() {
    $('finalMessage').textContent = C.finalMessage || '';
    const c = $('universeCount'); if (c) c.textContent = wallCountText();
    updateWallSyncBtn();
    if (!wallStarted || wallDirty) {
      // 先当场启动（能立即出画面），实在不行再排到下一帧
      if (!startWall()) requestAnimationFrame(startWall);
    }
  }
  function bindUniverseUpload() {
    const inp = $('universeUpload'); if (!inp) return;
    inp.onchange = () => {
      const files = [...inp.files].filter(f => f.type.startsWith('image/'));
      if (!files.length) return;
      toast('正在处理照片…');
      Promise.all(files.map(fileToImage)).then(urls => {
        C.photos = C.photos || [];
        urls.filter(Boolean).forEach(url => C.photos.push({ file: url, caption: '', date: todayStr() }));
        saveConfig(); inp.value = '';
        const cc = $('universeCount'); if (cc) cc.textContent = wallCountText();
        wallDirty = true; startWall();
        const n = urls.filter(Boolean).length;
        if (cloudOn()) {
          toast(`已添加 ${n} 张照片，正在同步到所有设备`);
        } else {
          toast(`已添加 ${n} 张照片（只在这台设备）。想在她手机也看到：去「管理设置 → 云同步」填口令开启`);
        }
      });
    };
  }

  /* ---------------- 05 心情（已并入「恋爱日历」） ---------------- */
  const MOODS = ['🥰', '😊', '😌', '😐', '🥲', '😔', '😤', '😴', '🤒', '🥳'];

  /* ---------------- 07 悄悄话 ---------------- */
  function renderLetters() {
    const box = $('letterList');
    const list = (C.letters || []).map((l, i) => ({ l, i }))
      .sort((a, b) => (b.l.date || '').localeCompare(a.l.date || ''));
    box.innerHTML = list.length ? list.map(({ l, i }) => `
      <article class="letter">
        <div class="letter-top"><span class="letter-date">${esc(fmtDate(l.date))}</span>
          ${whoBadge(l.from || '我')}${editBtn('letters', i)}</div>
        <h3>${esc(l.title || '')}</h3>
        <p>${esc(l.text || '').replace(/\n/g, '<br>')}</p>
      </article>`).join('')
      : '<p class="empty-note">还没有悄悄话，点「写一封」说点什么吧</p>';
  }

  /* ---------------- 06 恋爱记忆 · 成书 ---------------- */
  function memoirMarkdown() {
    const ms = (C.moments || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    let md = `# ${selfName()} & ${otherName()} 的恋爱记忆\n\n`;
    md += `从 ${fmtDate(C.startDate)} 开始 · 共 ${ms.length} 篇\n\n`;
    let year = null;
    ms.forEach(m => {
      const d = parseDate(m.date);
      const y = d ? d.getFullYear() : '';
      if (y !== year) { year = y; md += `\n## ${y} 年\n\n`; }
      md += `### ${fmtDate(m.date)} · ${m.title || ''}\n\n${m.text || ''}\n\n`;
      if ((m.photos || []).length) md += `_（这天有 ${m.photos.length} 张照片）_\n\n`;
    });
    if ((C.letters || []).length) {
      md += `\n## 悄悄话\n\n`;
      C.letters.forEach(l => { md += `### ${fmtDate(l.date)} · ${l.title || ''}\n\n${l.text || ''}\n\n`; });
    }
    return md;
  }

  function renderMemBook() {
    const ms = (C.moments || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const box = $('memoirBody'); if (!box) return;
    if (!ms.length) {
      box.innerHTML = '<p class="empty-note">还没有记忆可以装订，先去「点滴」写几篇</p>';
      return;
    }
    let html = `<div class="memoir-cover">
      <div class="memoir-title">${esc(selfName())} &amp; ${esc(otherName())}</div>
      <div class="memoir-sub">我们的恋爱记忆</div>
      <div class="memoir-meta">从 ${esc(fmtDate(C.startDate))} 开始 · 共 ${ms.length} 篇 · 由「恋爱点滴」自动装订</div>
    </div>`;
    let year = null;
    ms.forEach(m => {
      const d = parseDate(m.date);
      const y = d ? d.getFullYear() : '—';
      if (y !== year) {
        if (year !== null) html += '</div>';
        year = y;
        html += `<div class="memoir-year"><h3>${y} 年</h3>`;
      }
      html += `<div class="memoir-entry">
        <div class="me-date">${esc(fmtDate(m.date))}</div>
        <h4>${esc(m.title || '')}</h4>
        <p>${esc(m.text || '').replace(/\n/g, '<br>')}</p>
        ${(m.photos || []).length ? `<div class="me-photos">${m.photos.map(s =>
        `<img src="${esc(s)}" alt="">`).join('')}</div>` : ''}
      </div>`;
    });
    if (year !== null) html += '</div>';
    box.innerHTML = html;
  }

  function exportMemoir() {
    const text = memoirMarkdown();
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '我们的恋爱记忆.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('已导出 Markdown，可以自己保存或打印');
  }

  /* ---------------- 09 恋爱清单 ---------------- */
  function renderChecklist() {
    const box = $('checklist'), list = C.checklist || [];
    const done = list.filter(x => x.done).length;
    $('checklistStat').textContent = `已完成 ${done} / ${list.length} 件 —— 剩下的，慢慢和你一起完成`;
    const bar = $('checkBar');
    if (bar) bar.style.width = (list.length ? Math.round(done / list.length * 100) : 0) + '%';

    box.innerHTML = list.length ? list.map((x, i) => `
      <label class="check-item ${x.done ? 'done' : ''}">
        <input type="checkbox" data-i="${i}" ${x.done ? 'checked' : ''}>
        <span class="check-box">${x.done ? '✓' : ''}</span>
        <span class="check-text">${esc(x.text)}</span>
        ${editBtn('checklist', i)}
      </label>`).join('')
      : '<p class="empty-note">还没有想做的事，点「加一件事」开始吧</p>';

    box.querySelectorAll('input[type=checkbox]').forEach(inp => {
      inp.onchange = () => {
        C.checklist[+inp.dataset.i].done = inp.checked;
        saveConfig(); renderChecklist();
        toast(inp.checked ? '又完成一件，真好' : '已移回待办');
      };
    });
    box.querySelectorAll('[data-edit]').forEach(el => {
      el.onclick = e => { e.preventDefault(); e.stopPropagation(); const [l, i] = el.dataset.edit.split(':'); openEditor(l, +i); };
    });
  }

  /* ---------------- 10 心愿单 ---------------- */
  function renderWishlist() {
    const list = (C.wishes || []).map((w, i) => ({ w, i }));
    const done = list.filter(x => x.w.done).length;
    const total = list.reduce((s, x) => s + (Number(x.w.price) || 0), 0);
    $('wishStat').textContent = `共 ${list.length} 个心愿 · 已实现 ${done} 个` +
      (total ? ` · 预算合计 ¥${total}` : '');

    const cats = {};
    list.forEach(({ w, i }) => {
      const c = w.category || '其他';
      (cats[c] = cats[c] || []).push({ w, i });
    });
    const order = ['礼物', '想去的地方', '想做的事', '其他'];
    const keys = order.filter(k => cats[k]).concat(Object.keys(cats).filter(k => !order.includes(k)));

    $('wishList').innerHTML = keys.length ? keys.map(k => `
      <div class="wish-group">
        <h4 class="wish-cat">${esc(k)}</h4>
        ${cats[k].map(({ w, i }) => `
          <div class="wish-item ${w.done ? 'done' : ''}">
            <button class="wish-check" data-wish="${i}">${w.done ? '✓' : ''}</button>
            <div class="wish-body">
              <div class="wish-text">${w.who ? whoBadge(w.who) : ''}${esc(w.text || '')}</div>
              <div class="wish-meta">${w.price ? '¥' + w.price : ''}${w.date ? ' · ' + esc(fmtDate(w.date)) : ''}</div>
            </div>
            ${editBtn('wishes', i)}
          </div>`).join('')}
      </div>`).join('')
      : '<p class="empty-note">还没有心愿，点「添一个心愿」</p>';

    $('wishList').querySelectorAll('[data-wish]').forEach(btn => {
      btn.onclick = () => {
        const i = +btn.dataset.wish;
        C.wishes[i].done = !C.wishes[i].done;
        if (C.wishes[i].done && !C.wishes[i].date) C.wishes[i].date = todayStr();
        saveConfig(); renderWishlist();
        if (C.wishes[i].done) { confetti(); toast('又一个心愿实现了'); }
      };
    });
  }

  /* ---------------- 11 我们的歌 ---------------- */
  function renderSongs() {
    const list = (C.songs || []).map((s, i) => ({ s, i }));
    $('songList').innerHTML = list.length ? list.map(({ s, i }) => `
      <div class="song-item">
        <div class="song-icon">♪</div>
        <div class="song-body">
          <div class="song-title">${esc(s.title || '')}</div>
          <div class="song-artist">${esc(s.artist || '')}</div>
          ${s.why ? `<div class="song-why">${esc(s.why)}</div>` : ''}
        </div>
        ${s.url ? `<a class="song-play" href="${esc(s.url)}" target="_blank" rel="noopener">播放 ↗</a>` : ''}
        ${editBtn('songs', i)}
      </div>`).join('')
      : '<p class="empty-note">还没有歌，点「加一首歌」</p>';
  }

  /* ---------------- 12 一起看的电影 ---------------- */
  function renderMovies() {
    const list = (C.movies || []).map((m, i) => ({ m, i }));
    const seen = list.filter(x => x.m.status === '已看').length;
    $('movieStat').textContent = `共 ${list.length} 部 · 已看完 ${seen} 部`;
    const order = ['想看', '在看', '已看'];
    const groups = {};
    list.forEach(({ m, i }) => {
      const s = m.status || '想看';
      (groups[s] = groups[s] || []).push({ m, i });
    });
    const keys = order.filter(k => groups[k]).concat(Object.keys(groups).filter(k => !order.includes(k)));

    $('movieList').innerHTML = keys.length ? keys.map(k => `
      <div class="movie-group">
        <h4 class="wish-cat">${esc(k)} · ${groups[k].length}</h4>
        <div class="movie-grid">
          ${groups[k].map(({ m, i }) => `
            <div class="movie-card">
              <div class="movie-poster">${esc((m.title || '?').slice(0, 1))}</div>
              <div class="movie-info">
                <div class="movie-title">${esc(m.title || '')}</div>
                <div class="movie-stars">${'★'.repeat(Math.max(0, Math.min(5, Number(m.rating) || 0)))}${'☆'.repeat(Math.max(0, 5 - (Number(m.rating) || 0)))}</div>
                ${m.note ? `<div class="movie-note">${esc(m.note)}</div>` : ''}
              </div>
              ${editBtn('movies', i)}
            </div>`).join('')}
        </div>
      </div>`).join('')
      : '<p class="empty-note">还没有电影，点「加一部」</p>';
  }

  /* ---------------- 13 问答 ---------------- */
  let qi = 0, correct = 0;
  function renderQuiz() {
    $('quizTitle').textContent = (C.quiz && C.quiz.title) || '关于我们的小问答';
    $('quizSubtitle').textContent = (C.quiz && C.quiz.subtitle) || '';
    qi = 0; correct = 0;
    const prog = $('progress'); prog.innerHTML = '';
    (C.quiz.questions || []).forEach(() => prog.appendChild(document.createElement('i')));
    renderQuestion();
  }
  function renderQuestion() {
    const card = $('quizCard'), prog = $('progress');
    const qs = (C.quiz && C.quiz.questions) || [];
    if (!qs.length) { card.innerHTML = '<p class="empty-note">还没有题目，去「管理设置」里加几道</p>'; return; }
    if (qi >= qs.length) return showResult();
    const q = qs[qi];
    card.innerHTML = `<div class="quiz-q">${qi + 1}. ${esc(q.q)}</div>
      <div class="options">${(q.options || []).map((o, i) =>
        `<button class="option" data-i="${i}">${esc(o)}</button>`).join('')}</div>
      <div class="hint" id="hint"></div>`;
    card.querySelectorAll('.option').forEach(btn => btn.onclick = () => answer(+btn.dataset.i, btn, q));
    [...prog.children].forEach((el, i) => el.classList.toggle('done', i < correct));
  }
  function answer(i, btn, q) {
    if (btn.classList.contains('correct') || btn.classList.contains('wrong')) return;
    const hint = $('hint');
    if (i === Number(q.answer)) {
      btn.classList.add('correct'); correct++;
      hint.textContent = '答对啦！';
      if ($('progress').children[qi]) $('progress').children[qi].classList.add('done');
      setTimeout(() => { qi++; renderQuestion(); }, 900);
    } else {
      btn.classList.add('wrong');
      hint.textContent = q.hint || (C.quiz && C.quiz.wrongHint) || '';
    }
  }
  function showResult() {
    const qs = (C.quiz && C.quiz.questions) || [];
    const perfect = correct === qs.length;
    $('quizCard').innerHTML = `<div class="result-card">
      <div class="big">${perfect ? '✦' : '◇'}</div>
      <p>${perfect ? esc((C.quiz && C.quiz.allCorrect) || '全对了') : `答对了 ${correct}/${qs.length} 题，但你知道我最喜欢你。`}</p>
      ${perfect ? '<p style="font-size:.85rem;color:var(--muted);margin-top:14px">去「照片墙」看看 ✨</p>' : ''}
    </div>`;
    if (perfect) confetti();
  }

  /* ---------------- 14 记忆翻牌 ---------------- */
  const MEMO_EMOJI = ['🌙', '⭐', '🌸', '☕', '🎧', '🧸', '🍰', '🌈', '🐳', '🕯', '🍒', '🎈'];
  let memState = null;

  function newMemory() {
    const photoPool = (C.photos || []).filter(p => p && p.file).map(p => p.file).slice(0, 6);
    const pool = photoPool.length >= 6
      ? photoPool.map(src => ({ type: 'img', src }))
      : MEMO_EMOJI.slice(0, 6).map(s => ({ type: 'emoji', src: s }));
    const cards = pool.concat(pool)
      .map((c, i) => ({ key: pool.findIndex(x => x.src === c.src), type: c.type, src: c.src, open: false, done: false, id: i }));
    shuffle(cards);
    memState = { cards, flipped: [], moves: 0, lock: false, matched: 0 };
    drawMemory();
  }
  function drawMemory() {
    if (!memState) return;
    $('memoryStat').textContent = `步数 ${memState.moves} · 配对 ${memState.matched}/6`;
    $('memoryGrid').innerHTML = memState.cards.map((c, i) => `
      <button class="mem-card ${c.open || c.done ? 'open' : ''} ${c.done ? 'done' : ''}" data-c="${i}">
        <span class="mem-face mem-back">✦</span>
        <span class="mem-face mem-front">${c.type === 'img'
        ? `<img src="${esc(c.src)}" alt="">`
        : esc(c.src)}</span>
      </button>`).join('');
    $('memoryGrid').querySelectorAll('[data-c]').forEach(btn => {
      btn.onclick = () => flipCard(+btn.dataset.c);
    });
    if (memState.matched === 6) {
      $('memoryStat').textContent = `全部配对！用了 ${memState.moves} 步`;
    }
  }
  function flipCard(i) {
    const s = memState;
    if (!s || s.lock) return;
    const c = s.cards[i];
    if (!c || c.open || c.done) return;
    c.open = true;
    s.flipped.push(i);
    drawMemory();
    if (s.flipped.length === 2) {
      s.moves++;
      const [a, b] = s.flipped;
      if (s.cards[a].src === s.cards[b].src) {
        s.cards[a].done = s.cards[b].done = true;
        s.cards[a].open = s.cards[b].open = false;
        s.flipped = []; s.matched++;
        drawMemory();
        if (s.matched === 6) { confetti(); toast('全部配对成功！'); }
      } else {
        s.lock = true;
        setTimeout(() => {
          s.cards[a].open = s.cards[b].open = false;
          s.flipped = []; s.lock = false;
          drawMemory();
        }, 700);
      }
    }
  }
  function renderMemory() { if (!memState) newMemory(); else drawMemory(); }
  $('memoryRestart').onclick = () => { newMemory(); toast('重新开始'); };

  /* ---------------- 15 命运转盘 ---------------- */
  let wheelRot = 0, wheelSpinning = false;
  function wheelOptions() {
    return (C.wheelOptions || []).map(o => (typeof o === 'string' ? o : o.text)).filter(Boolean);
  }
  function renderWheel() {
    const opts = wheelOptions(), disc = $('wheelDisc');
    if (!opts.length) {
      disc.style.background = 'radial-gradient(circle,#2a3038,#12151a)';
      disc.innerHTML = '<span class="wheel-empty">还没有选项</span>';
      return;
    }
    const n = opts.length, step = 360 / n;
    const shades = ['#e8ebef', '#c8ced6', '#9aa3ae', '#d8dee7', '#aeb6c1', '#6b7480'];
    disc.style.background = 'conic-gradient(' +
      opts.map((_, i) => `${shades[i % shades.length]} ${i * step}deg ${(i + 1) * step}deg`).join(',') + ')';
    disc.innerHTML = opts.map((o, i) => {
      const a = i * step + step / 2;
      return `<span class="wheel-label" style="transform:translate(-50%,-50%) rotate(${a}deg) translateY(-96px) rotate(${-a}deg)">${esc(o)}</span>`;
    }).join('');
  }
  $('wheelSpin').onclick = () => {
    const opts = wheelOptions();
    if (!opts.length) return toast('先去管理里加几个选项');
    if (wheelSpinning) return;
    wheelSpinning = true;
    const n = opts.length, step = 360 / n;
    const t = Math.floor(Math.random() * n);
    const center = t * step + step / 2;
    const need = ((-(center + wheelRot)) % 360 + 360) % 360;
    wheelRot += 360 * 5 + need;
    const disc = $('wheelDisc');
    disc.style.transition = 'transform 4s cubic-bezier(.16,.72,.16,1)';
    disc.style.transform = `rotate(${wheelRot}deg)`;
    $('wheelResult').textContent = '转…';
    setTimeout(() => {
      $('wheelResult').textContent = opts[t];
      wheelSpinning = false;
      confetti();
    }, 4100);
  };

  /* ---------------- 16 恋爱签（我和她各抽各的） ---------------- */
  const LUCK_CAPS = { me: 'Me', her: 'Her' };

  function luckKey(side) { return 'love_luck_' + side + '_' + todayStr(); }

  function paintLuck(side, idx, pop) {
    const cap = LUCK_CAPS[side];
    const lv = $('luckLevel' + cap), tx = $('luckText' + cap), stick = $('luckStick' + cap), btn = $('luckDraw' + cap);
    if (!lv || !tx || !stick) return;
    const list = C.lucks || [];
    const it = idx >= 0 ? list[idx] : null;
    if (!it) {
      lv.textContent = '—';
      tx.textContent = '还没有抽';
      stick.classList.remove('open');
      if (btn) btn.textContent = '抽 签';
      return;
    }
    lv.textContent = it.level || '·';
    tx.textContent = it.text || '';
    stick.classList.add('open');
    if (btn) btn.textContent = '今天的签';
    if (pop) { stick.classList.remove('shake'); void stick.offsetWidth; stick.classList.add('shake'); }
  }

  function luckOf(side) {
    const today = todayStr();
    C.luckDraws = C.luckDraws || {};
    const day = C.luckDraws[today];
    if (day && day[side] != null) return day[side];
    // 兼容以前存在本机的抽签记录
    let old = null;
    try { old = localStorage.getItem(luckKey(side)); } catch (e) { }
    return (old !== null && old !== '' && old !== undefined) ? +old : -1;
  }

  function renderLuck() {
    ['me', 'her'].forEach(side => paintLuck(side, luckOf(side)));
  }

  function drawLuck(side) {
    const list = C.lucks || [];
    if (!list.length) return toast('还没有签文，去管理里加几条');
    if (luckOf(side) >= 0) {
      paintLuck(side, luckOf(side));
      toast('这一签今天已经抽过了，明天再来');
      return;
    }
    const i = Math.floor(Math.random() * list.length);
    const today = todayStr();
    C.luckDraws = C.luckDraws || {};
    C.luckDraws[today] = C.luckDraws[today] || {};
    C.luckDraws[today][side] = i;
    // 只保留最近 30 天，避免配置无限增长
    const days = Object.keys(C.luckDraws).sort().slice(-30);
    const trimmed = {};
    days.forEach(d => { trimmed[d] = C.luckDraws[d]; });
    C.luckDraws = trimmed;
    try { localStorage.setItem(luckKey(side), String(i)); } catch (e) { }
    saveConfig();
    paintLuck(side, i, true);
    confetti();
    if (window.LoveFeatures) window.LoveFeatures.render('luck');
  }

  const luckMeBtn = $('luckDrawMe'), luckHerBtn = $('luckDrawHer');
  if (luckMeBtn) luckMeBtn.onclick = () => drawLuck('me');
  if (luckHerBtn) luckHerBtn.onclick = () => drawLuck('her');

  /* ---------------- 通用内容清单定义 ---------------- */
  const LISTS = {
    anniversaries: {
      name: '纪念日', label: x => `${x.emoji || '✧'} ${x.title || x.date || ''}`,
      fields: [{ k: 'date', l: '日期', t: 'date' }, { k: 'title', l: '名称' }, { k: 'emoji', l: '图标（一个符号）' },
      { k: 'who', l: '属于谁', t: 'select', opts: ['我们', '我', '她'] },
      { k: 'repeat', l: '重复：yearly 每年 / once 一次' }, { k: 'desc', l: '描述', t: 'textarea' }],
      blank: () => ({ date: todayStr(), title: '新纪念日', emoji: '✧', who: '我们', repeat: 'once', desc: '' }),
      items: () => C.anniversaries || (C.anniversaries = [])
    },
    countdowns: {
      name: '倒计时', label: x => `${x.emoji || '⏳'} ${x.title || x.date || ''}`,
      fields: [{ k: 'date', l: '日期', t: 'date' }, { k: 'title', l: '名称' }, { k: 'emoji', l: '图标' },
      { k: 'desc', l: '描述', t: 'textarea' }],
      blank: () => ({ date: todayStr(), title: '新的倒计时', emoji: '⏳', desc: '' }),
      items: () => C.countdowns || (C.countdowns = [])
    },
    moments: {
      name: '恋爱点滴', label: x => `${x.author || '我'}·${x.date || ''} ${x.title || ''}`,
      fields: [{ k: 'date', l: '日期', t: 'date' }, { k: 'title', l: '标题' },
      { k: 'author', l: '谁写的', t: 'select', opts: ['我', '她'] },
      { k: 'text', l: '那天发生了什么', t: 'textarea' }, { k: 'photos', l: '照片', t: 'images' }],
      blank: () => ({ date: todayStr(), title: '', author: '我', text: '', photos: [] }),
      items: () => C.moments || (C.moments = [])
    },
    moods: {
      name: '心情', label: x => `${x.who || '我'} ${x.mood || '·'} ${x.date || ''}`,
      fields: [{ k: 'date', l: '日期', t: 'date' },
      { k: 'who', l: '这是谁的心情', t: 'select', opts: ['我', '她'] },
      { k: 'mood', l: '心情（一个表情）' },
      { k: 'text', l: '一句话', t: 'textarea' }],
      blank: () => ({ date: todayStr(), who: '我', mood: '😊', text: '' }),
      items: () => C.moods || (C.moods = [])
    },
    letters: {
      name: '悄悄话', label: x => `${x.from || '我'}·${x.date || ''} ${x.title || ''}`,
      fields: [{ k: 'date', l: '日期', t: 'date' }, { k: 'title', l: '标题' },
      { k: 'from', l: '谁写的', t: 'select', opts: ['我', '她'] },
      { k: 'text', l: '内容', t: 'textarea' }],
      blank: () => ({ date: todayStr(), title: '', from: '我', text: '' }),
      items: () => C.letters || (C.letters = [])
    },
    checklist: {
      name: '恋爱清单', label: x => `${x.done ? '✓ ' : ''}${x.text || ''}`,
      fields: [{ k: 'text', l: '想做的事' }, { k: 'done', l: '已完成', t: 'bool' }],
      blank: () => ({ text: '', done: false }),
      items: () => C.checklist || (C.checklist = [])
    },
    wishes: {
      name: '心愿', label: x => `${x.who && x.who !== '我们' ? x.who + '·' : ''}${x.done ? '✓ ' : ''}${x.text || ''}`,
      fields: [{ k: 'text', l: '心愿' }, { k: 'category', l: '分类：礼物 / 想去的地方 / 想做的事' },
      { k: 'who', l: '是谁的心愿', t: 'select', opts: ['我们', '我', '她'] },
      { k: 'price', l: '预算（可空）', t: 'number' }, { k: 'done', l: '已实现', t: 'bool' },
      { k: 'date', l: '实现日期', t: 'date' }],
      blank: () => ({ text: '', category: '想做的事', who: '我们', price: 0, done: false, date: '' }),
      items: () => C.wishes || (C.wishes = [])
    },
    songs: {
      name: '歌', label: x => `${x.title || ''} ${x.artist || ''}`,
      fields: [{ k: 'title', l: '歌名' }, { k: 'artist', l: '歌手' },
      { k: 'why', l: '为什么是这首歌', t: 'textarea' }, { k: 'url', l: '链接（可空）' }],
      blank: () => ({ title: '', artist: '', why: '', url: '' }),
      items: () => C.songs || (C.songs = [])
    },
    movies: {
      name: '电影', label: x => `${x.title || ''} ${x.status || ''}`,
      fields: [{ k: 'title', l: '片名' }, { k: 'status', l: '状态：想看 / 在看 / 已看' },
      { k: 'rating', l: '评分 0-5', t: 'number' }, { k: 'note', l: '一句话', t: 'textarea' }],
      blank: () => ({ title: '', status: '想看', rating: 0, note: '' }),
      items: () => C.movies || (C.movies = [])
    },
    quotes: {
      name: '情话', label: x => (x.text || '').slice(0, 18),
      fields: [{ k: 'text', l: '情话', t: 'textarea' }, { k: 'by', l: '署名' }],
      blank: () => ({ text: '', by: '我' }),
      items: () => C.quotes || (C.quotes = [])
    },
    lucks: {
      name: '签文', label: x => `${x.level || ''} ${(x.text || '').slice(0, 14)}`,
      fields: [{ k: 'level', l: '等级（大吉 / 中吉 / 小吉）' }, { k: 'text', l: '签文', t: 'textarea' }],
      blank: () => ({ level: '小吉', text: '' }),
      items: () => C.lucks || (C.lucks = [])
    },
    wheelOptions: {
      name: '转盘选项', label: x => (typeof x === 'string' ? x : x.text) || '',
      fields: [{ k: 'text', l: '选项' }],
      blank: () => ({ text: '' }),
      items: () => C.wheelOptions || (C.wheelOptions = [])
    },
    photos: {
      name: '照片', label: x => (x.caption || '').slice(0, 14) || '照片',
      fields: [{ k: 'file', l: '照片', t: 'image' }, { k: 'caption', l: '一句话' },
      { k: 'date', l: '日期', t: 'date' }],
      blank: () => ({ file: '', caption: '', date: todayStr() }),
      items: () => C.photos || (C.photos = [])
    },
    quizQuestions: {
      name: '问答题', label: x => (x.q || '').slice(0, 18),
      fields: [{ k: 'q', l: '题目' }, { k: 'options', l: '选项（每行一个）', t: 'lines' },
      { k: 'answer', l: '正确答案是第几个（从 0 开始）', t: 'number' }, { k: 'hint', l: '答错时提示' }],
      blank: () => ({ q: '', options: ['选项一', '选项二'], answer: 0, hint: '' }),
      items: () => C.quiz.questions || (C.quiz.questions = [])
    },
    capsules: {
      name: '时间胶囊', label: x => `${x.emoji || '💌'} ${x.title || ''}`,
      fields: [{ k: 'title', l: '标题' }, { k: 'from', l: '谁写的', t: 'select', opts: ['我', '她'] },
      { k: 'emoji', l: '封印图标（一个符号）' }, { k: 'openDate', l: '哪天能拆开', t: 'date' },
      { k: 'text', l: '信的内容', t: 'textarea' }],
      blank: () => ({ title: '', from: '我', emoji: '💌', openDate: todayStr(), text: '' }),
      items: () => C.capsules || (C.capsules = [])
    },
    places: {
      name: '去过的地方', label: x => `📍 ${x.place || ''}`,
      fields: [{ k: 'place', l: '地名' }, { k: 'date', l: '哪天去的', t: 'date' },
      { k: 'x', l: '地图横向位置 0-100', t: 'number' }, { k: 'y', l: '地图纵向位置 0-100', t: 'number' },
      { k: 'note', l: '那次我们…', t: 'textarea' }],
      blank: () => ({ place: '', date: todayStr(), x: 50, y: 50, note: '' }),
      items: () => C.places || (C.places = [])
    },
    achievements: {
      name: '成就徽章', label: x => `${x.icon || '🏅'} ${x.title || ''}${x.date ? ' ✓' : ''}`,
      fields: [{ k: 'icon', l: '图标（一个符号）' }, { k: 'title', l: '成就名' },
      { k: 'desc', l: '达成条件 / 说明', t: 'textarea' }, { k: 'date', l: '达成日期（留空=未解锁）', t: 'date' }],
      blank: () => ({ icon: '🏅', title: '', desc: '', date: '' }),
      items: () => C.achievements || (C.achievements = [])
    },
    notes: {
      name: '留言板', label: x => `${x.from || '我'}：${(x.text || '').slice(0, 12)}`,
      fields: [{ k: 'from', l: '谁留的', t: 'select', opts: ['我', '她'] },
      { k: 'text', l: '内容', t: 'textarea' }, { k: 'date', l: '时间', t: 'date' }],
      blank: () => ({ from: '我', text: '', date: todayStr() }),
      items: () => C.notes || (C.notes = [])
    }
  };

  /* ---------------- 通用编辑器 ---------------- */
  let editing = null;

  function openEditor(listKey, index, preset) {
    const def = LISTS[listKey];
    if (!def) return;
    const items = def.items();
    const isNew = index < 0;
    if (!isNew && !items[index]) return;
    const draft = Object.assign(
      isNew ? clone(def.blank ? def.blank() : {}) : clone(items[index]),
      preset || {}
    );
    editing = { listKey, index, draft, isNew, def };
    $('editorTitle').textContent = (isNew ? '添加' : '编辑') + ' · ' + def.name;
    $('editorDelete').style.display = isNew ? 'none' : '';
    renderEditorFields();
    $('editor').classList.add('show');
  }
  function closeEditor() { $('editor').classList.remove('show'); editing = null; }

  function renderEditorFields() {
    if (!editing) return;
    const { def, draft } = editing;
    $('editorFields').innerHTML = def.fields.map(f => {
      const id = 'ef_' + f.k;
      const v = draft[f.k];
      if (f.t === 'textarea') {
        return `<label class="ef"><span>${esc(f.l)}</span><textarea id="${id}" data-f="${f.k}">${esc(v || '')}</textarea></label>`;
      }
      if (f.t === 'bool') {
        return `<label class="ef ef-bool"><input type="checkbox" id="${id}" data-f="${f.k}" ${v ? 'checked' : ''}><span>${esc(f.l)}</span></label>`;
      }
      if (f.t === 'number') {
        return `<label class="ef"><span>${esc(f.l)}</span><input type="number" id="${id}" data-f="${f.k}" value="${esc(v == null ? '' : v)}"></label>`;
      }
      if (f.t === 'select') {
        const opts = (f.opts || []).slice();
        const cur = v == null ? '' : String(v);
        if (cur && opts.indexOf(cur) < 0) opts.unshift(cur);
        return `<label class="ef"><span>${esc(f.l)}</span><select id="${id}" data-f="${f.k}">${
          opts.map(o => `<option value="${esc(o)}"${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('')
          }</select></label>`;
      }
      if (f.t === 'lines') {
        const txt = Array.isArray(v) ? v.join('\n') : (v || '');
        return `<label class="ef"><span>${esc(f.l)}</span><textarea id="${id}" data-f="${f.k}" data-lines="1">${esc(txt)}</textarea></label>`;
      }
      if (f.t === 'image') {
        return `<div class="ef ef-image">
          <span>${esc(f.l)}</span>
          <div class="ef-img-box">${v ? `<img src="${esc(v)}" alt="">` : '<div class="ef-img-empty">还没有照片</div>'}</div>
          <div class="ef-img-actions">
            <label class="mpe-upload">＋ 选择照片<input type="file" accept="image/*" data-img="1" data-field="${f.k}"></label>
            ${v ? `<button type="button" class="btn-s danger small" data-imgclear="${f.k}">清除</button>` : ''}
          </div>
        </div>`;
      }
      if (f.t === 'images') {
        const arr = Array.isArray(v) ? v : [];
        return `<div class="ef ef-image">
          <span>${esc(f.l)}（可多选）</span>
          <div class="ef-thumbs">${arr.map((src, k) => `<div class="ef-thumb"><img src="${esc(src)}" alt="">
            <button type="button" class="mpe-del" data-imgdel="${f.k}:${k}">×</button></div>`).join('') ||
          '<div class="ef-img-empty">还没有照片</div>'}</div>
          <div class="ef-img-actions"><label class="mpe-upload">＋ 添加照片
            <input type="file" accept="image/*" multiple data-img="1" data-field="${f.k}"></label></div>
        </div>`;
      }
      return `<label class="ef"><span>${esc(f.l)}</span><input type="text" id="${id}" data-f="${f.k}" value="${esc(v == null ? '' : v)}"></label>`;
    }).join('');

    // 普通字段即时写入 draft
    $('editorFields').querySelectorAll('[data-f]').forEach(inp => {
      const k = inp.dataset.f;
      const handler = () => {
        if (inp.type === 'checkbox') draft[k] = inp.checked;
        else if (inp.dataset.lines) draft[k] = inp.value.split('\n').map(s => s.trim()).filter(Boolean);
        else if (inp.type === 'number') draft[k] = inp.value === '' ? 0 : Number(inp.value);
        else draft[k] = inp.value;
      };
      inp.oninput = handler;
      inp.onchange = handler;
    });
    // 单图清除
    $('editorFields').querySelectorAll('[data-imgclear]').forEach(btn => {
      btn.onclick = () => { draft[btn.dataset.imgclear] = ''; renderEditorFields(); };
    });
    // 多图删除
    $('editorFields').querySelectorAll('[data-imgdel]').forEach(btn => {
      btn.onclick = () => {
        const [field, k] = btn.dataset.imgdel.split(':');
        if (Array.isArray(draft[field])) draft[field].splice(+k, 1);
        renderEditorFields();
      };
    });
    // 上传
    $('editorFields').querySelectorAll('input[data-img]').forEach(inp => {
      inp.onchange = () => {
        const files = [...inp.files].filter(f => f.type.startsWith('image/'));
        if (!files.length) return;
        const field = inp.dataset.field;
        const multi = field === 'photos';
        toast('正在处理照片…');
        Promise.all(files.map(fileToImage)).then(urls => {
          const ok = urls.filter(Boolean);
          if (multi) draft[field] = (Array.isArray(draft[field]) ? draft[field] : []).concat(ok);
          else draft[field] = ok[0] || '';
          renderEditorFields();
          ok.length && toast(cloudOn()
            ? `已加入 ${ok.length} 张，正在同步到所有设备`
            : `已加入 ${ok.length} 张（只在这台设备，开启云同步可让所有设备看到）`);
        });
      };
    });
  }

  $('editorSave').onclick = () => {
    if (!editing) return;
    const { listKey, index, draft, isNew } = editing;
    const items = LISTS[listKey].items();
    if (isNew) items.push(draft); else items[index] = draft;
    saveConfig(); closeEditor();
    afterEdit();
    toast(isNew ? '已添加' : '已保存');
  };
  $('editorCancel').onclick = closeEditor;
  $('editorDelete').onclick = () => {
    if (!editing) return;
    const { listKey, index, isNew } = editing;
    if (isNew) return closeEditor();
    if (!confirm('确定删除这一条？')) return;
    LISTS[listKey].items().splice(index, 1);
    saveConfig(); closeEditor(); afterEdit();
    toast('已删除');
  };
  $('editor').onclick = e => { if (e.target === $('editor')) closeEditor(); };

  function afterEdit() {
    start = new Date(C.startDate).getTime(); if (isNaN(start)) start = 0;
    if (currentView === 'universe') { wallDirty = true; }
    refreshAll();
    renderView(currentView);
    if (currentView === 'admin') renderAdmin();
  }

  /* ---------------- 图片压缩 ---------------- */
  function fileToDataUrl(file) {
    return new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1280;
          let { width: w0, height: h0 } = img;
          const scale = Math.min(1, max / Math.max(w0, h0, 1));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w0 * scale));
          c.height = Math.max(1, Math.round(h0 * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          try { resolve(c.toDataURL('image/jpeg', .82)); } catch (e) { resolve(reader.result); }
        };
        img.onerror = () => resolve(reader.result);
        img.src = reader.result;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  // 存一张图：压缩成 jpg → 有云同步就传上去换成 URL，否则留在本机
  async function fileToImage(file) {
    const dataUrl = await fileToDataUrl(file);
    if (!dataUrl || !cloudOn()) return dataUrl;
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const fd = new FormData();
      const base = String(file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
      fd.append('file', blob, base + '.jpg');
      const r = await fetch(CLOUD_API + '/api/upload', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + CLOUD.token },
        body: fd
      });
      if (r.status === 401) {
        CLOUD.status = 'auth'; cloudBadge();
        toast('同步口令不对，照片先存在本机');
        return dataUrl;
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const u = (j && j.url) || '';
      // 接口可能返回相对路径（/api/photo/xxx），补上域名
      return u ? (/^https?:\/\//i.test(u) ? u : CLOUD_API + u) : dataUrl;
    } catch (e) {
      toast('照片上传失败，先存在本机：' + String((e && e.message) || e));
      return dataUrl;
    }
  }

  /* ---------------- 委托：所有「＋添加 / ✎编辑」 ---------------- */
  document.addEventListener('click', e => {
    const ed = e.target.closest && e.target.closest('[data-edit]');
    if (ed) {
      e.preventDefault(); e.stopPropagation();
      const [l, i] = ed.dataset.edit.split(':');
      openEditor(l, +i);
      return;
    }
    const nw = e.target.closest && e.target.closest('[data-new]');
    if (nw) {
      e.preventDefault(); e.stopPropagation();
      openEditor(nw.dataset.new, -1);
    }
  });

  /* ---------------- 99 管理设置 ---------------- */
  const SCALARS = [
    { k: 'herName', l: '她的昵称' },
    { k: 'myName', l: '我的称呼' },
    { k: 'startDate', l: '在一起的日期', t: 'datestart' },
    { k: 'cover.title', l: '封面标题' },
    { k: 'cover.subtitle', l: '封面副标题' },
    { k: 'cover.enterText', l: '进入按钮文字' },
    { k: 'homeNote', l: '首页情话' },
    { k: 'finalMessage', l: '结尾情话' },
    { k: 'footer', l: '页脚文字' },
    { k: 'quiz.title', l: '问答标题' },
    { k: 'quiz.subtitle', l: '问答副标题' },
    { k: 'quiz.allCorrect', l: '全对时的话' },
    { k: 'quiz.wrongHint', l: '答错提示' },
    { k: 'accessGate.question', l: '答案门问题' },
    { k: 'accessGate.answer', l: '答案' },
    { k: 'accessGate.hintWrong', l: '答错提示' }
  ];

  function getPath(path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), C);
  }
  function setPath(path, val) {
    const parts = path.split('.');
    let o = C;
    for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = val;
  }

  function renderAdmin() {
    const box = $('adminPanel');
    const scalarHtml = SCALARS.map(f => {
      const raw = getPath(f.k);
      let v = raw == null ? '' : raw;
      if (f.t === 'datestart') v = String(v).slice(0, 10);
      return `<label>${esc(f.l)}<input data-scalar="${f.k}" data-t="${f.t || 'text'}" value="${esc(v)}"></label>`;
    }).join('');

    const listHtml = Object.keys(LISTS).map(key => {
      if (key === 'quizQuestions' || key === 'photos') return '';
      const def = LISTS[key];
      const items = def.items();
      return `<div class="admin-group">
        <h3>${esc(def.name)} <span class="admin-count">${items.length}</span>
          <button class="admin-add" data-new="${key}">+ 添加</button></h3>
        <div class="chip-list">${items.map((x, i) =>
        `<button class="chip" data-edit="${key}:${i}">${esc(def.label(x))}</button>`).join('') ||
        '<span class="admin-hint">还没有内容</span>'}</div>
      </div>`;
    }).join('');

    // 问答题目
    const qs = (C.quiz && C.quiz.questions) || [];
    const quizHtml = `<div class="admin-group">
      <h3>问答题目 <span class="admin-count">${qs.length}</span>
        <button class="admin-add" data-new="quizQuestions">+ 添加</button></h3>
      <div class="chip-list">${qs.map((q, i) =>
      `<button class="chip" data-edit="quizQuestions:${i}">${esc((q.q || '').slice(0, 16))}</button>`).join('') ||
      '<span class="admin-hint">还没有题目</span>'}</div>
    </div>`;

    const ph = (C.photos || []);
    const localN = countLocalPhotos();
    const usedB = storeBytes();
    const pct = Math.min(100, Math.round(usedB / 5242880 * 100));
    const photoHtml = `<div class="admin-group">
      <h3>照片 <span class="admin-count">${ph.length}</span>
        <button class="admin-add" data-new="photos">+ 添加</button></h3>
      <div class="ph-sync${localN ? ' warn' : ''}">
        <div class="ph-sync-bar"><i style="width:${Math.max(pct, 2)}%"></i></div>
        <div class="ph-sync-txt">这台设备的浏览器已用 <b>${fmtSize(usedB)}</b> / 约 5 MB${localN ? ` · 有 <b>${localN}</b> 张照片只存在这台设备` : ''}${storageFull ? ' · <b>已经存不下了</b>' : ''}</div>
      </div>
      <ul class="ph-legend">
        <li><span class="ph-tag ok">最省事</span>直接在「照片墙」点 <code>＋ 添加照片</code>，点开放大后点右上角垃圾桶就能删。</li>
        <li><span class="ph-tag ok">全设备可见</span>开启云同步后，网页里加的照片会自动上传到云端，手机、电脑、她的手机打开都能看到。</li>
        <li><span class="ph-tag local">仅本机</span>没开云同步时，网页上传的照片只存在当前浏览器，换设备或清缓存就没了。</li>
      </ul>
      <details class="ph-howto"><summary>想让所有设备都看到照片？开启云同步（推荐）</summary>
        <ol>
          <li>在下方「云同步」填入同步口令，点「开启同步」。</li>
          <li>之后在照片墙加的照片会自动上传云端，其它设备打开网站就会自动拉取到。</li>
          <li>删除也一样：点开放大 → 点垃圾桶，云端和其它设备会一起更新。</li>
        </ol>
        <p class="admin-hint">网站本身是纯静态的，没开云同步时网页里的改动只能存在当前浏览器（约 5 MB）。开启云同步后，内容和照片会存到云端数据库和云存储，所有设备实时共享，不用再碰文件夹和命令行。</p>
      </details>
      <div class="chip-list">${ph.map((x, i) =>
      `<button class="chip chip-photo${isLocalPhoto(x.file) ? ' is-local' : ''}" data-edit="photos:${i}">
          <img src="${esc(x.file)}" alt="">${esc((x.caption || '').slice(0, 8))}${isLocalPhoto(x.file) ? '<span class="ph-tag local mini">仅本机</span>' : ''}</button>`).join('') ||
      '<span class="admin-hint">还没有照片</span>'}</div>
    </div>`;

    const gateOn = !!(C.accessGate && C.accessGate.enabled);

    box.innerHTML = `
      <div class="admin-group cloud-group">
        <h3>云同步 <span class="cloud-badge off" id="cloudBadge">未开启 · 只存本机</span></h3>
        <p class="admin-hint">开启后，任何设备改的内容、传的照片都会存到云端，其它设备打开就是最新的。口令错的人改不了。</p>
        <div class="cloud-row">
          <input type="password" id="cloudToken" placeholder="粘贴同步口令（LOVE_TOKEN）" value="${esc(cloudOn() ? CLOUD.token : '')}">
          <button class="btn-s" id="cloudSave">${cloudOn() ? '更新口令' : '开启同步'}</button>
          ${cloudOn() ? '<button class="btn-s ghost" id="cloudOff">关闭</button>' : ''}
        </div>
        <div class="cloud-stat" id="cloudStat"></div>
        ${cloudOn() ? `<div class="cloud-row">
          <button class="btn-s ghost" id="cloudPullBtn">↓ 立即拉取</button>
          <button class="btn-s ghost" id="cloudPushBtn">↑ 立即上传</button>
        </div>` : ''}
      </div>
      <div class="admin-group">
        <h3>基本信息 &amp; 文案</h3>
        <div class="admin-grid">${scalarHtml}</div>
      </div>
      <div class="admin-group">
        <h3>答案门</h3>
        <p class="admin-hint">开启后，打开网站要先答对问题才能进来。</p>
        <label class="ef ef-bool" style="margin-bottom:14px">
          <input type="checkbox" id="gateToggle" ${gateOn ? 'checked' : ''}><span>开启答案门</span></label>
        <div class="admin-grid">
          <label class="full">可接受的其它答案（每行一个）
            <textarea id="gateAnswers">${esc((C.accessGate.answers || []).join('\n'))}</textarea></label>
        </div>
      </div>
      ${listHtml}
      ${quizHtml}
      ${photoHtml}
      <div class="admin-group">
        <h3>数据</h3>
        <div class="admin-actions" style="margin-top:0">
          <button class="btn-s" id="adminBackup">备份为 JSON</button>
          <label class="btn-s ghost" style="display:inline-flex">导入 JSON<input type="file" accept=".json,application/json" id="adminImport" style="display:none"></label>
        </div>
        <p class="admin-hint" style="margin-top:14px">改了内容后点下面的「保存更改」即可生效。开了云同步的话会自动同步到所有设备，不用手动导出文件。</p>
      </div>`;

    // 云同步
    const ct = $('cloudToken');
    if (ct) ct.onkeydown = e => { if (e.key === 'Enter') $('cloudSave').click(); };
    $('cloudSave').onclick = async () => {
      const v = ($('cloudToken') || {}).value || '';
      if (!v.trim()) { toast('先填口令'); return; }
      cloudSetToken(v);
      toast('正在连接云端…');
      const got = await cloudPull(true);
      if (got) { toast('已连接云端，内容已拉取'); }
      else if (CLOUD.status === 'ok') { await cloudPushNow(false); }
      else { toast('连不上：' + (CLOUD.lastError || '检查口令或网络')); }
      renderAdmin();
    };
    const off = $('cloudOff');
    if (off) off.onclick = () => {
      if (!confirm('关闭云同步？内容和照片会只保留在这台设备上，云端数据不会被删。')) return;
      cloudSetToken('');
      toast('已关闭云同步');
      renderAdmin();
    };
    const cpb = $('cloudPullBtn');
    if (cpb) cpb.onclick = () => cloudPull(false);
    const csh = $('cloudPushBtn');
    if (csh) csh.onclick = () => cloudPushNow(false);
    cloudBadge();

    // 标量输入
    box.querySelectorAll('[data-scalar]').forEach(inp => {
      inp.oninput = () => {
        const k = inp.dataset.scalar;
        if (inp.dataset.t === 'datestart') setPath('startDate', inp.value + 'T00:00:00+08:00');
        else setPath(k, inp.value);
      };
    });
    // 答案门
    const gt = $('gateToggle');
    if (gt) gt.onchange = () => { C.accessGate = C.accessGate || {}; C.accessGate.enabled = gt.checked; };
    const ga = $('gateAnswers');
    if (ga) ga.oninput = () => { C.accessGate = C.accessGate || {}; C.accessGate.answers = ga.value.split('\n').map(s => s.trim()).filter(Boolean); };
    // 备份 / 导入
    $('adminBackup').onclick = () => {
      const text = JSON.stringify(C, null, 2);
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = '恋爱手册-备份.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('已备份为 JSON');
    };
    $('adminImport').onchange = () => {
      const f = $('adminImport').files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          C = normalize(deepMerge(clone(DEFAULT), JSON.parse(r.result)));
          saveConfig(); refreshAll(); renderAdmin(); renderView(currentView);
          toast('导入成功');
        } catch (e) { toast('这个文件读不出来，可能不是合法的 JSON'); }
      };
      r.readAsText(f);
    };
  }

  /* ---------------- 管理底部按钮 ---------------- */
  $('adminSave').onclick = () => {
    saveConfig();
    start = new Date(C.startDate).getTime(); if (isNaN(start)) start = 0;
    refreshAll(); renderView(currentView);
    toast(cloudOn() ? '已保存，正在同步到所有设备' : '已保存（本机生效，开启云同步可让所有设备看到）');
  };
  $('adminExport').onclick = () => {
    const text = 'window.CONFIG = ' + JSON.stringify(C, null, 2) + ';\n';
    const blob = new Blob([text], { type: 'text/javascript;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'data.js'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('已导出 data.js（备用：换电脑或不开云同步时用；平时开启云同步就不用管它）');
  };
  $('adminReset').onclick = () => {
    if (!confirm('确定恢复为 data.js 里的默认内容？本机所有修改会被清除。')) return;
    C = normalize(clone(DEFAULT));
    saveConfig(); refreshAll(); renderAdmin(); toast('已恢复默认');
  };

  /* ---------------- 全局刷新 ---------------- */
  function refreshAll() {
    document.title = `给 ${C.herName || ''} 的宇宙`;
    $('heroTitle').textContent = ((C.cover && C.cover.title) || '').replace('{name}', C.herName || '');
    $('heroSub').textContent = (C.cover && C.cover.subtitle) || '';
    $('enterBtn').textContent = (C.cover && C.cover.enterText) || '进入我们的故事';
    const v = VIEWS.find(x => x.id === currentView);
    $('appBrand').textContent = `${C.herName || ''}${v ? ' · ' + v.name : ''}`;
    $('hubTitle').textContent = `给${C.herName || ''}的宇宙`;
    renderHubLeft();
    startUniverseDirty();
  }
  function startUniverseDirty() { if (currentView === 'universe') wallDirty = true; }

  /* ---------------- RENDER 映射 ---------------- */
  // 新功能由 feature.js 渲染；老功能渲染完再让 feature.js 做增强
  function withFeature(view, base) {
    return function () {
      if (base) { try { base(); } catch (e) { console.error(view, e); } }
      if (window.LoveFeatures) {
        try { window.LoveFeatures.render(view); } catch (e) { console.error('feature ' + view, e); }
      }
    };
  }
  const RENDER = {
    home: renderHome,
    calendar: withFeature('calendar', renderCalendar),
    capsules: withFeature('capsules'),
    memories: withFeature('memories', renderMemories),
    universe: renderWall,
    places: withFeature('places'),
    letters: renderLetters,
    board: withFeature('board'),
    checklist: renderChecklist,
    wishlist: renderWishlist,
    achievements: withFeature('achievements'),
    songs: withFeature('songs', renderSongs),
    movies: renderMovies,
    quiz: renderQuiz,
    memory: renderMemory,
    wheel: renderWheel,
    luck: withFeature('luck', renderLuck),
    admin: renderAdmin
  };

  // 给 feature.js 注入工具
  if (window.LoveFeatures) {
    window.LoveFeatures.init({
      config: () => C,
      saveConfig,
      toast,
      editBtn,
      dispWho,
      selfTok,
      todayStr,
      cloudOn
    });
  }

  /* ---------------- 启动 ---------------- */
  buildNav();
  refreshAll();
  tick(); setInterval(tick, 1000);
  bindUniverseUpload();
  bindGlobalCloudBtns();
  cloudBadge();
  cloudWatch();
  if (cloudOn()) cloudPull(true);

  /* ---------------- 身份视角（谁在浏览） ---------------- */
  function fillWho() {
    const mn = $('pickNameMe'), hn = $('pickNameHer');
    if (mn) mn.textContent = C.myName || '我';
    if (hn) hn.textContent = C.herName || '她';
    const ma = $('pickAvaMe'), ha = $('pickAvaHer');
    if (ma) ma.textContent = initials(C.myName);
    if (ha) ha.textContent = initials(C.herName);
  }

  // 封面两种状态：选身份 / 正常进入（不会出现两层叠加）
  function showPick() {
    fillWho();
    $('coverPick').classList.remove('is-hidden');
    $('enterBtn').classList.add('is-hidden');
    $('coverSwitchRow').classList.add('is-hidden');
  }
  function showEnter() {
    $('coverPick').classList.add('is-hidden');
    $('enterBtn').classList.remove('is-hidden');
    $('coverSwitchRow').classList.remove('is-hidden');
  }

  function ensureRole() {
    if (role) { showEnter(); applyRole(); }
    else { showPick(); }
  }

  function applyRole() {
    const n = $('coverRoleName');
    if (n) n.textContent = selfName();
    const lm = $('luckWhoMe'), lh = $('luckWhoHer');
    if (lm) lm.textContent = dispWho('我') + '的签';
    if (lh) lh.textContent = dispWho('她') + '的签';
    const cm = $('luckColMe'), ch = $('luckColHer');
    if (cm) cm.style.order = role === 'her' ? '2' : '1';
    if (ch) ch.style.order = role === 'her' ? '1' : '2';
    if (booted) renderView(currentView);
  }

  document.querySelectorAll('.pick-card').forEach(b => {
    b.onclick = () => {
      role = b.dataset.role || 'me';
      try { localStorage.setItem('love_role', role); } catch (e) { }
      showEnter();
      applyRole();
      toast(role === 'her' ? `欢迎你，${C.herName || '她'}` : `欢迎回来，${C.myName || '我'}`);
    };
  });

  const switchBtn = $('switchRole');
  if (switchBtn) switchBtn.onclick = showPick;

  booted = true;
  ensureRole();

  $('enterBtn').onclick = () => { $('cover').classList.add('hidden'); $('hub').classList.add('active'); };
  $('hubBackBtn').onclick = () => { $('hub').classList.remove('active'); $('cover').classList.remove('hidden'); };
  $('toHubBtn').onclick = () => { $('app').classList.remove('active'); $('hub').classList.add('active'); };
  $('backBtn').onclick = () => { $('app').classList.remove('active'); $('cover').classList.remove('hidden'); };
  document.querySelectorAll('#memSeg .seg-btn').forEach(b => {
    b.onclick = () => setMemMode(b.dataset.seg);
  });
})();
