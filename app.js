/* Schermen en opslag. Alle invoer van een ronde wordt bewaard; scores worden
 * telkens opnieuw berekend, zodat een ronde later te corrigeren is. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { WINDS } = MJ, WCH = '東南西北';
  const fmt = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('nl-NL');
  const plain = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('nl-NL');
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  const SYS = {
    nts: { name: 'Klassiek (NTS)', ch: '古', sub: 'Nederlandse Toernooi Spelregels. Punten en verdubbelingen; ook de verliezers tellen hun hand. Oost betaalt en ontvangt dubbel.', opts: { min: 2, limit: 2000, stay: false, useFlowers: false } },
    hk: { name: 'Hongkong', ch: '港', sub: 'Eenvoudig en snel. Alleen de winnaar scoort, in fan.', opts: { min: 3, pay: 'one', stay: true, useFlowers: true } },
    mcr: { name: 'MCR', ch: '國', sub: 'Officiële Chinese toernooiregels: 81 combinaties, minimaal 8 punten.', opts: { min: 8, stay: false, useFlowers: true } }
  };

  /* ---------- opslag ---------- */
  const KEY = 'mahjong.games', DRAFT = 'mahjong.draft';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  let games = read(KEY, []);
  if (!Array.isArray(games)) games = [];
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(games)); } catch { toast('Opslaan is niet gelukt: het geheugen is vol.'); }
  }
  const saveDraft = () => { try { W ? localStorage.setItem(DRAFT, JSON.stringify(W)) : localStorage.removeItem(DRAFT); } catch { /* kladversie is niet essentieel */ } };

  /* ---------- spelverloop ---------- */
  const memo = new Map();
  function outcome(g, r, st) { // { d: verschillen, res: scoreresultaat, losers }
    if (r.t === 'corr') return { d: r.d };
    if (r.t !== 'win') return { d: [0, 0, 0, 0] };
    const key = JSON.stringify([g.sys, g.opts, r, st.seats, st.dealer, st.round]);
    if (memo.has(key)) return memo.get(key);
    const east = st.seats[st.dealer];
    let res = null, value = 0;
    if (r.mode === 'manual') value = capManual(g, r.manual);
    else { res = MJ.score(g.sys, r.hand, ctxFor(g, r, st, r.winner)); value = res.ok ? res.value : 0; }
    const losers = [0, 0, 0, 0], detail = {};
    if (g.sys === 'nts') for (let p = 0; p < 4; p++) if (p !== r.winner) {
      const l = r.losers[p];
      if (!l) continue;
      if (l.mode === 'pts') losers[p] = Math.min(+l.pts || 0, g.opts.limit);
      else { detail[p] = MJ.scoreNtsLoser(l, ctxFor(g, r, st, p)); losers[p] = detail[p].value; }
    }
    const out = { d: MJ.settle(g.sys, { winner: r.winner, from: r.self ? null : r.from ?? (r.winner + 1) % 4, value, losers, east }, g.opts), res, value, losers, detail };
    if (memo.size > 800) memo.clear();
    memo.set(key, out);
    return out;
  }
  const capManual = (g, v) => g.sys === 'nts' ? Math.min(+v || 0, g.opts.limit) : g.sys === 'hk' ? (+v >= 20 ? 20 : Math.min(+v || 0, g.opts.pay === 'all' ? 6 : 10)) : +v || 0;
  const seatOf = (st, p) => (st.seats.indexOf(p) - st.dealer + 4) % 4;
  const ctxFor = (g, r, st, p) => ({ ...g.opts, ...(r.x || {}), self: r.self, seat: seatOf(st, p), round: st.round % 4, flowers: r.flowers || [] });

  function replay(g, upto = Infinity) {
    const st = { seats: [0, 1, 2, 3], dealer: 0, round: 0, hand: 1, tot: [0, 0, 0, 0], rows: [] };
    g.rounds.forEach((r, i) => {
      if (i >= upto) return;
      const now = { seats: st.seats, dealer: st.dealer, round: st.round, hand: st.hand };
      const o = outcome(g, r, now);
      st.tot = st.tot.map((x, p) => x + o.d[p]);
      st.rows.push({ i, r, st: now, ...o });
      if (r.t === 'seats') st.seats = r.order;
      if (r.t === 'win' || r.t === 'draw') {
        st.hand++;
        const stay = g.opts.stay && (r.t === 'draw' || r.winner === now.seats[now.dealer]);
        if (!stay && ++st.dealer === 4) { st.dealer = 0; st.round++; }
      }
    });
    return st;
  }

  /* ---------- toestand ---------- */
  let view = { v: 'home' }, W = null, N = null, sheetFn = null;
  const game = () => games.find(g => g.id === view.id);
  const go = v => { view = v; render(true); };

  const emptyHand = () => ({ sets: [], win: null, winSet: null });
  function startRound(edit) {
    const g = game();
    W = edit != null
      ? { id: g.id, edit, step: 2, r: structuredClone(g.rounds[edit]) }
      : { id: g.id, edit: null, step: 0, r: { t: 'win', winner: null, self: null, from: null, mode: 'hand', manual: '', hand: emptyHand(), x: {}, flowers: [], losers: {} } };
    W.pad = { mode: 'p', open: true }; W.sel = null; W.target = null;
    go({ v: 'round', id: g.id });
  }
  const wState = () => replay(game(), W.edit ?? Infinity);

  /* ---------- bouwstenen ---------- */
  const back = (act, label = 'Terug') => `<button class="back" data-a="${act}" aria-label="${label}"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  const head = (title, b = '', right = '') => `<header>${b || '<span></span>'}<h1>${title}</h1>${right || '<span></span>'}</header>`;
  const seg = (name, val, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-a="${name}" data-v="${esc(v)}" aria-pressed="${String(v) === String(val)}">${l}</button>`).join('')}</div>`;
  const chip = (act, v, label, on) => `<button class="chip" data-a="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}</button>`;
  const windTile = (w, cls = '') => `<span class="tile ${cls}" title="${WINDS[w]}">${tileArt(27 + w)}</span>`;
  const dateNl = t => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });

  /* ---------- scherm: overzicht ---------- */
  function home() {
    const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const list = games.slice().sort((a, b) => b.date - a.date).map(g => {
      const st = replay(g), n = g.rounds.filter(r => r.t === 'win' || r.t === 'draw').length;
      const top = Math.max(...st.tot);
      return `<li><button class="card game" data-a="open" data-v="${esc(g.id)}">
        <span class="meta"><b>${dateNl(g.date)}</b><span>${SYS[g.sys].name} · ${plural(n, 'ronde', 'rondes')}${g.done ? '' : ' · bezig'}</span></span>
        <span class="mini">${g.players.map((p, i) => `<span class="${n && st.tot[i] === top ? 'lead' : ''}"><i>${esc(p)}</i><b>${plain(st.tot[i])}</b></span>`).join('')}</span>
      </button></li>`;
    }).join('');
    return `<div class="hero"><div class="heroTiles" aria-hidden="true">${[31, 32, 33].map(i => `<span class="tile">${tileArt(i)}</span>`).join('')}</div>
      <h1>Mahjong Score</h1></div>
      <section>${W ? `<button class="card draft" data-a="resume"><b>Ronde nog niet opgeslagen</b><span>Ga verder met invoeren</span></button>` : ''}
      <button class="primary" data-a="new">Nieuw potje</button>
      ${games.length ? `<h2>Potjes</h2><ul class="games">${list}</ul>` : `<p class="empty">Hier komen je potjes te staan. Alles wordt op dit toestel bewaard, ook zonder internet.</p>`}
      ${standalone ? '' : `<p class="note">Zet de app op je beginscherm: open deze pagina in Safari, tik op de deelknop en kies ‘Zet op beginscherm’. Doe dit vóór je eerste potje, want de app op het beginscherm heeft een eigen opslag.</p>`}
      <div class="row foot"><button class="ghost" data-a="export" ${games.length ? '' : 'disabled'}>Reservekopie maken</button><button class="ghost" data-a="import">Kopie terugzetten</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></section>`;
  }

  /* ---------- scherm: nieuw potje ---------- */
  function newGame() {
    const o = N.opts, names = [...new Set(games.flatMap(g => g.players))].slice(0, 30);
    return head('Nieuw potje', back('home')) + `<section>
      <h2>Spelers</h2><p class="sub">Vul in vanaf Oost en ga tegen de klok in: Zuid zit rechts van Oost.</p>
      <div class="names">${N.players.map((p, i) => `<label>${windTile(i)}<span>${WINDS[i]}</span><input id="n${i}" data-in="player" data-v="${i}" value="${esc(p)}" maxlength="14" placeholder="Naam" autocomplete="off" autocapitalize="words" enterkeyhint="next" list="known"></label>`).join('')}</div>
      <datalist id="known">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <h2>Scoresysteem</h2>
      <div class="sys">${Object.entries(SYS).map(([k, s]) => `<button data-a="sys" data-v="${k}" aria-pressed="${N.sys === k}"><i aria-hidden="true">${s.ch}</i><span><b>${s.name}</b><small>${s.sub}</small></span></button>`).join('')}</div>
      <h2>Huisregels</h2>
      <div class="opts">
      ${N.sys === 'nts' ? `<div><span>Minimaal om uit te gaan</span>${seg('opt:min', o.min, [[0, 'Geen'], [1, '1 verd.'], [2, '2 verd.']])}</div>
        <div><span>Limiet per hand</span>${seg('opt:limit', o.limit, [[500, '500'], [1000, '1000'], [2000, '2000']])}</div>` : ''}
      ${N.sys === 'hk' ? `<div><span>Minimaal om uit te gaan</span>${seg('opt:min', o.min, [[0, '0 fan'], [1, '1 fan'], [3, '3 fan'], [4, '4 fan']])}</div>
        <div><span>Wie betaalt bij een weggelegde steen</span>${seg('opt:pay', o.pay, [['one', 'Alleen de weggever'], ['all', 'Iedereen, weggever dubbel']])}</div>` : ''}
      ${N.sys !== 'mcr' ? `<div><span>Oost wint of remise</span>${seg('opt:stay', o.stay, [[true, 'Oost blijft'], [false, 'Winden draaien']])}</div>` : ''}
      <div><span>Bloemen en seizoenen${N.sys === 'nts' ? '<small>Niet in de NTS. Huisregel: 4 punten per steen, eigen steen verdubbelt.</small>' : ''}</span>${seg('opt:useFlowers', o.useFlowers, [[true, 'Meetellen'], [false, 'Niet']])}</div>
      </div></section>
      <div class="bar"><button class="primary" data-a="create">Potje starten</button></div>`;
  }

  /* ---------- scherm: potje ---------- */
  function table(g, st) {
    const seat = pos => {
      const p = st.seats[pos], w = (pos - st.dealer + 4) % 4;
      return `<div class="seat s${pos} ${w === 0 && !g.done ? 'east' : ''}">${windTile(w)}<span><i>${esc(g.players[p])}</i><b class="${st.tot[p] < 0 ? 'neg' : ''}">${plain(st.tot[p])}</b></span></div>`;
    };
    return `<div class="table">${[0, 1, 2, 3].map(seat).join('')}<div class="center"><i aria-hidden="true">${WCH[st.round % 4]}</i><span>${WINDS[st.round % 4]}ronde</span><small>spel ${st.hand}</small></div></div>`;
  }
  function gameView() {
    const g = game(); if (!g) { view = { v: 'home' }; return home(); }
    const st = replay(g), unit = g.sys === 'hk' ? 'fan' : 'pt';
    const rank = [0, 1, 2, 3].sort((a, b) => st.tot[b] - st.tot[a]);
    const place = p => 1 + st.tot.filter(x => x > st.tot[p]).length;
    const rows = st.rows.slice().reverse().map(x => {
      const what = x.r.t === 'win' ? `<b>${esc(g.players[x.r.winner])}</b> ${plain(x.value)} ${unit}${x.r.self ? ', zelf gepakt' : ''}`
        : { draw: 'Remise', seats: 'Plaatsen gewisseld', corr: 'Correctie' }[x.r.t];
      const n = x.r.t === 'win' || x.r.t === 'draw' ? `<span class="nr">${x.st.hand}</span>` : '<span class="nr">·</span>';
      return `<button class="hist" data-a="detail" data-v="${x.i}">${n}<span class="what">${what}</span>${x.r.t === 'draw' || x.r.t === 'seats' ? '' : `<span class="ds">${x.d.map((d, p) => `<span class="${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}"><i>${esc(g.players[p])}</i>${fmt(d) || '0'}</span>`).join('')}</span>`}</button>`;
    }).join('');
    return head(SYS[g.sys].name, back('home', 'Naar overzicht'), `<button class="back" data-a="menu" aria-label="Meer opties"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg></button>`) +
      `<section>${g.done ? `<ol class="rank">${rank.map(p => `<li class="${place(p) === 1 ? 'first' : ''}"><span>${place(p)}</span><b>${esc(g.players[p])}</b><em class="${st.tot[p] < 0 ? 'neg' : ''}">${plain(st.tot[p])}</em></li>`).join('')}</ol>` : table(g, st)}
      ${!g.done && st.round >= 4 ? '<p class="note">De vier rondes zijn gespeeld. Rond het potje af via het menu rechtsboven, of speel door.</p>' : ''}
      <h2>Verloop</h2>${rows || '<p class="empty">Nog geen rondes gespeeld.</p>'}</section>
      <div class="bar">${g.done ? '<button class="ghost" data-a="reopen">Potje hervatten</button>' : W && W.id === g.id ? '<button class="primary" data-a="resume">Verder met deze ronde</button>' : '<button class="primary" data-a="round">Ronde invoeren</button>'}</div>`;
  }

  /* ---------- scherm: ronde invoeren ---------- */
  function sources(g) { // spelers van wie de steen kan komen
    return [0, 1, 2, 3].filter(p => p !== W.r.winner).map(p => [p, `Van ${esc(g.players[p])}`]);
  }
  function stepWho(g, st) {
    const r = W.r;
    return `<h2>Wie heeft mahjong?</h2>
      <div class="who">${[0, 1, 2, 3].map(pos => st.seats[(pos + st.dealer) % 4]).map((p, w) => `<button data-a="winner" data-v="${p}" aria-pressed="${r.winner === p}">${windTile(w)}<b>${esc(g.players[p])}</b><small>${WINDS[w]}</small></button>`).join('')}</div>
      ${r.winner == null ? '<button class="ghost wide" data-a="draw">Remise: niemand heeft mahjong</button>' : `<h2>Waar kwam de winnende steen vandaan?</h2>
      <div class="stack"><button class="pick" data-a="self" aria-pressed="${r.self === true}">Zelf gepakt van de muur</button>
      ${g.sys === 'nts' ? `<button class="pick" data-a="from" data-v="" aria-pressed="${r.self === false}">Weggelegd door een ander</button>`
        : sources(g).map(([p, l]) => `<button class="pick" data-a="from" data-v="${p}" aria-pressed="${r.self === false && r.from === p}">${l}</button>`).join('')}</div>`}`;
  }

  const loser = p => (W.r.losers[p] ||= { mode: 'hand', pts: '', sets: [], type: 'none', waiting: '', flowers: [] });
  const cur = () => W.target == null ? W.r.hand : loser(W.target);
  const nTiles = h => h.sets.reduce((a, s) => a + MJ.setTiles(s).length, 0);
  function canAdd(t, i) {
    const h = cur(), s = { t, i };
    if (t === 'c' && (i > 26 || i % 9 > 6)) return false;
    const c = MJ.countTiles([...h.sets, s]);
    if (c.some(x => x > 4)) return false;
    const target = (W.target == null ? 14 : 13) + [...h.sets, s].filter(x => x.t === 'k').length;
    return nTiles({ sets: [...h.sets, s] }) <= target;
  }
  function tray(h, isWinner, res) {
    const full = isWinner && nTiles(h) === MJ.handTarget(h);
    if (!h.sets.length) return `<div class="tray empty"><p>${isWinner ? 'Kies hieronder een soort set en tik op de steen.' : 'Voer alleen de pungs, kongs en paren in. Chows tellen niet.'}</p>${isWinner ? '<button class="chip" data-a="orphans">13 wezen invullen</button>' : ''}</div>`;
    let winDone = false;
    return `<div class="tray">${h.sets.map((s, k) => {
      const tiles = MJ.setTiles(s).map((i, j) => {
        const w = isWinner && h.win === i && h.winSet === k && !winDone && (winDone = true);
        return `<button class="tile ${w ? 'win' : ''}" data-a="tap" data-v="${k}:${i}" aria-label="${MJ.tileName(i)}${w ? ', winnende steen' : ''}">${tileArt(i)}</button>`;
      }).join('');
      return `<div class="set ${W.sel === k ? 'sel' : ''}"><div class="tiles ${s.t === 'k' && !s.o ? 'hidden' : ''}">${tiles}</div>${'cpk'.includes(s.t) ? `<button class="od" data-a="flip" data-v="${k}" aria-label="Set is ${s.o ? 'open' : 'dicht'}, tik om te wisselen">${s.o ? 'open' : 'dicht'}</button>` : ''}</div>`;
    }).join('')}</div>
    <div class="tools"><span class="hint ${res && !res.ok && res.invalid ? 'bad' : ''}">${isWinner ? (res.ok ? 'Winnende steen: ' + (h.win == null ? '–' : MJ.tileName(h.win).toLowerCase()) : esc(res.err)) : plural(nTiles(h), 'steen', 'stenen')}</span>
      <button class="chip" data-a="del">${W.sel != null && h.sets[W.sel] ? 'Wis gekozen set' : 'Wis laatste'}</button></div>`;
  }
  function pad(isWinner) {
    const m = W.pad.mode, modes = [['c', 'Chow'], ['p', 'Pung'], ['k', 'Kong'], ['2', 'Paar'], ['1', 'Los']].filter(([k]) => isWinner || 'pk2'.includes(k));
    const t = i => `<button class="tile" data-a="add" data-v="${i}" aria-label="${MJ.tileName(i)}" ${canAdd(m, i) ? '' : 'disabled'}>${tileArt(i)}</button>`;
    const r = (a, b) => Array.from({ length: b - a }, (_, k) => t(a + k)).join('');
    return `<div class="pad">${seg('mode', m, modes)}
      <div class="odrow"><span>${m === 'c' ? 'Tik op de laagste steen' : { p: 'Drie gelijke stenen', k: 'Vier gelijke stenen', 2: 'Twee gelijke stenen', 1: 'Voor bijzondere handen' }[m]}</span>${'cpk'.includes(m) ? seg('open', W.pad.open, [[true, 'Open'], [false, 'Dicht']]) : ''}</div>
      <div class="grid">${r(0, 27)}</div><div class="grid h">${r(27, 34)}</div></div>`;
  }
  const FL = ['梅', '蘭', '菊', '竹', '春', '夏', '秋', '冬'], FN = ['Bloem', 'Seizoen'];
  const flowerRow = sel => `<h3>Bloemen en seizoenen</h3><div class="flowers">${FL.map((c, i) => `<button data-a="flower" data-v="${i}" aria-pressed="${sel.includes(i)}" aria-label="${FN[+(i > 3)]} ${i % 4 + 1}, ${WINDS[i % 4]}"><small>${i % 4 + 1}</small>${c}</button>`).join('')}</div>`;

  function flags(g, st) {
    const r = W.r, s = g.sys, east = seatOf(st, r.winner) === 0, f = [];
    if (r.self) {
      f.push(['last', 'Laatste steen van de muur'], ['kong', 'Extra steen na kong']);
      if (s !== 'mcr') f.push(['kong2', 'Kong op kong']);
      if (s !== 'mcr' && east) f.push(['heaven', 'Direct bij het delen']);
    } else {
      if (s !== 'nts') f.push(['last', 'Laatste weggelegde steen']);
      f.push(['rob', 'Kongroof']);
      if (s !== 'mcr' && !east) f.push(['earth', 'Eerste steen van Oost']);
    }
    if (s === 'mcr') f.push(['lastOfKind', 'Vierde van zijn soort']);
    return `<h3>Bijzonderheden</h3><div class="chips">${f.map(([k, l]) => chip('flag', k, l, r.x[k])).join('')}</div>`;
  }
  const unitOf = g => g.sys === 'hk' ? 'fan' : 'punten';
  const valueText = (g, v) => g.sys === 'hk' && v >= 20 ? 'Limiet' : `${plain(v)} ${unitOf(g)}`;
  function minText(g) {
    return { nts: `Voor mahjong zijn minimaal ${plural(g.opts.min, 'verdubbeling', 'verdubbelingen')} nodig.`, hk: `Voor mahjong is minimaal ${g.opts.min} fan nodig.`, mcr: 'Voor mahjong zijn minimaal 8 punten nodig, zonder geluksstenen.' }[g.sys];
  }
  const scoreWinner = (g, st) => MJ.score(g.sys, W.r.hand, ctxFor(g, W.r, st, W.r.winner));

  function stepHand(g, st) {
    const r = W.r;
    const title = (v, l) => `<div class="h2row"><h2>${esc(g.players[r.winner])}</h2><button class="chip" data-a="hmode" data-v="${v}">${l}</button></div>`;
    if (r.mode === 'manual') return `${title('hand', 'Stenen invoeren')}
      <label class="num"><span>${{ nts: 'Punten na verdubbelen', hk: 'Aantal fan (limiet = 20)', mcr: 'Punten, met geluksstenen' }[g.sys]}</span><input id="manual" data-in="manual" inputmode="numeric" pattern="[0-9]*" value="${esc(r.manual)}" placeholder="0" autocomplete="off"></label>`;
    const res = scoreWinner(g, st);
    return `${title('manual', g.sys === 'hk' ? 'Fan intypen' : 'Punten intypen')}
      ${tray(r.hand, true, res)}${pad(true)}${flags(g, st)}${g.opts.useFlowers ? flowerRow(r.flowers) : ''}`;
  }
  function stepLosers(g, st) {
    if (W.target != null) {
      const p = W.target, l = loser(p), s = MJ.scoreNtsLoser(l, ctxFor(g, W.r, st, p));
      return `<h2>Hand van ${esc(g.players[p])}</h2>${tray(l, false)}${pad(false)}
        <h3>Alle dertien stenen samen</h3><div class="chips">${[['none', 'Gemengd'], ['half', 'Eén soort + troeven'], ['orphans', '1/9 + troeven'], ['vclean', '1/9 van één soort + troeven'], ['full', 'Eén soort'], ['honors', 'Alleen troeven']].map(([k, t]) => chip('ltype', k, t, l.type === k)).join('')}</div>
        ${g.opts.useFlowers ? flowerRow(l.flowers) : ''}
        <h3>Wachtend op een onregelmatig limietspel</h3><select id="waiting" data-in="waiting" aria-label="Wachtend limietspel"><option value="">Nee</option>${MJ.NTS_IRREGULAR.map(([n, v]) => `<option ${l.waiting === n ? 'selected' : ''} value="${n}">${n} (${v / 2})</option>`).join('')}</select>
        ${s.lines.length ? lines(s, 'nts') : ''}`;
    }
    return `<h2>Punten van de anderen</h2><p class="sub">Zij verrekenen onderling. Voer stenen in of typ zelf het totaal na verdubbelen.</p>
      ${[0, 1, 2, 3].filter(p => p !== W.r.winner).map(p => {
        const l = loser(p), v = l.mode === 'pts' ? null : MJ.scoreNtsLoser(l, ctxFor(g, W.r, st, p)).value;
        return `<div class="card loser">${windTile(seatOf(st, p))}<b>${esc(g.players[p])}</b>${seg('lmode:' + p, l.mode, [['hand', 'Stenen'], ['pts', 'Punten']])}
          ${l.mode === 'pts' ? `<input id="l${p}" data-in="lpts" data-v="${p}" inputmode="numeric" pattern="[0-9]*" value="${esc(l.pts)}" placeholder="0" aria-label="Punten van ${esc(g.players[p])}" autocomplete="off">` : `<button class="chip go" data-a="target" data-v="${p}">${l.sets.length || l.waiting || l.type !== 'none' || l.flowers.length ? `${plain(v)} punten` : 'Invoeren'}</button>`}</div>`;
      }).join('')}`;
  }
  function lines(res, sys) {
    const val = l => l.lim != null ? (l.lim === 'Limiet' ? 'limiet' : plain(l.lim)) : l.p != null ? `${l.p}` : l.x != null ? `×${2 ** l.x}` : `${l.f}`;
    const body = res.lines.map(l => `<tr><td>${esc(l.n)}</td><td>${val(l)}</td></tr>`).join('');
    const foot = res.limitHand || sys !== 'nts' ? '' : `<tr class="tot"><td>${res.points} punten, ${plural(res.doubles, 'verdubbeling', 'verdubbelingen')}${res.capped ? ` (${plain(res.raw)}, begrensd)` : ''}</td><td>${plain(res.value)}</td></tr>`;
    const foot2 = sys !== 'nts' && !res.limitHand ? `<tr class="tot"><td>Totaal${res.capped ? ` (${res.raw} fan, begrensd)` : ''}</td><td>${res.value}</td></tr>` : '';
    return `<table class="lines">${body}${foot}${foot2}</table>`;
  }
  const deltas = (g, d) => `<div class="deltas">${d.map((x, p) => `<div><span>${esc(g.players[p])}</span><b class="${x > 0 ? 'pos' : x < 0 ? 'neg' : ''}">${fmt(x) || '0'}</b></div>`).join('')}</div>`;
  function stepSum(g, st) {
    const o = outcome(g, W.r, st), r = W.r;
    return `<h2>${esc(g.players[r.winner])} heeft mahjong</h2>${bigValue(g, o)}${o.res && !o.res.minOk ? `<p class="warn">${minText(g)} Deze hand haalt dat niet.</p>` : ''}
      <h3>Verrekening</h3>${deltas(g, o.d)}${o.res ? `<h3>Zo is de hand geteld</h3>${lines(o.res, g.sys)}` : ''}
      ${r.edit || W.edit != null ? `<div class="row wrap"><button class="ghost" data-a="step" data-v="0">Winnaar wijzigen</button><button class="ghost" data-a="step" data-v="1">Hand wijzigen</button></div>` : ''}`;
  }
  const bigValue = (g, o) => `<p class="big">${valueText(g, o.value)}</p>`;
  // Stappen: 0 wie · 1 hand · 1.5 verliezers (alleen NTS) · 2 overzicht
  function roundView() {
    const g = game(), st = wState(), r = W.r;
    let body, bar = '';
    const next = (label, ok, act = 'next') => `<button class="primary" data-a="${act}" ${ok ? '' : 'disabled'}>${label}</button>`;
    if (W.step === 0) {
      body = stepWho(g, st);
      bar = next('Hand invoeren', r.winner != null && r.self != null && (r.self || g.sys === 'nts' || r.from != null));
    } else if (W.step === 1) {
      body = stepHand(g, st);
      const res = r.mode === 'manual' ? null : scoreWinner(g, st);
      const ok = res ? res.ok : +r.manual > 0 || (g.sys === 'hk' && r.manual !== '');
      const v = res ? (res.ok ? valueText(g, res.value) : '') : ok ? valueText(g, capManual(g, r.manual)) : '';
      const low = res && res.ok && !res.minOk;
      bar = `<div class="live"><b>${v || '–'}</b><small class="${low ? 'bad' : ''}">${low ? 'onder het minimum' : res && res.ok && g.sys === 'nts' && !res.limitHand ? `${res.points} × ${2 ** res.doubles}` : ''}</small></div>${next(low ? 'Toch verder' : 'Verder', ok)}`;
    } else if (W.step === 1.5) {
      body = stepLosers(g, st);
      bar = W.target != null ? `<div class="live"><b>${plain(MJ.scoreNtsLoser(loser(W.target), ctxFor(g, r, st, W.target)).value)} punten</b></div>${next('Klaar', true, 'untarget')}` : next('Naar verrekening', true);
    } else { body = stepSum(g, st); bar = next(W.edit != null ? 'Wijziging opslaan' : 'Ronde opslaan', true, 'commit'); }
    return head(W.edit != null ? 'Ronde wijzigen' : `${WINDS[st.round % 4]}ronde, spel ${st.hand}`, back('prev'), '<button class="back txt" data-a="cancel">Stop</button>') + `<section class="round">${body}</section><div class="bar">${bar}</div>`;
  }

  /* ---------- onderbladen ---------- */
  function openSheet(fn) { sheetFn = fn; drawSheet(); }
  function drawSheet() {
    $('#sheet').innerHTML = sheetFn ? `<div class="veil" data-a="close"></div><div class="sheet" role="dialog" aria-modal="true">${sheetFn()}</div>` : '';
    document.body.classList.toggle('lock', !!sheetFn);
  }
  const closeSheet = () => { sheetFn = null; drawSheet(); };
  function confirmSheet(title, text, label, act, v = '') {
    openSheet(() => `<h2>${title}</h2><p>${text}</p><button class="danger" data-a="${act}" data-v="${esc(v)}">${label}</button><button class="ghost" data-a="close">Annuleren</button>`);
  }
  let toastT;
  function toast(t) { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => { e.className = ''; }, 2800); }

  function detailSheet(i) {
    const g = game(), x = replay(g).rows[i], r = x.r;
    if (r.t !== 'win') return `<h2>${{ draw: 'Remise', seats: 'Plaatsen gewisseld', corr: 'Correctie' }[r.t]}</h2>${r.t === 'corr' ? deltas(g, x.d) : ''}<button class="danger" data-a="askdel" data-v="${i}">Verwijderen</button><button class="ghost" data-a="close">Sluiten</button>`;
    const h = r.mode === 'hand' ? `<div class="tray static">${r.hand.sets.map((s, k) => { let d = false; return `<div class="set"><div class="tiles">${MJ.setTiles(s).map(t => { const w = !d && r.hand.winSet === k && r.hand.win === t && (d = true); return `<span class="tile ${w ? 'win' : ''}">${tileArt(t)}</span>`; }).join('')}</div>${'cpk'.includes(s.t) ? `<span class="od">${s.o ? 'open' : 'dicht'}</span>` : ''}</div>`; }).join('')}</div>` : '';
    const from = r.self ? 'zelf gepakt' : r.from != null ? `steen van ${esc(g.players[r.from])}` : 'van tafel';
    return `<h2>Spel ${x.st.hand}: ${esc(g.players[r.winner])}</h2><p>${valueText(g, x.value)}, ${from}</p>${h}${deltas(g, x.d)}${x.res && x.res.ok ? lines(x.res, g.sys) : ''}
      ${g.sys === 'nts' ? `<p class="sub">Anderen: ${[0, 1, 2, 3].filter(p => p !== r.winner).map(p => `${esc(g.players[p])} ${plain(x.losers[p])}`).join(' · ')}</p>` : ''}
      ${g.done ? '' : `<button class="primary" data-a="edit" data-v="${i}">Wijzigen</button><button class="danger" data-a="askdel" data-v="${i}">Verwijderen</button>`}<button class="ghost" data-a="close">Sluiten</button>`;
  }
  const menuSheet = () => {
    const g = game();
    return `<h2>Dit potje</h2>${g.done ? '' : `<button class="ghost" data-a="seats">Plaatsen wisselen</button><button class="ghost" data-a="corr">Punten corrigeren of straf geven</button><button class="ghost" data-a="finish">Potje afronden</button>`}
      <button class="danger" data-a="askgame">Potje verwijderen</button><button class="ghost" data-a="close">Sluiten</button>`;
  };
  let S = null;
  const seatsSheet = () => {
    const g = game(), st = replay(g);
    return `<h2>Plaatsen wisselen</h2><p>Tik twee spelers aan om ze van plaats te laten ruilen.</p><div class="who">${S.order.map((p, pos) => `<button data-a="swap" data-v="${pos}" aria-pressed="${S.pick === pos}">${windTile((pos - st.dealer + 4) % 4)}<b>${esc(g.players[p])}</b></button>`).join('')}</div><button class="primary" data-a="saveseats">Opslaan</button><button class="ghost" data-a="close">Annuleren</button>`;
  };
  const corrSheet = () => `<h2>Correctie</h2><p>Bijvoorbeeld een strafbetaling. Tik op + om er − van te maken.</p>${game().players.map((n, p) => `<label class="num"><span>${esc(n)}</span><button class="sign" data-a="sign" data-v="${p}" aria-label="Plus of min">${S.s[p] < 0 ? '−' : '+'}</button><input id="c${p}" data-in="corr" data-v="${p}" inputmode="numeric" pattern="[0-9]*" value="${esc(S.v[p])}" placeholder="0" autocomplete="off"></label>`).join('')}<button class="primary" data-a="savecorr">Opslaan</button><button class="ghost" data-a="close">Annuleren</button>`;

  /* ---------- acties ---------- */
  function addTile(i) {
    const h = cur(), m = W.pad.mode;
    if (!canAdd(m, i)) return;
    h.sets.push({ t: m, i, o: 'cpk'.includes(m) && W.pad.open });
    if (W.target == null) { h.win = null; h.winSet = null; }
    W.sel = null;
    const sets = h.sets.filter(s => 'cpk'.includes(s.t)).length;
    if (W.target == null && 'cpk'.includes(m) && sets === 4) W.pad.mode = '2';
  }
  function tapTile(k, i) {
    const h = cur(); W.sel = W.sel === k && h.winSet !== k ? null : k;
    if (W.target != null || nTiles(h) !== MJ.handTarget(h)) return;
    const s = h.sets[k];
    if (s.t === 'k') { toast('Een kong kan de winnende steen niet bevatten.'); return; }
    if (s.o) { s.o = false; toast('Deze set staat nu op ‘dicht’: je maakte hem pas af met de winnende steen.'); }
    h.win = i; h.winSet = k;
  }
  const stepOrder = g => g.sys === 'nts' ? [0, 1, 1.5, 2] : [0, 1, 2];
  function moveStep(d) {
    const o = stepOrder(game()), k = o.indexOf(W.step) + d;
    if (k < 0) { go({ v: 'game', id: W.id }); if (W.r.winner == null) W = null; saveDraft(); render(true); return; }
    W.step = o[k]; W.sel = null; W.target = null; render(true);
  }
  function commit() {
    const g = game(), r = W.r;
    if (W.edit != null) g.rounds[W.edit] = r; else g.rounds.push(r);
    W = null; save(); go({ v: 'game', id: g.id }); toast('Ronde opgeslagen');
  }
  const parse = v => v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(v) ? +v : v;

  const A = {
    home: () => { N = null; go({ v: 'home' }); },
    new: () => { const last = games.slice().sort((a, b) => b.date - a.date)[0]; const sys = last ? last.sys : 'nts'; N = { players: last ? last.players.slice() : ['', '', '', ''], sys, opts: { ...SYS[sys].opts, ...(last ? last.opts : {}) } }; go({ v: 'new' }); },
    sys: v => { N.sys = v; N.opts = { ...SYS[v].opts }; },
    create: () => {
      const names = N.players.map((p, i) => p.trim() || WINDS[i]);
      if (new Set(names.map(n => n.toLowerCase())).size < 4) { toast('Geef elke speler een eigen naam.'); return; }
      const g = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: Date.now(), sys: N.sys, opts: N.opts, players: names, rounds: [], done: false };
      games.push(g); N = null; save();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      go({ v: 'game', id: g.id });
    },
    open: v => go({ v: 'game', id: v }),
    resume: () => { if (games.some(g => g.id === W.id)) go({ v: 'round', id: W.id }); else W = null; },
    round: () => startRound(),
    menu: () => openSheet(menuSheet),
    detail: v => openSheet(() => detailSheet(+v)),
    edit: v => { closeSheet(); startRound(+v); },
    askdel: v => confirmSheet('Ronde verwijderen?', 'De standen en winden van latere rondes worden opnieuw berekend. Dit kun je niet terugdraaien.', 'Verwijderen', 'del1', v),
    del1: v => { const g = game(); g.rounds.splice(+v, 1); if (W && W.id === g.id) W = null; save(); closeSheet(); },
    askgame: () => confirmSheet('Potje verwijderen?', 'Alle rondes van dit potje verdwijnen van dit toestel. Dit kun je niet terugdraaien.', 'Potje verwijderen', 'delgame'),
    delgame: () => { const id = view.id; games = games.filter(g => g.id !== id); if (W && W.id === id) W = null; save(); closeSheet(); go({ v: 'home' }); },
    finish: () => { game().done = true; if (W && W.id === view.id) W = null; save(); closeSheet(); render(true); },
    reopen: () => { game().done = false; save(); },
    seats: () => { S = { order: replay(game()).seats.slice(), pick: null }; openSheet(seatsSheet); },
    swap: v => { v = +v; if (S.pick == null) S.pick = v; else { [S.order[S.pick], S.order[v]] = [S.order[v], S.order[S.pick]]; S.pick = null; } drawSheet(); },
    saveseats: () => { game().rounds.push({ t: 'seats', order: S.order }); if (W && W.id === view.id) W = null; save(); closeSheet(); },
    corr: () => { S = { v: ['', '', '', ''], s: [1, 1, 1, 1] }; openSheet(corrSheet); },
    sign: v => { S.s[v] *= -1; drawSheet(); },
    savecorr: () => { const d = S.v.map((x, p) => (+x || 0) * S.s[p]); if (d.some(Boolean)) { game().rounds.push({ t: 'corr', d }); save(); } closeSheet(); },
    close: closeSheet,

    winner: v => { v = +v; const r = W.r; if (r.winner === v) return; r.winner = v; if (r.from === v) { r.from = null; r.self = null; } delete r.losers[v]; r.x = {}; },
    self: () => { W.r.self = true; W.r.from = null; W.r.x = {}; },
    from: v => { W.r.self = false; W.r.from = v === '' ? null : +v; W.r.x = {}; },
    draw: () => { if (W.edit != null) game().rounds[W.edit] = { t: 'draw' }; else game().rounds.push({ t: 'draw' }); W = null; save(); go({ v: 'game', id: view.id }); toast('Remise opgeslagen'); },
    next: () => moveStep(1), prev: () => { if (W.target != null) { W.target = null; render(true); } else moveStep(-1); },
    step: v => { W.step = +v; render(true); },
    cancel: () => confirmSheet('Stoppen met invoeren?', 'Wat je voor deze ronde hebt ingevoerd, wordt niet bewaard.', 'Invoer weggooien', 'cancel2'),
    cancel2: () => { closeSheet(); W = null; go({ v: 'game', id: view.id }); },
    commit,
    hmode: v => { W.r.mode = v; },
    mode: v => { W.pad.mode = String(v); },
    add: v => addTile(+v),
    tap: v => { const [k, i] = v.split(':').map(Number); tapTile(k, i); },
    flip: v => { const h = cur(), s = h.sets[+v]; s.o = !s.o; if (s.o && h.winSet === +v) { h.win = null; h.winSet = null; } },
    del: () => { const h = cur(); h.sets.splice(W.sel != null && h.sets[W.sel] ? W.sel : h.sets.length - 1, 1); if (W.target == null) { h.win = null; h.winSet = null; } W.sel = null; },
    orphans: () => { W.r.hand.sets = MJ.ORPHANS.map(i => ({ t: '1', i, o: false })); W.pad.mode = '1'; toast('Tik nog de steen aan die je dubbel hebt.'); },
    flag: v => { const x = W.r.x; x[v] = !x[v]; if (x[v] && v === 'kong') x.kong2 = false; if (x[v] && v === 'kong2') x.kong = false; },
    flower: v => { v = +v; const t = W.target == null ? W.r : loser(W.target); t.flowers = t.flowers.includes(v) ? t.flowers.filter(x => x !== v) : [...t.flowers, v]; },
    target: v => { W.target = +v; W.sel = null; W.pad.mode = 'p'; render(true); },
    untarget: () => { W.target = null; W.sel = null; render(true); },
    ltype: v => { loser(W.target).type = v; },

    export: exportData, import: () => $('#file').click()
  };
  function act(a, v) {
    if (a === 'open' && view.v === 'round') { W.pad.open = v === 'true'; return; }
    if (a.startsWith('opt:')) { N.opts[a.slice(4)] = parse(v); return; }
    if (a.startsWith('lmode:')) { loser(+a.slice(6)).mode = v; return; }
    A[a](v);
  }

  async function exportData() {
    const d = new Date(), name = `mahjong-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const file = new File([JSON.stringify({ app: 'mahjong-score', v: 1, games })], name, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const validGame = g => g && typeof g.id === 'string' && SYS[g.sys] && Array.isArray(g.players) && g.players.length === 4 && Array.isArray(g.rounds) && g.opts && Number.isFinite(g.date);
  async function importData(file) {
    try {
      const j = JSON.parse(await file.text());
      const ok = (Array.isArray(j.games) ? j.games : []).filter(validGame);
      if (!ok.length) throw 0;
      ok.forEach(g => replay(g)); // onleesbare rondes geven hier een fout
      const have = new Set(games.map(g => g.id)), add = ok.filter(g => !have.has(g.id));
      games.push(...add); save(); render();
      toast(add.length ? `${plural(add.length, 'potje', 'potjes')} teruggezet` : 'Alle potjes uit deze kopie staan er al.');
    } catch { toast('Dit bestand is geen geldige reservekopie.'); }
  }

  /* ---------- tekenen en gebeurtenissen ---------- */
  function render(top) {
    if (view.v === 'round' && (!W || !game())) view = game() ? { v: 'game', id: view.id } : { v: 'home' };
    $('#app').innerHTML = { home, new: newGame, game: gameView, round: roundView }[view.v]();
    $('#app').className = 'v-' + view.v;
    if (top) window.scrollTo(0, 0);
    saveDraft();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    act(b.dataset.a, b.dataset.v); if (!(b.closest('#sheet') && sheetFn)) render();
  });
  document.addEventListener('input', e => {
    const t = e.target, k = t.dataset.in, v = t.dataset.v; if (!k) return;
    const digits = () => { t.value = t.value.replace(/\D/g, '').slice(0, 6); return t.value; };
    if (k === 'player') N.players[v] = t.value;
    if (k === 'waiting') { loser(W.target).waiting = t.value; render(); }
    if (k === 'lpts') { loser(+v).pts = digits(); saveDraft(); }
    if (k === 'corr') S.v[v] = digits();
    if (k === 'manual') {
      W.r.manual = digits(); const pos = t.selectionStart; render();
      const n = $('#manual'); n.focus(); n.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener('change', e => { if (e.target.id === 'file' && e.target.files[0]) importData(e.target.files[0]); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sheetFn) closeSheet();
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.in === 'player') { const n = $('#n' + (+e.target.dataset.v + 1)); n ? n.focus() : e.target.blur(); }
  });

  W = read(DRAFT, null);
  if (W && !games.some(g => g.id === W.id)) W = null;
  if (W) view = { v: 'round', id: W.id };
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
