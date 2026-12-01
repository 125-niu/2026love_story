// 照片缺失时生成银色渐变占位图，保证没放照片也能预览
(function () {
  if (typeof window.CONFIG === 'undefined') return;
  window.makePlaceholder = function (index, caption) {
    const tones = [
      ['#e8ebef', '#6b7480'], ['#ffffff', '#9aa3ae'], ['#d8dee7', '#4a515b'],
      ['#c8ced6', '#7a828e'], ['#f2f4f7', '#5c646f'], ['#e6d9bc', '#8a8f98']
    ];
    const [a, b] = tones[index % tones.length];
    const cap = String(caption || '我们的回忆').slice(0, 12).replace(/['"<>&]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${a}"/>
          <stop offset="100%" stop-color="${b}"/>
        </linearGradient>
        <radialGradient id="r" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stop-color="rgba(255,255,255,.35)"/>
          <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
        </radialGradient>
      </defs>
      <rect width="600" height="800" fill="url(#g)"/>
      <rect width="600" height="800" fill="url(#r)"/>
      <circle cx="300" cy="320" r="105" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.35)"/>
      <text x="300" y="615" text-anchor="middle" fill="rgba(255,255,255,.95)"
        font-family="sans-serif" font-size="30">${cap}</text>
      <text x="300" y="660" text-anchor="middle" fill="rgba(255,255,255,.7)"
        font-family="sans-serif" font-size="18">把照片放进 photos/ 即可替换</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };
})();
