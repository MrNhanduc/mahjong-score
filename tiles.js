/* Getekende mahjongstenen als SVG-symbolen (werkt zonder internet; de Chinese tekens komen uit het systeemlettertype). */
(function () {
  'use strict';
  const R = '#b3261e', G = '#1f7a4d', B = '#1d3f72', K = '#1c2430';
  const CJK = `font-family="'Songti TC','Songti SC','STSong','Noto Serif CJK TC','PMingLiU',serif" text-anchor="middle"`;
  const ch = (t, x, y, s, c) => `<text ${CJK} x="${x}" y="${y}" font-size="${s}" font-weight="700" fill="${c}">${t}</text>`;
  const idx = t => `<text x="4" y="15" font-size="15" font-weight="700" font-family="-apple-system,Helvetica,Arial,sans-serif" fill="#5b5344">${t}</text>`;

  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * .62}" fill="none" stroke="#f8f1de" stroke-width="${r * .18}"/><circle cx="${x}" cy="${y}" r="${r * .22}" fill="#f8f1de"/>`;
  const dots = {
    2: [[30, 32, B], [30, 62, G]], 3: [[15, 28, B], [30, 47, R], [45, 66, G]],
    4: [[18, 34, B], [42, 34, G], [18, 62, G], [42, 62, B]],
    5: [[15, 30, B], [45, 30, G], [30, 47, R], [15, 65, G], [45, 65, B]],
    6: [[19, 27, G], [41, 27, G], [19, 47, R], [41, 47, R], [19, 66, R], [41, 66, R]],
    7: [[13, 24, G], [30, 30, G], [47, 36, G], [19, 52, R], [41, 52, R], [19, 69, R], [41, 69, R]],
    8: [[19, 24, B], [41, 24, B], [19, 39, B], [41, 39, B], [19, 54, B], [41, 54, B], [19, 69, B], [41, 69, B]],
    9: [[13, 28, G], [30, 28, G], [47, 28, G], [13, 48, R], [30, 48, R], [47, 48, R], [13, 68, B], [30, 68, B], [47, 68, B]]
  };
  const rad = { 2: 12, 3: 10, 4: 11, 5: 9.5, 6: 9, 7: 7.8, 8: 7, 9: 8 };
  const circle = n => n === 1
    ? dot(30, 47, 23, R) + Array.from({ length: 12 }, (_, k) => { const a = k * Math.PI / 6; return `<circle cx="${(30 + 18.5 * Math.cos(a)).toFixed(1)}" cy="${(47 + 18.5 * Math.sin(a)).toFixed(1)}" r="2" fill="#f8f1de"/>`; }).join('')
    : dots[n].map(([x, y, c]) => dot(x, y, rad[n], c)).join('');

  const stick = (x, y, h, c, rot) => `<g transform="translate(${x} ${y}) rotate(${rot || 0})"><rect x="-3.6" y="${-h / 2}" width="7.2" height="${h}" rx="3.2" fill="${c}"/><rect x="-4.8" y="-1.6" width="9.6" height="3.2" rx="1.6" fill="${c}"/><rect x="-1" y="${-h / 2 + 3}" width="1.6" height="${h / 2 - 6}" fill="#f8f1de" opacity=".7"/></g>`;
  const row = (xs, y, h, cs) => xs.map((x, i) => stick(x, y, h, cs[i] || cs[0])).join('');
  const bird = `<path d="M31 40 C44 30 54 34 55 24 C56 40 50 56 36 60 C24 63 15 56 15 46 C15 38 20 33 24 31 C20 24 26 18 32 21 C37 24 35 32 31 40Z" fill="${G}"/><path d="M34 45 C44 42 50 36 52 31 C52 44 45 54 34 55Z" fill="${B}"/><path d="M22 24 L13 28 L22 30Z" fill="${R}"/><circle cx="27" cy="25" r="2" fill="#f8f1de"/><path d="M26 19 L24 12 M29 19 L31 12" stroke="${R}" stroke-width="2.4" stroke-linecap="round"/><path d="M26 60 V71 M33 60 V71 M21 72 H38" stroke="${R}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
  const bam = {
    1: bird, 2: stick(30, 32, 25, G) + stick(30, 62, 25, B), 3: stick(30, 32, 25, G) + row([17, 43], 62, 25, [B, G]),
    4: row([18, 42], 32, 25, [G, B]) + row([18, 42], 62, 25, [B, G]),
    5: row([14, 46], 32, 25, [G, B]) + stick(30, 47, 27, R) + row([14, 46], 62, 25, [B, G]),
    6: row([14, 30, 46], 32, 25, [G]) + row([14, 30, 46], 62, 25, [B]),
    7: stick(30, 26, 17, R) + row([14, 30, 46], 46, 17, [G]) + row([14, 30, 46], 66, 17, [B]),
    8: stick(12, 32, 25, G) + stick(24, 32, 25, G, 28) + stick(36, 32, 25, G, -28) + stick(48, 32, 25, G) + stick(12, 62, 25, B) + stick(24, 62, 25, B, -28) + stick(36, 62, 25, B, 28) + stick(48, 62, 25, B),
    9: [26, 46, 66].map(y => stick(14, y, 17, G) + stick(30, y, 17, R) + stick(46, y, 17, B)).join('')
  };
  const art = i => {
    const n = i % 9 + 1;
    if (i < 9) return idx(n) + ch('一二三四五六七八九'[i], 33, 39, 29, B) + ch('萬', 30, 72, 31, R);
    if (i < 18) return circle(n) + idx(n);
    if (i < 27) return bam[n] + idx(n);
    if (i < 31) return idx('ESWN'[i - 27]) + ch('東南西北'[i - 27], 30, 63, 44, K);
    if (i === 31) return ch('中', 30, 60, 50, R);
    if (i === 32) return ch('發', 30, 58, 46, G);
    return `<rect x="10" y="14" width="40" height="54" rx="3" fill="none" stroke="${B}" stroke-width="4"/><rect x="16.5" y="20.5" width="27" height="41" rx="2" fill="none" stroke="${B}" stroke-width="1.6"/>`;
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.innerHTML = Array.from({ length: 34 }, (_, i) => `<symbol id="t${i}" viewBox="0 0 60 80">${art(i)}</symbol>`).join('');
  document.body.prepend(svg);
  window.tileArt = i => `<svg viewBox="0 0 60 80" aria-hidden="true"><use href="#t${i}"/></svg>`;
})();
