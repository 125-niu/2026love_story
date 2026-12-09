// ============================================================
// 情感功能扩展包：时间胶囊 / 成就徽章 / 留言板
//                + 共享恋爱签 / 记忆翻页 / 情绪回顾
// 依赖 main.js 通过 window.LoveFeatures.init(tools) 注入的工具函数。
// 所有数据都存在 CONFIG 里，走 main.js 现有的云同步，零外部依赖。
// ============================================================
(function () {
  let T = null; // tools

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 86400000;

  function fmtDate(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function daysUntil(v) {
    const d = new Date(v);
    if (isNaN(d.getTime())) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(d); target.setHours(0, 0, 0, 0);
    return Math.round((target - today) / DAY);
  }

  /* ============ 1. 时间胶囊 ============ */
  function renderCapsules() {
    const box = $('capsuleList'); if (!box) return;
    const list = (T.config().capsules || []).map((c, i) => ({ c, i }))
      .sort((a, b) => String(a.c.openDate || '').localeCompare(String(b.c.openDate || '')));
    const disp = w => T.dispWho(w);

    if (!list.length) {
      box.innerHTML = '<p class="empty-note">还没有胶囊，点「封一枚胶囊」写给未来</p>';
      return;
    }
    box.innerHTML = list.map(({ c, i }) => {
      const left = daysUntil(c.openDate);
      const unlocked = left !== null && left <= 0;
      const who = disp(c.from || '我');
      if (unlocked) {
        return `<article class="capsule open">
          <div class="cap-head"><span class="cap-emoji">${esc(c.emoji || '💌')}</span>
            <div><div class="cap-title">${esc(c.title || '')}</div>
              <div class="cap-meta">${esc(who)} · ${fmtDate(c.openDate)} 封存</div></div>
            ${T.editBtn('capsules', i)}</div>
          <div class="cap-text">${esc(c.text || '').replace(/\n/g, '<br>')}</div>
        </article>`;
      }
      const wait = left === null ? '待定' : (left === 1 ? '就在明天' : `还有 ${left} 天`);
      return `<article class="capsule sealed">
        <div class="cap-seal">${esc(c.emoji || '💌')}</div>
        <div class="cap-title">${esc(c.title || '')}</div>
        <div class="cap-meta">${esc(who)} 封存 · ${fmtDate(c.openDate)}</div>
        <div class="cap-lock">🔒 封印中 · ${wait}</div>
        ${T.editBtn('capsules', i)}
      </article>`;
    }).join('');
  }

  /* ============ 3. 成就徽章 ============ */
  function renderAchievements() {
    const box = $('achievementGrid'); if (!box) return;
    const list = T.config().achievements || [];
    const got = list.filter(a => a.date).length;
    const stat = $('achievementStat');
    if (stat) stat.textContent = list.length ? `已解锁 ${got} / ${list.length} 枚` : '';
    if (!list.length) {
      box.innerHTML = '<p class="empty-note">还没有徽章，点「加一枚徽章」建立你们的成就墙</p>';
      return;
    }
    box.innerHTML = list.map((a, i) => {
      const on = !!a.date;
      return `<div class="achievement ${on ? 'got' : 'locked'}" data-i="${i}">
        <div class="ach-icon">${esc(a.icon || '🏅')}</div>
        <div class="ach-title">${esc(a.title || '')}</div>
        <div class="ach-desc">${esc(a.desc || '')}</div>
        <div class="ach-date">${on ? fmtDate(a.date) + ' 解锁' : '未解锁'}</div>
        ${T.editBtn('achievements', i)}
      </div>`;
    }).join('');
  }

  /* ============ 4. 留言板 ============ */
  function renderBoard() {
    const box = $('boardList'); if (!box) return;
    const list = (T.config().notes || []).map((n, i) => ({ n, i }))
      .sort((a, b) => String(b.n.date || '').localeCompare(String(a.n.date || '')));
    const me = T.selfTok ? T.selfTok() : '我';
    if (!list.length) {
      box.innerHTML = '<p class="empty-note">还没有留言，在上面写第一句吧</p>';
      return;
    }
    box.innerHTML = list.map(({ n, i }) => {
      const mine = (n.from || '我') === me;
      return `<div class="board-note ${mine ? 'mine' : 'theirs'}">
        <div class="bn-from">${esc(T.dispWho(n.from || '我'))} · ${fmtDate(n.date)}</div>
        <div class="bn-text">${esc(n.text || '').replace(/\n/g, '<br>')}</div>
        ${T.editBtn('notes', i)}
      </div>`;
    }).join('');
  }

  function bindBoard() {
    const input = $('boardInput'), btn = $('boardSend');
    if (!btn || !input || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.onclick = () => {
      const v = input.value.trim();
      if (!v) { T.toast('先写点什么吧'); return; }
      const list = T.config().notes || (T.config().notes = []);
      list.push({ from: T.selfTok ? T.selfTok() : '我', text: v, date: T.todayStr() });
      input.value = '';
      T.saveConfig();
      renderBoard();
      T.toast(T.cloudOn() ? '已贴上去，正在同步给她' : '已贴上去（本机）');
    };
  }

  /* ============ 5. 共享恋爱签（升级现有） ============ */
  function renderLuckShared() {
    // 把两人的抽签结果画在原有两列下方，读云端 notes 之外的专用字段
    const host = document.querySelector('.luck-pair');
    if (!host) return;
    let tip = $('luckShareTip');
    if (!tip) {
      tip = document.createElement('p');
      tip.id = 'luckShareTip'; tip.className = 'luck-share-tip';
      host.parentNode.insertBefore(tip, host.nextSibling);
    }
    const C = T.config();
    C.luckDraws = C.luckDraws || {};
    const today = T.todayStr();
    const draws = C.luckDraws[today] || {};
    const lucks = C.lucks || [];
    const fmt = side => {
      // 内部键是 me/her，显示时按视角换算成「我 / 她(他)」
      const who = side === 'me' ? '我' : '她';
      let idx = draws[side];
      // 兼容升级前存在 localStorage 的旧抽签记录
      if (idx == null) {
        try {
          const old = localStorage.getItem('love_luck_' + side + '_' + today);
          if (old !== null && old !== '') idx = +old;
        } catch (e) { }
      }
      if (idx == null || !lucks[idx]) return `${T.dispWho(who)}还没抽`;
      return `${T.dispWho(who)}抽到「${lucks[idx].level}」· ${lucks[idx].text}`;
    };
    tip.innerHTML = T.cloudOn()
      ? `${fmt('me')}<br>${fmt('her')}`
      : `开启云同步后，可以看到彼此今天抽的签`;
  }

  /* ============ 6. 记忆成书翻页（升级现有） ============ */
  function upgradeBook() {
    const body = $('memoirBody'); if (!body || body.dataset.flip) return;
    body.dataset.flip = '1';
    body.classList.add('memoir-flip');
    // 用 CSS 让 .memoir-entry 变成一张张纸页，点击可翻面看当天心情/照片数
    body.querySelectorAll('.memoir-entry').forEach(entry => {
      entry.style.cursor = 'pointer';
      entry.title = '点一下翻面';
      entry.addEventListener('click', () => entry.classList.toggle('flipped'));
    });
  }

  /* ============ 7. 情绪曲线 + 月度回顾（升级现有） ============ */
  function upgradeMood() {
    const chart = $('moodChart'); if (!chart || chart.dataset.curve) return;
    chart.dataset.curve = '1';
    const C = T.config();
    const moods = (C.moods || []).filter(m => m.date);
    if (!moods.length) return;
    const faces = { '🥰': 5, '😊': 4, '😌': 4, '😐': 3, '🥲': 2, '😔': 2, '😤': 1, '😴': 3, '🤒': 1, '🥳': 5 };
    // 最近 30 条，按日期排序
    const recent = moods.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(-30);
    const pts = recent.map((m, i) => {
      const v = faces[m.mood] || 3;
      const x = recent.length > 1 ? (i / (recent.length - 1)) * 100 : 50;
      const y = 100 - (v / 5) * 90;
      return { x, y, m };
    });
    const line = pts.map(p => `${p.x},${p.y}`).join(' ');
    const dots = pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="1.6" fill="#a17d3e"><title>${esc(fmtDate(p.m.date))} ${esc(p.m.mood)} ${esc(p.m.text || '')}</title></circle>`).join('');
    const wrap = document.createElement('div');
    wrap.className = 'mood-curve';
    wrap.innerHTML = `<div class="mc-title">最近 ${recent.length} 次心情</div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="mc-svg">
        <line x1="0" y1="55" x2="100" y2="55" stroke="rgba(124,104,74,.16)" stroke-width=".5"/>
        <polyline points="${line}" fill="none" stroke="#a17d3e" stroke-width="1" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}
      </svg>
      <div class="mc-foot">😤 低落 —— 开心 🥰</div>`;
    chart.parentNode.insertBefore(wrap, chart.nextSibling);

    // 月度回顾文案
    const now = new Date(), ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const month = moods.filter(m => String(m.date).startsWith(ym));
    if (month.length) {
      const happy = month.filter(m => (faces[m.mood] || 3) >= 4).length;
      const low = month.filter(m => (faces[m.mood] || 3) <= 2).length;
      const rv = document.createElement('p');
      rv.className = 'mood-review';
      rv.textContent = `这个月你们记下了 ${month.length} 次心情，其中 ${happy} 次很开心${low ? `，有 ${low} 次低落——都被彼此陪过去了` : ''}。`;
      wrap.appendChild(rv);
    }
  }

  /* ============ 8. 内嵌音乐播放器（升级现有） ============ */
  function upgradeSongs() {
    const box = $('songList'); if (!box) return;
    box.querySelectorAll('.song-play').forEach(a => {
      const url = a.getAttribute('href') || '';
      if (!/\.(mp3|m4a|ogg|wav)(\?|$)/i.test(url)) return; // 不是音频文件就保持跳转
      a.textContent = '播放';
      a.href = 'javascript:void(0)';
      a.dataset.audio = url;
      if (a.dataset.bound) return;
      a.dataset.bound = '1';
      a.onclick = e => {
        e.preventDefault();
        let audio = $('inlineAudio');
        if (!audio) {
          audio = document.createElement('audio');
          audio.id = 'inlineAudio'; audio.controls = true;
          audio.className = 'inline-audio';
          document.body.appendChild(audio);
        }
        audio.src = url; audio.play();
        audio.scrollIntoView({ block: 'nearest' });
        T.toast('开始播放');
      };
    });
  }

  /* ============ 统一入口 ============ */
  function render(view) {
    if (!T) return;
    if (view === 'capsules') renderCapsules();
    else if (view === 'achievements') renderAchievements();
    else if (view === 'board') { bindBoard(); renderBoard(); }
    else if (view === 'luck') renderLuckShared();
    else if (view === 'memories') upgradeBook();
    else if (view === 'calendar') upgradeMood();
    else if (view === 'songs') upgradeSongs();
  }

  window.LoveFeatures = {
    init(tools) { T = tools; },
    render,
    renderCapsules, renderAchievements, renderBoard,
    renderLuckShared, upgradeBook, upgradeMood, upgradeSongs
  };
})();
