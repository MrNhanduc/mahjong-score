/* Rekenkern voor de mahjong-app. Geen DOM: draait in de browser en in Node (tests).
 *
 * Stenen: 0-8 tekens 1-9 · 9-17 kringen 1-9 · 18-26 bamboe 1-9
 *         27-30 winden O Z W N · 31 rode, 32 groene, 33 witte draak
 * Geluksstenen: 0-3 bloemen (O Z W N) · 4-7 seizoenen (O Z W N)
 *
 * Hand: { sets: [{ t, i, o }], win }
 *   t = 'c' chow (i = laagste steen) | 'p' pung | 'k' kong | '2' paar | '1' losse steen
 *   o = true als de set open op tafel lag vóór de winnende steen
 *   win = de winnende steen (zit al in de sets)
 *
 * Bronnen: NMB "Nederlandse Toernooi Spelregels" (2002, uitgave 2019),
 * NMB "Mahjong Competitie Regels" (2023) + MCR Rulebook 2006,
 * NMB/Fu Hing "Hong Kong Mahjong" (2018).
 */
(function (root) {
  'use strict';

  const suit = i => (i < 27 ? Math.floor(i / 9) : 3);
  const num = i => (i < 27 ? (i % 9) + 1 : 0);
  const honor = i => i >= 27;
  const wind = i => i >= 27 && i < 31;
  const dragon = i => i >= 31;
  const terminal = i => i < 27 && (num(i) === 1 || num(i) === 9);
  const th = i => honor(i) || terminal(i);
  const GREEN = new Set([19, 20, 21, 23, 25, 32]);
  const REVERSIBLE = new Set([9, 10, 11, 12, 13, 16, 17, 19, 21, 22, 23, 25, 26, 33]);
  const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  const P1 = 9, P5 = 13, S1 = 18;

  const WINDS = ['Oost', 'Zuid', 'West', 'Noord'];
  const SUITS = ['Tekens', 'Kringen', 'Bamboe'];
  const tileName = i => i < 27 ? `${SUITS[suit(i)]} ${num(i)}`
    : wind(i) ? `${WINDS[i - 27]}enwind`
      : ['Rode draak', 'Groene draak', 'Witte draak'][i - 31];

  const setTiles = s => s.t === 'c' ? [s.i, s.i + 1, s.i + 2]
    : Array({ p: 3, k: 4, '2': 2, '1': 1 }[s.t]).fill(s.i);

  const zero = () => new Array(34).fill(0);
  function countTiles(sets) {
    const c = zero();
    for (const s of sets) for (const t of setTiles(s)) c[t]++;
    return c;
  }
  const sum = a => a.reduce((x, y) => x + y, 0);

  /* ---------- hand ontleden ---------- */

  // Alle manieren om `c` te verdelen in n sets en één paar.
  function decompose(c, n) {
    const out = [];
    if (sum(c) !== n * 3 + 2) return out;
    c = c.slice();
    const rec = (from, sets) => {
      let i = from;
      while (i < 34 && !c[i]) i++;
      if (i === 34) { out.push(sets.slice()); return; }
      if (c[i] >= 3) {
        c[i] -= 3; sets.push({ t: 'p', i }); rec(i, sets); sets.pop(); c[i] += 3;
      }
      if (i < 27 && num(i) <= 7 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--;
        sets.push({ t: 'c', i }); rec(i, sets); sets.pop();
        c[i]++; c[i + 1]++; c[i + 2]++;
      }
    };
    const res = [];
    for (let p = 0; p < 34; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2; out.length = 0; rec(0, []);
      for (const s of out) res.push({ sets: s, pair: p });
      c[p] += 2;
    }
    return res;
  }

  const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const knit = perm => perm.flatMap((s, k) => [0, 3, 6].map(d => s * 9 + k + d));
  const KNITS = PERMS.map(knit);

  const isSevenPairs = c => sum(c) === 14 && c.every(x => x % 2 === 0);
  const isOrphans = c => sum(c) === 14 && ORPHANS.every(i => c[i]) && ORPHANS.reduce((a, i) => a + c[i], 0) === 14;
  const isKnitHonors = c => sum(c) === 14 && c.every(x => x <= 1)
    && KNITS.some(k => c.every((x, i) => !x || honor(i) || k.includes(i)));

  // Onregelmatige limietspelen NTS (14 dichte stenen); geeft [naam, punten] of null.
  function ntsIrregular(c) {
    if (sum(c) !== 14) return null;
    const best = [];
    if (isOrphans(c)) best.push(['Dertien wezen', 2000]);
    const suits = [0, 1, 2].filter(s => c.slice(s * 9, s * 9 + 9).some(Boolean));
    const winds = c.slice(27, 31), dragons = c.slice(31, 34);
    if (suits.length === 1) {
      const n = c.slice(suits[0] * 9, suits[0] * 9 + 9);
      if (sum(n) === 14 && n.every((x, k) => x >= (k === 0 || k === 8 ? 3 : 1))) best.push(['Negen poorten', 2000]);
      if (n.every(x => x >= 1) && winds.every(x => x >= 1) && !sum(dragons)) best.push(['Windenslang', 1000]);
      if (n.every(x => x === 1) && dragons.every(x => x === 1) && sum(winds) === 2 && winds.includes(2)) best.push(['Drakenslang', 1000]);
      if (n.every((x, k) => x === (k < 7 ? 1 : 0)) && winds.every(x => x === 1) && dragons.every(x => x === 1)) best.push(['Hof van Peking', 1000]);
    }
    if (isSevenPairs(c)) {
      const h = sum(winds) + sum(dragons);
      const onlyTH = c.every((x, i) => !x || th(i));
      if (suits.length === 0) best.push(['Tweelingen van troefstenen', 2000]);
      else if (suits.length === 1 && !h) best.push(['Zuivere tweelingen', 1000]);
      else if (suits.length === 1 && onlyTH) best.push(['Zeer schone tweelingen', 1000]);
      else if (suits.length === 1) best.push(['Schone tweelingen', 500]);
      else best.push(['Zeven tweelingen', 250]);
    }
    return best.sort((a, b) => b[1] - a[1])[0] || null;
  }

  // Splits de ingevoerde hand in vaste sets (open + kongs) en losse dichte stenen.
  function split(hand) {
    const fixed = hand.sets.filter(s => s.t === 'k' || (s.o && (s.t === 'c' || s.t === 'p')));
    const free = hand.sets.filter(s => !fixed.includes(s));
    return { fixed, conc: countTiles(free), all: countTiles(hand.sets) };
  }

  function complete(sys, conc, nFixed) {
    if (decompose(conc, 4 - nFixed).length) return true;
    if (!nFixed && (isSevenPairs(conc) || isOrphans(conc))) return true;
    if (sys === 'nts' && !nFixed && ntsIrregular(conc)) return true;
    if (sys === 'mcr') {
      if (!nFixed && isKnitHonors(conc)) return true;
      if (nFixed <= 1 && knitStraight(conc, nFixed).length) return true;
    }
    return false;
  }

  function knitStraight(conc, nFixed) {
    const out = [];
    for (const k of KNITS) {
      if (!k.every(i => conc[i])) continue;
      const r = conc.slice(); k.forEach(i => r[i]--);
      for (const d of decompose(r, 1 - nFixed)) out.push({ ...d, knit: k });
    }
    return out;
  }

  // Op welke stenen wachtte de speler?
  function waits(sys, sp, win) {
    const c = sp.conc.slice(); c[win]--;
    const out = [];
    for (let t = 0; t < 34; t++) {
      const inHand = sp.all[t] - (t === win ? 1 : 0);
      if (inHand >= 4) continue;
      c[t]++;
      if (complete(sys, c, sp.fixed.length)) out.push(t);
      c[t]--;
    }
    return out;
  }

  // Alle lezingen van de hand, inclusief in welke set de winnende steen terechtkwam.
  function readings(sys, sp, win, self) {
    const fixed = sp.fixed.map(s => ({ t: s.t, i: s.i, open: !!s.o }));
    const n = 4 - fixed.length, out = [];
    const place = (d, extra) => {
      const base = d.sets.map(s => ({ ...s, open: false }));
      const seen = new Set();
      if (d.pair === win) out.push({ sets: [...fixed, ...base], pair: d.pair, wait: 'pair', ...extra });
      base.forEach((s, k) => {
        if (!setTiles(s).includes(win)) return;
        const key = s.t + s.i; if (seen.has(key)) return; seen.add(key);
        const sets = base.map((x, j) => j === k && !self ? { ...x, open: true, byDiscard: true } : x);
        let wait = s.t === 'p' ? 'pung' : 'chow';
        if (s.t === 'c') {
          const pos = win - s.i;
          if (pos === 1) wait = 'closed';
          else if ((pos === 2 && num(s.i) === 1) || (pos === 0 && num(s.i) === 7)) wait = 'edge';
        }
        out.push({ sets: [...fixed, ...sets], pair: d.pair, wait, ...extra });
      });
      if (extra && extra.knit && extra.knit.includes(win)) out.push({ sets: [...fixed, ...base], pair: d.pair, wait: 'knit', ...extra });
    };
    for (const d of decompose(sp.conc, n)) place(d);
    if (sys === 'mcr' && fixed.length <= 1) for (const d of knitStraight(sp.conc, fixed.length)) place(d, { knit: d.knit });
    // NTS: "de vogel eet cake" - kringen 1 vormt een paar met bamboe 1.
    if (sys === 'nts' && win === P1 && sp.conc[S1]) {
      const c = sp.conc.slice(); c[P1]--; c[S1]++;
      for (const d of decompose(c, n)) if (d.pair === S1) {
        out.push({ sets: [...fixed, ...d.sets.map(s => ({ ...s, open: false }))], pair: S1, wait: 'pair', bird: true });
      }
    }
    return out;
  }

  /* ---------- NTS (klassiek Chinees) ---------- */

  const NTS_IRREGULAR = [
    ['Negen poorten', 2000], ['Dertien wezen', 2000], ['Tweelingen van troefstenen', 2000],
    ['Windenslang', 1000], ['Drakenslang', 1000], ['Hof van Peking', 1000],
    ['Zuivere tweelingen', 1000], ['Zeer schone tweelingen', 1000], ['Schone tweelingen', 500], ['Zeven tweelingen', 250]];

  const pungPoints = s => (th(s.i) ? 4 : 2) * (s.open ? 1 : 2) * (s.t === 'k' ? 4 : 1);
  const setLabel = s => `${s.open ? 'Open' : 'Dichte'} ${s.t === 'k' ? 'kong' : 'pung'} ${tileName(s.i).toLowerCase()}`;

  function ntsCommon(sets, pairs, ctx) {
    const L = [];
    for (const s of sets) if (s.t === 'p' || s.t === 'k') L.push({ n: setLabel(s), p: pungPoints(s) });
    for (const i of pairs) {
      if (dragon(i)) L.push({ n: 'Paar draken', p: 2 });
      if (i === 27 + ctx.seat) L.push({ n: 'Paar eigen wind', p: 2 });
      if (i === 27 + ctx.round) L.push({ n: 'Paar wind van de ronde', p: 2 });
    }
    for (const s of sets) if (s.t === 'p' || s.t === 'k') {
      if (dragon(s.i)) L.push({ n: tileName(s.i), x: 1 });
      if (s.i === 27 + ctx.seat) L.push({ n: 'Eigen wind', x: 1 });
      if (s.i === 27 + ctx.round) L.push({ n: 'Wind van de ronde', x: 1 });
    }
    const pk = sets.filter(s => s.t !== 'c'), cl = pk.filter(s => !s.open);
    const opt = [];
    if (pk.filter(s => s.t === 'k').length === 4) opt.push({ n: 'Vier kongs', x: 3 });
    if (cl.filter(s => s.t === 'k').length >= 3) opt.push({ n: 'Drie dichte kongs', x: 2 });
    if (cl.length === 4) opt.push({ n: 'Vier dichte pungs', x: 2 });
    if (cl.length === 3) opt.push({ n: 'Drie dichte pungs', x: 1 });
    if (opt.length) L.push(opt.sort((a, b) => b.x - a.x)[0]);
    const fl = ctx.flowers || [];
    if (ctx.useFlowers && fl.length) {
      L.push({ n: `Geluksstenen (${fl.length}×)`, p: 4 * fl.length });
      const own = fl.filter(f => f % 4 === ctx.seat).length;
      if (own) L.push({ n: own === 2 ? 'Eigen bloem en seizoen' : 'Eigen gelukssteen', x: own });
    }
    return L;
  }

  const HAND_TYPES = {
    none: null,
    half: { n: 'Schoon spel', x: 1 },
    orphans: { n: 'Enen/negens met troefstenen', x: 1 },
    vclean: { n: 'Zeer schoon spel', x: 2 },
    full: { n: 'Zuiver spel', x: 3 },
    honors: { n: 'Alleen winden en draken', x: 3 }
  };
  function handType(all) {
    const tiles = all.map((x, i) => x ? i : -1).filter(i => i >= 0);
    const suits = new Set(tiles.filter(i => !honor(i)).map(suit));
    const h = tiles.some(honor), t = tiles.every(th);
    if (!suits.size) return 'honors';
    if (suits.size === 1 && !h) return 'full';
    if (suits.size === 1 && t) return 'vclean';
    if (suits.size === 1) return 'half';
    if (h && t) return 'orphans';
    return 'none';
  }

  function finishNts(lines, limit) {
    const points = sum(lines.map(l => l.p || 0)), doubles = sum(lines.map(l => l.x || 0));
    const raw = points * 2 ** doubles;
    return { lines, points, doubles, raw, value: Math.min(raw, limit), capped: raw > limit };
  }

  function scoreNts(hand, ctx) {
    const limit = ctx.limit || 2000, sp = split(hand), win = hand.win, self = ctx.self;
    const lim = (n, v) => ({ lines: [{ n, lim: v }], points: v, doubles: 0, raw: v, value: Math.min(v, limit), limitHand: true, minOk: true });
    const res = [];
    if (!sp.fixed.length) {
      const irr = ntsIrregular(sp.conc);
      if (irr) res.push(lim(...irr));
    }
    const only = waits('nts', sp, win).length === 1;
    const concealed = sp.fixed.every(s => !s.o);
    for (const r of readings('nts', sp, win, self)) {
      const { sets, pair } = r, all = sp.all;
      const pk = sets.filter(s => s.t !== 'c'), W = pk.filter(s => wind(s.i)).length, D = pk.filter(s => dragon(s.i)).length;
      const limits = [];
      if (ctx.heaven && self && ctx.seat === 0) limits.push(['Spel van de hemel', 2000]);
      if (ctx.earth && !self && ctx.seat !== 0) limits.push(['Spel van de aarde', 1000]);
      if (W === 4) limits.push(['Vier winden', 2000]);
      if (D === 3) limits.push(['Drie draken', 2000]);
      if (all.every((x, i) => !x || GREEN.has(i))) limits.push(['Jade spel', 2000]);
      if (pk.filter(s => s.t === 'k' && !s.open).length === 4) limits.push(['Vier dichte kongs', 2000]);
      if (pk.length === 4 && !r.bird && all.every((x, i) => !x || terminal(i))) limits.push(['Kop en staart', 2000]);
      if (handType(all) === 'full' && pk.length === 2 && pk.every(s => terminal(s.i)) && pk[0].i !== pk[1].i && [2, 5, 8].includes(num(pair))
        && isSnake(sets, pair)) limits.push(['Kronkelende slang', 1000]);
      if (limits.length) { res.push(lim(...limits.sort((a, b) => b[1] - a[1])[0])); continue; }

      const L = [{ n: 'Mahjong', p: 20 }];
      if (self) L.push({ n: 'Zelf gepakt', p: 2 });
      if (only && !r.bird) L.push({ n: 'Enig mogelijke steen', p: 2 });
      if (r.wait === 'pair') L.push({ n: 'Paar voltooid met laatste steen', p: 2 });
      if (r.bird) L.push({ n: 'De vogel eet cake', p: 10 });
      L.push(...ntsCommon(sets, r.bird ? [] : [pair], ctx));
      if (pk.length === 0) L.push({ n: 'Vier chows', x: 1 });
      if (pk.length === 4) L.push({ n: 'Vier pungs', x: 1 });
      if (all.every((x, i) => !x || !th(i))) L.push({ n: 'Pure eenvoud', x: 1 });
      if (W === 3 && wind(pair)) L.push({ n: 'Kleine vier winden', x: 1 });
      if (D === 2 && dragon(pair)) L.push({ n: 'Kleine drie draken', x: 1 });
      if (self && ctx.last) L.push(win === P1 ? { n: 'De maan van de bodem van de zee vissen', x: 3 } : { n: 'Winnen van de bodem van de zee', x: 1 });
      if (!self && ctx.rob) L.push({ n: 'Kongroof', x: 1 });
      if (self && (ctx.kong || ctx.kong2)) L.push(win === P5 ? { n: 'De pruimenbloesem van het dak plukken', x: 3 }
        : ctx.kong2 ? { n: 'Kong op kong', x: 2 } : { n: 'Kong met bloeiende bloemen', x: 1 });
      if (self && concealed) L.push({ n: 'Verborgen schat', x: 2 });
      const ht = HAND_TYPES[handType(all)]; if (ht) L.push(ht);
      const f = finishNts(L, limit);
      res.push({ ...f, minOk: f.doubles >= (ctx.min ?? 2) });
    }
    return best(res);
  }

  // Kronkelende slang: 111 + 999 + twee aansluitende chows + paar 2, 5 of 8.
  function isSnake(sets, pair) {
    const chows = sets.filter(s => s.t === 'c').map(s => num(s.i)).sort().join();
    return chows === { 2: '3,6', 5: '2,6', 8: '2,5' }[num(pair)];
  }

  // Verliezer: { sets, type, waiting, flowers }
  function scoreNtsLoser(l, ctx) {
    const limit = ctx.limit || 2000;
    const w = NTS_IRREGULAR.find(x => x[0] === l.waiting);
    if (w) return { lines: [{ n: `Wachtend: ${w[0]} (½)`, lim: w[1] / 2 }], points: w[1] / 2, doubles: 0, value: Math.min(w[1] / 2, limit) };
    const sets = l.sets.filter(s => s.t === 'p' || s.t === 'k').map(s => ({ t: s.t, i: s.i, open: !!s.o }));
    const L = ntsCommon(sets, l.sets.filter(s => s.t === '2').map(s => s.i), { ...ctx, flowers: l.flowers });
    const ht = HAND_TYPES[l.type || 'none']; if (ht) L.push(ht);
    return finishNts(L, limit);
  }

  /* ---------- Hongkong ---------- */

  function scoreHk(hand, ctx) {
    const min = ctx.min ?? 3, self = ctx.self, fl = ctx.useFlowers ? ctx.flowers || [] : [];
    const maxFan = ctx.pay === 'all' ? 6 : 10;
    const lim = n => ({ lines: [{ n, lim: 'Limiet' }], fan: 20, value: 20, limitHand: true, minOk: true });
    const F = [];
    if (ctx.useFlowers) {
      if (!fl.length) F.push({ n: 'Geen geluksstenen', f: 1 });
      const g = [[0, 'bloem', 'Alle bloemen'], [4, 'seizoen', 'Alle seizoenen']];
      const part = [];
      for (const [o, one, full] of g) {
        const n = fl.filter(f => f >= o && f < o + 4).length;
        if (n === 4) part.push({ n: full, f: 2 });
        else if (fl.includes(o + ctx.seat)) part.push({ n: `Eigen ${one}`, f: 1 });
      }
      if (fl.length === 7) F.push({ n: 'Zeven geluksstenen', f: 3 }); else F.push(...part);
    }
    if (fl.length === 8) return lim('Acht geluksstenen');
    const done = L => {
      const raw = sum(L.map(l => l.f));
      return { lines: L, fan: Math.min(raw, maxFan), raw, value: Math.min(raw, maxFan), capped: raw > maxFan, minOk: raw >= min };
    };
    if (!hand.sets.length && fl.length === 7) return { ...done(F), minOk: true };
    const sp = split(hand), win = hand.win, all = sp.all, res = [];
    const concealed = sp.fixed.every(s => !s.o);
    const type = handType(all);
    const common = (skipSelf) => {
      const L = [];
      if (self && !skipSelf) L.push({ n: 'Zelf gepakt', f: 1 });
      if (ctx.last) L.push(self && win === P1 ? { n: 'Maan eet cake', f: 5 } : { n: 'Laatste steen voor remise', f: 1 });
      if (ctx.rob && !self) L.push({ n: 'Kongroof', f: 1 });
      if (self && (ctx.kong || ctx.kong2)) L.push({ n: 'Extra steen na kong', f: 1 });
      if (self && ctx.kong2) L.push({ n: 'Kong op kong', f: 4 });
      if (type === 'half' || type === 'vclean') L.push({ n: 'Schoon spel', f: 5 });
      if (type === 'full') L.push({ n: 'Superschoon spel', f: 8 });
      return [...L, ...F];
    };
    const isLim = [];
    if (ctx.heaven && self && ctx.seat === 0) isLim.push('Spel van de hemel');
    if (ctx.earth && !self && ctx.seat !== 0) isLim.push('Spel van de aarde');
    if (!sp.fixed.length) {
      if (isOrphans(sp.conc)) return lim('Dertien wezen');
      const irr = ntsIrregular(sp.conc);
      if (irr && irr[0] === 'Negen poorten') return lim('Negen poorten');
      if (isSevenPairs(sp.conc)) res.push(isLim.length ? lim(isLim[0]) : done([{ n: 'Zeven tweelingen', f: 4 }, ...common()]));
    }
    for (const r of readings('hk', sp, win, self)) {
      const { sets, pair } = r, pk = sets.filter(s => s.t !== 'c');
      const W = pk.filter(s => wind(s.i)).length, D = pk.filter(s => dragon(s.i)).length;
      const l = isLim.slice();
      if (W === 4) l.push('Vier grote winden');
      if (D === 3) l.push('Drie grote wijzen');
      if (type === 'honors') l.push('Alleen winden en draken');
      if (all.every((x, i) => !x || terminal(i))) l.push('Pungen van enen en negens');
      if (pk.length === 4 && pk.every(s => s.t === 'p' && !s.open)) l.push('Verborgen schat');
      if (l.length) { res.push(lim(l[0])); continue; }
      const L = [];
      if (pk.length === 0 && !honor(pair)) L.push({ n: 'Vier chows', f: 1 });
      if (pk.length === 4) L.push({ n: 'Vier pungen', f: 5 });
      if (D === 2 && dragon(pair)) L.push({ n: 'Drie kleine wijzen', f: 8 });
      else for (const s of pk) if (dragon(s.i)) L.push({ n: `Pung ${tileName(s.i).toLowerCase()}`, f: 1 });
      if (W === 3 && wind(pair)) L.push({ n: 'Vier kleine winden', f: 8 });
      for (const s of pk) {
        if (s.i === 27 + ctx.seat) L.push({ n: 'Pung eigen wind', f: 1 });
        if (s.i === 27 + ctx.round) L.push({ n: 'Pung wind van de ronde', f: 1 });
      }
      if (concealed) L.push({ n: 'Geheel verborgen spel', f: 1 });
      res.push(done([...L, ...common()]));
    }
    return best(res);
  }

  /* ---------- MCR ---------- */

  const M = {
    bigWinds: ['Grote vier winden', 88], bigDragons: ['Grote drie draken', 88], green: ['Jade spel', 88], gates: ['Negen poorten', 88],
    kong4: ['Vier kongs', 88], shiftPairs: ['Zeven zuivere oplopende tweelingen', 88], orphans13: ['Dertien wezen', 88],
    allTerm: ['Alleen hoekstenen', 64], litWinds: ['Kleine vier winden', 64], litDragons: ['Kleine drie draken', 64], allHonors: ['Alleen troefstenen', 64],
    conc4: ['Vier gesloten pungs', 64], pureTermChows: ['Zuivere hoeksteen chows', 64],
    quadChow: ['Vier zuivere chows', 48], shiftPung4: ['Vier zuivere oplopende pungs', 48],
    shiftChow4: ['Vier zuivere oplopende chows', 32], kong3: ['Drie kongs', 32], allTH: ['Alleen hoek- en troefstenen', 32],
    pairs7: ['Zeven tweelingen', 24], greaterKnit: ['Alle troefstenen & verweven straat', 24], allEven: ['Alleen even pungs', 24], fullFlush: ['Zuiver spel', 24],
    tripleChow: ['Drie zuivere chows', 24], shiftPung3: ['Drie zuivere oplopende pungs', 24], upper3: ['Hoogste drie', 24], middle3: ['Middelste drie', 24], lower3: ['Laagste drie', 24],
    pureStraight: ['Zuivere straat', 16], termChows3: ['Driekleurs hoeksteen chows', 16], shiftChow3: ['Drie zuivere oplopende chows', 16],
    allFives: ['Overal vijven', 16], triplePung: ['Drievoudige pungs', 16], conc3: ['Drie gesloten pungs', 16],
    lesserKnit: ['Minder troefstenen & verweven straat', 12], knitStraight: ['Verweven straat', 12], upper4: ['Hoogste vier', 12], lower4: ['Laagste vier', 12], bigWinds3: ['Grote drie winden', 12],
    mixStraight: ['Gemengde straat', 8], reversible: ['Omkeerbare stenen', 8], mixTriple: ['Drie gemengde chows', 8], mixShiftPung: ['Drie gemengde oplopende pungs', 8],
    chicken: ['Kippenspel', 8], lastDraw: ['Laatste steen getrokken', 8], lastClaim: ['Laatste weggelegde steen', 8], replacement: ['Extra steen na kong', 8], rob: ['Kongroof', 8], concKong2: ['Twee verborgen kongs', 8],
    allPungs: ['Alleen pungs', 6], halfFlush: ['Schoon spel', 6], mixShiftChow: ['Gemengde oplopende chows', 6], allTypes: ['Alle soorten', 6], melded: ['Open spel', 6], kongMix: ['Een open en een verborgen kong', 6], dragons2: ['Twee draken', 6],
    outside: ['Buitenspel', 4], fullyConc: ['Geheel verborgen spel', 4], openKong2: ['Twee open kongs', 4], lastOfKind: ['Laatste steen', 4],
    dragonPung: ['Pung van draken', 2], prevalent: ['Heersende wind', 2], seatWind: ['Eigen wind', 2], concHand: ['Gesloten spel', 2], allChows: ['Alleen chows', 2], hog: ['Vier dezelfde stenen', 2],
    doublePung: ['Dubbele pung', 2], conc2: ['Twee verborgen pungs', 2], concKong: ['Verborgen kong', 2], simples: ['Eenvoudige stenen', 2],
    pureDouble: ['Twee zuivere chows', 1], mixDouble: ['Twee gemengde chows', 1], shortStraight: ['Kleine straat', 1], twoTerm: ['Twee hoeksteen chows', 1],
    pungTH: ['Pung hoek- en windstenen', 1], openKong: ['Open kong', 1], voided: ['Een ontbrekende soort', 1], noHonors: ['Geen winden of draken', 1],
    edge: ['Wachtend op randsteen', 1], closed: ['Wachtend op middelste steen', 1], single: ['Wachtend op sluitpaar', 1], self: ['Zelf gepakt', 1], flower: ['Gelukssteen', 1]
  };
  // Wat telt niet mee naast deze combinatie (niet-herhalen-principe).
  const EXCL = {
    bigWinds: 'bigWinds3 allPungs prevalent seatWind pungTH', bigDragons: 'dragons2 dragonPung', green: 'halfFlush voided',
    gates: 'fullFlush concHand pungTH noHonors', kong4: 'allPungs single', shiftPairs: 'pairs7 fullFlush noHonors concHand single',
    orphans13: 'allTypes concHand single allTH outside', allTerm: 'allTH outside allPungs pungTH noHonors', litWinds: 'bigWinds3',
    litDragons: 'dragons2 dragonPung', allHonors: 'allTH outside allPungs pungTH', conc4: 'allPungs concHand',
    pureTermChows: 'pairs7 fullFlush allChows noHonors', quadChow: 'hog', shiftPung4: 'allPungs', allTH: 'allPungs pungTH outside',
    pairs7: 'concHand single', greaterKnit: 'allTypes concHand single', lesserKnit: 'allTypes concHand single', allEven: 'allPungs simples noHonors',
    fullFlush: 'noHonors', upper3: 'upper4 noHonors', middle3: 'simples noHonors', lower3: 'lower4 noHonors',
    termChows3: 'allChows noHonors', allFives: 'simples noHonors', upper4: 'noHonors', lower4: 'noHonors', reversible: 'voided',
    lastDraw: 'self', replacement: 'self', rob: 'lastOfKind', melded: 'single', dragons2: 'dragonPung', fullyConc: 'self',
    allChows: 'noHonors', simples: 'noHonors'
  };

  const combos = (a, k) => k === 0 ? [[]] : a.flatMap((x, i) => combos(a.slice(i + 1), k - 1).map(r => [x, ...r]));

  // Beste keuze uit fans die sets combineren. Een set die al meedoet mag maar één
  // keer aan een nieuwe set gekoppeld worden (union-find: geen kringen).
  function linkFans(sets, big, pairFan) {
    let bestR = { v: 0, f: [] };
    for (const g of [null, ...big]) {
      const par = sets.map((_, i) => i), find = x => par[x] === x ? x : find(par[x]);
      const f = [];
      if (g) { f.push(g.f); g.s.forEach(i => { par[find(i)] = find(g.s[0]); }); }
      const edges = combos(sets.map((_, i) => i), 2).map(([a, b]) => ({ a, b, f: pairFan(sets[a], sets[b]) })).filter(e => e.f);
      edges.sort((x, y) => (x.f === 'pureDouble' ? 0 : 1) - (y.f === 'pureDouble' ? 0 : 1));
      for (const e of edges) if (find(e.a) !== find(e.b)) { par[find(e.a)] = find(e.b); f.push(e.f); }
      const v = sum(f.map(k => M[k][1]));
      if (v > bestR.v) bestR = { v, f };
    }
    return bestR.f;
  }

  function chowFans(ch) {
    const idx = ch.map((_, i) => i), big = [], N = i => num(ch[i].i), S = i => suit(ch[i].i);
    const step = (a, d) => a.every((i, k) => !k || N(i) - N(a[k - 1]) === d);
    const same = a => new Set(a.map(S)).size === 1;
    for (const k of [3, 4]) for (const c of combos(idx, k)) {
      const a = c.slice().sort((x, y) => N(x) - N(y)), mix = new Set(a.map(S)).size === 3 && k === 3;
      if (same(a)) {
        if (step(a, 0)) big.push({ f: k === 4 ? 'quadChow' : 'tripleChow', s: a });
        if (step(a, 1) || step(a, 2)) big.push({ f: k === 4 ? 'shiftChow4' : 'shiftChow3', s: a });
        if (k === 3 && step(a, 3)) big.push({ f: 'pureStraight', s: a });
      }
      if (mix) {
        if (step(a, 0)) big.push({ f: 'mixTriple', s: a });
        if (step(a, 1)) big.push({ f: 'mixShiftChow', s: a });
        if (step(a, 3)) big.push({ f: 'mixStraight', s: a });
      }
    }
    return linkFans(ch, big, (a, b) => {
      const d = Math.abs(num(a.i) - num(b.i)), s = suit(a.i) === suit(b.i);
      return d === 0 ? (s ? 'pureDouble' : 'mixDouble') : s && d === 3 ? 'shortStraight' : s && d === 6 ? 'twoTerm' : null;
    });
  }
  function pungFans(all) {
    const pk = all.filter(s => !honor(s.i)), big = [];
    for (const k of [3, 4]) for (const c of combos(pk.map((_, i) => i), k)) {
      const a = c.slice().sort((x, y) => num(pk[x].i) - num(pk[y].i)), n = a.map(i => num(pk[i].i)), ss = new Set(a.map(i => suit(pk[i].i))).size;
      const step = d => n.every((x, j) => !j || x - n[j - 1] === d);
      if (ss === 1 && step(1)) big.push({ f: k === 4 ? 'shiftPung4' : 'shiftPung3', s: a });
      if (ss === 3 && k === 3 && step(0)) big.push({ f: 'triplePung', s: a });
      if (ss === 3 && k === 3 && step(1)) big.push({ f: 'mixShiftPung', s: a });
    }
    return linkFans(pk, big, (a, b) => num(a.i) === num(b.i) ? 'doublePung' : null);
  }

  function scoreMcr(hand, ctx) {
    const sp = split(hand), win = hand.win, self = ctx.self, all = sp.all, res = [];
    const present = all.map((x, i) => x ? i : -1).filter(i => i >= 0);
    const concealed = sp.fixed.every(s => !s.o);
    const only = waits('mcr', sp, win).length === 1;
    const nums = present.filter(i => !honor(i)).map(num), hasHonor = present.some(honor);
    const suits = new Set(present.filter(i => !honor(i)).map(suit));
    const between = (a, b) => !hasHonor && nums.every(n => n >= a && n <= b);
    const kongs = sp.fixed.filter(s => s.t === 'k');

    const whole = () => {
      const f = [];
      if (present.every(i => GREEN.has(i))) f.push('green');
      if (present.every(terminal)) f.push('allTerm');
      else if (present.every(honor)) f.push('allHonors');
      else if (present.every(th)) f.push('allTH');
      if (suits.size === 1) f.push(hasHonor ? 'halfFlush' : 'fullFlush');
      if (suits.size === 2) f.push('voided');
      if (between(7, 9)) f.push('upper3'); else if (between(6, 9)) f.push('upper4');
      if (between(4, 6)) f.push('middle3');
      if (between(1, 3)) f.push('lower3'); else if (between(1, 4)) f.push('lower4');
      if (present.every(i => REVERSIBLE.has(i))) f.push('reversible');
      if (present.every(i => !th(i))) f.push('simples');
      if (!hasHonor) f.push('noHonors');
      if (suits.size === 3 && present.some(wind) && present.some(dragon)) f.push('allTypes');
      for (const i of present) if (all[i] === 4 && !kongs.some(k => k.i === i)) f.push('hog');
      if (concealed) f.push(self ? 'fullyConc' : 'concHand');
      if (self) f.push('self');
      if (ctx.last) f.push(self ? 'lastDraw' : 'lastClaim');
      if (self && (ctx.kong || ctx.kong2)) f.push('replacement');
      if (!self && ctx.rob) f.push('rob');
      if (ctx.lastOfKind) f.push('lastOfKind');
      return f;
    };
    const done = f => {
      const ex = new Set(f.flatMap(k => (EXCL[k] || '').split(' ')));
      let keep = f.filter(k => !ex.has(k));
      if (!keep.length) keep = ['chicken'];
      keep.sort((a, b) => M[b][1] - M[a][1]);
      const L = [];
      for (const k of keep) {
        const e = L.find(l => l.k === k);
        if (e) { e.c++; e.f += M[k][1]; } else L.push({ k, n: M[k][0], f: M[k][1], c: 1 });
      }
      L.forEach(l => { if (l.c > 1) l.n += ` (${l.c}×)`; });
      const base = sum(L.map(l => l.f)), fl = ctx.useFlowers ? (ctx.flowers || []).length : 0;
      if (fl) L.push({ k: 'flower', n: `Geluksstenen (${fl}×)`, f: fl });
      return { lines: L, base, value: base + fl, minOk: base >= (ctx.min ?? 8) };
    };

    if (!sp.fixed.length) {
      const c = sp.conc;
      if (isOrphans(c)) res.push(done(['orphans13', ...whole()]));
      if (isKnitHonors(c)) {
        const h = present.filter(honor).length;
        const f = whole().filter(k => k !== 'voided' && k !== 'halfFlush');
        if (h === 7) f.push('greaterKnit');
        else { f.push('lesserKnit'); if (h === 5) f.push('knitStraight'); }
        res.push(done(f));
      }
      if (isSevenPairs(c)) {
        const f = whole(), lo = present[0];
        f.push('pairs7');
        if (present.length === 7 && suits.size === 1 && !hasHonor && present.every((x, k) => x === lo + k)) f.push('shiftPairs');
        res.push(done(f));
      }
      if (suits.size === 1 && !hasHonor) {
        const p = c.slice(); p[win]--;
        const n = p.slice(suit(win) * 9, suit(win) * 9 + 9).join('');
        if (n === '311111113') res.push(done(['gates', ...whole()]));
      }
    }
    for (const r of readings('mcr', sp, win, self)) {
      const { sets, pair } = r, f = whole();
      const ch = sets.filter(s => s.t === 'c'), pk = sets.filter(s => s.t !== 'c');
      const W = pk.filter(s => wind(s.i)), D = pk.filter(s => dragon(s.i));
      if (r.knit) f.push('knitStraight');
      if (W.length === 4) f.push('bigWinds');
      if (W.length === 3) f.push(wind(pair) ? 'litWinds' : 'bigWinds3');
      if (D.length === 3) f.push('bigDragons');
      if (D.length === 2) f.push(dragon(pair) ? 'litDragons' : 'dragons2');
      D.forEach(() => f.push('dragonPung'));
      for (const s of pk) {
        const seat = s.i === 27 + ctx.seat, prev = s.i === 27 + ctx.round;
        if (seat) f.push('seatWind');
        if (prev) f.push('prevalent');
        if (terminal(s.i) || (wind(s.i) && !seat && !prev && W.length < 3)) f.push('pungTH');
      }
      if (pk.length === 4) {
        f.push('allPungs');
        if ([...pk.map(s => s.i), pair].every(i => !honor(i) && num(i) % 2 === 0)) f.push('allEven');
      }
      const cp = pk.filter(s => !s.open).length, ck = pk.filter(s => s.t === 'k' && !s.open).length, ok = pk.filter(s => s.t === 'k' && s.open).length;
      if (cp === 4) f.push('conc4');
      if (cp === 3) f.push('conc3');
      if (cp === 2 && ck < 2) f.push('conc2');
      if (ck + ok === 4) f.push('kong4');
      else if (ck + ok === 3) f.push('kong3');
      else if (ck === 2) f.push('concKong2');
      else if (ck && ok) f.push('kongMix');
      else if (ok === 2) f.push('openKong2');
      else if (ck) f.push('concKong');
      else if (ok) f.push('openKong');
      if (ch.length + (r.knit ? 3 : 0) === 4 && !honor(pair)) f.push('allChows');
      const lowTerm = s => num(s.i) === 1 || num(s.i) === 7;
      const term = ch.length === 4 && ch.every(lowTerm) && num(pair) === 5;
      const keys = new Set(ch.map(s => s.i));
      const cs = new Set(ch.map(s => suit(s.i)));
      if (term && cs.size === 1 && suit(pair) === suit(ch[0].i) && keys.size === 2
        && ch.filter(s => s.i === ch[0].i).length === 2) f.push('pureTermChows');
      else if (term && cs.size === 2 && !cs.has(suit(pair)) && keys.size === 4) f.push('termChows3');
      else f.push(...chowFans(ch));
      f.push(...pungFans(pk));
      if (!r.knit) {
        const sets5 = sets.every(s => setTiles(s).some(i => num(i) === 5));
        if (sets5 && num(pair) === 5) f.push('allFives');
        if (th(pair) && sets.every(s => setTiles(s).some(th))) f.push('outside');
      }
      if (sets.length === 4 && sp.fixed.length === 4 && sp.fixed.every(s => s.o) && !self) f.push('melded');
      if (only) {
        if (r.wait === 'pair') f.push('single');
        if (r.wait === 'edge') f.push('edge');
        if (r.wait === 'closed') f.push('closed');
      }
      res.push(done(f));
    }
    return best(res);
  }

  /* ---------- gemeenschappelijk ---------- */

  const best = res => res.reduce((a, b) => !a || (b.minOk && !a.minOk) || (b.minOk === a.minOk && b.value > a.value) ? b : a, null);

  function handTarget(hand) { // aantal stenen dat er zou moeten zijn
    return 14 + hand.sets.filter(s => s.t === 'k').length;
  }

  function score(sys, hand, ctx) {
    if (sys === 'hk' && ctx.useFlowers && (ctx.flowers || []).length >= 7 && !hand.sets.length) return { ok: true, ...scoreHk(hand, ctx) };
    const all = countTiles(hand.sets), n = sum(all), t = handTarget(hand);
    if (all.some(x => x > 4)) return { ok: false, err: 'Van elke steen zijn er maar vier.' };
    if (n < t) return { ok: false, err: `Nog ${t - n} ${t - n === 1 ? 'steen' : 'stenen'} nodig`, missing: t - n };
    if (n > t) return { ok: false, err: `${n - t} ${n - t === 1 ? 'steen' : 'stenen'} te veel` };
    const sp = split(hand);
    const bird = sys === 'nts' && sp.conc[P1] === 1 && sp.conc[S1] === 1;
    if (!complete(sys, sp.conc, sp.fixed.length) && !bird) return { ok: false, err: 'Dit is geen geldige mahjong.', invalid: true };
    if (hand.win == null) return { ok: false, err: 'Tik de winnende steen aan', needWin: true };
    if (!sp.conc[hand.win]) return { ok: false, err: 'Tik de winnende steen aan', needWin: true };
    const r = { nts: scoreNts, hk: scoreHk, mcr: scoreMcr }[sys](hand, ctx);
    return r ? { ok: true, ...r } : { ok: false, err: 'Dit is geen geldige mahjong.', invalid: true };
  }

  const HK_TABLE = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128];

  // r: { winner, from (index of null = zelf gepakt), value, losers: [punten per speler], east }
  function settle(sys, r, opts) {
    const d = [0, 0, 0, 0], w = r.winner, self = r.from == null;
    const pay = (a, b, x) => { d[a] -= x; d[b] += x; };
    if (sys === 'nts') {
      const pts = [0, 1, 2, 3].map(i => i === w ? r.value : (r.losers && r.losers[i]) || 0);
      for (let to = 0; to < 4; to++) for (let by = 0; by < 4; by++) {
        if (to === by || by === w) continue;
        pay(by, to, pts[to] * (to === r.east || by === r.east ? 2 : 1));
      }
    } else if (sys === 'mcr') {
      for (let p = 0; p < 4; p++) if (p !== w) pay(p, w, 8 + (self || p === r.from ? r.value : 0));
    } else if (opts.pay === 'all') {
      const f = Math.min(r.value, 7); // limiet (20) = één trede boven 6 fan
      for (let p = 0; p < 4; p++) if (p !== w) pay(p, w, f === 0 ? 1 : self || p === r.from ? 2 ** f : 2 ** (f - 1));
    } else {
      const x = r.value >= 20 ? 256 : HK_TABLE[Math.min(r.value, 10)];
      if (self) { for (let p = 0; p < 4; p++) if (p !== w) pay(p, w, Math.max(1, x / 2)); } else pay(r.from, w, x);
    }
    return d;
  }

  root.MJ = {
    suit, num, honor, wind, dragon, tileName, setTiles, countTiles, handTarget, score, scoreNtsLoser, settle, split, waits,
    NTS_IRREGULAR, HAND_TYPES, WINDS, SUITS, ORPHANS
  };
  if (typeof module !== 'undefined') module.exports = root.MJ;
})(typeof self !== 'undefined' ? self : globalThis);
