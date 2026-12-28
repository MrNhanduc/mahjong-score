// Draaien met: node --test
const test = require('node:test'), A = require('node:assert');
const MJ = require('./engine.js');
// notatie: "c1b" chow vanaf bamboe 1, "p5t" pung tekens 5, "kE" kong oost, "2R" paar rood; hoofdletter O achteraan = open
const H = { E: 27, S: 28, W: 29, N: 30, R: 31, G: 32, P: 33 }, S = { t: 0, k: 9, b: 18 };
const T = x => H[x] ?? S[x[1]] + +x[0] - 1;
const hand = (str, win) => ({ sets: str.split(' ').map(x => { const o = x.endsWith('*'); if (o) x = x.slice(0, -1); return { t: x[0], i: T(x.slice(1)), o }; }), win: T(win) });
const ctx = o => ({ self: false, seat: 1, round: 0, flowers: [], ...o });
const nts = (s, w, o) => MJ.score('nts', hand(s, w), ctx(o));
const hk = (s, w, o) => MJ.score('hk', hand(s, w), ctx(o));
const mcr = (s, w, o) => MJ.score('mcr', hand(s, w), ctx(o));
const names = r => r.lines.map(l => l.n);

test('NTS: gewone hand met drakenpung', () => {
  // 20 + open pung draak 4 + dichte pung 3t (2x2=4) + paar voltooid 2 + enig mogelijke 2 = 32; draak x1
  const r = nts('pR* p3t c2k* c5b* 29k', '9k');
  A.equal(r.points, 32); A.equal(r.doubles, 1); A.equal(r.value, 64); A.equal(r.minOk, false);
});
test('NTS: pung voltooid van tafel is open, zelf gepakt is dicht', () => {
  A.equal(nts('p3t c2k* c5b* c1t* 29k', '3t').points, 20 + 2);
  A.equal(nts('p3t c2k* c5b* c1t* 29k', '3t', { self: true }).points, 20 + 2 + 4);
});
test('NTS: dubbele wind (eigen + ronde)', () => {
  const r = nts('pE* c2k* c5b* c1t* 2E', '7b'); A.equal(r.ok, false); // vijf oostenwinden
  const q = nts('pE* c2k* c5b* c1t* 29k', '9k', { seat: 0, round: 0 }); A.equal(q.doubles, 2);
  const p = nts('p2t* c2k* c5b* c1t* 2E', 'E', { seat: 0, round: 0 }); A.equal(p.points, 20 + 2 + 2 + 2 + 4);
});
test('NTS: verborgen schat, zuiver en limiet', () => {
  const r = nts('p2b p4b p6b c7b 29b', '9b', { self: true });
  A.ok(names(r).includes('Verborgen schat')); A.ok(names(r).includes('Zuiver spel')); A.equal(r.value, 2000);
});
test('NTS: limietspelen', () => {
  A.equal(nts('pE* pS* pW* pN* 23t', '3t').value, 2000);
  A.equal(nts('pR* pG* pP* c1t* 23t', '3t').value, 2000);
  A.equal(nts('c2b* p6b* p8b* pG* 24b', '4b').lines[0].n, 'Jade spel');
  A.equal(nts('p1b* p9b* p1k* p9t* 21t', '1t').lines[0].n, 'Kop en staart');
  A.equal(nts('kR k2t k5b kE 23k', '3k').lines[0].n, 'Vier dichte kongs');
  A.equal(nts('c2b* p6b* p8b* p1t* 24b', '4b', { seat: 2, earth: true }).value, 1000);
});
test('NTS: onregelmatige limietspelen', () => {
  const one = '11t 19t 11k 19k 11b 19b 1E 1S 1W 1N 1R 1G 1P 1P';
  A.equal(nts(one, 'P').value, 2000);
  A.equal(nts('11t 12t 13t 14t 15t 16t 17t 1E 1S 1W 1N 1R 1G 1P', 'E').value, 1000);
  A.equal(nts('11t 12t 13t 14t 15t 16t 17t 18t 19t 1E 1S 1W 1N 1N', 'N').value, 1000);
  A.equal(nts('11t 12t 13t 14t 15t 16t 17t 18t 19t 1R 1G 1P 2N', 'N').value, 1000);
  A.equal(nts('21t 23t 25k 27k 22b 2E 2R', 'E').value, 250);
  A.equal(nts('21t 23t 25t 27t 28t 2E 2R', 'E').value, 500);
  A.equal(nts('2E 2S 2W 2N 2R 2G 2P', 'E').value, 2000);
  A.equal(nts('p1b c2b c5b 28b p9b', '8b').lines[0].n, 'Negen poorten');
  A.equal(nts('p1b* c2b* c5b* 28b p9b*', '8b').lines[0].n, 'Kronkelende slang');
});
test('NTS: vogel eet cake', () => {
  const r = nts('p3t* p4k* pR* c5b* 11b 11k', '1k');
  A.ok(r.ok); A.ok(names(r).includes('De vogel eet cake')); A.equal(r.points, 20 + 2 + 10 + 2 + 2 + 4);
});
test('NTS: verliezer', () => {
  const r = MJ.scoreNtsLoser({ sets: hand('kR* p1t p5k* 2E', 'R').sets, type: 'none' }, ctx({ seat: 0 }));
  A.equal(r.points, 16 + 8 + 2 + 4); A.equal(r.doubles, 1); A.equal(r.value, 60);
  A.equal(MJ.scoreNtsLoser({ sets: [], waiting: 'Dertien wezen' }, ctx()).value, 1000);
});
test('NTS: verrekening, oost dubbel, som nul', () => {
  A.deepEqual(MJ.settle('nts', { winner: 0, from: null, value: 2000, losers: [0, 0, 0, 0], east: 0 }, {}), [12000, -4000, -4000, -4000]);
  const d = MJ.settle('nts', { winner: 1, from: 2, value: 100, losers: [10, 0, 20, 4], east: 0 }, {});
  // oost: -200 aan winnaar; oost-west 2*(10-20), oost-noord 2*(10-4)
  A.deepEqual(d, [-200 - 20 + 12, 400, -100 + 20 + 16, -100 - 12 - 16]);
  A.equal(d.reduce((a, b) => a + b), 0);
});

test('HK: fan en uitbetaling', () => {
  const r = hk('c1t c4t c2b c5k 29k', '1t', { self: true, useFlowers: true });
  A.equal(r.value, 1 + 1 + 1 + 1); // chows, verborgen, zelf, geen geluksstenen
  A.equal(hk('p1t* p4t* p6t* p8t* 29t', '9t').value, 10); // 8 + 5, max 10
  A.equal(hk('pR* pG* c1t* c4k* 2P', 'P').value, 8);
  A.equal(hk('p1t p4k p6b p8t 29t', '9t').value, 20);
  A.equal(hk('p1t p4k p6b p8t 29t', '1t').value, 5 + 1);
  A.equal(hk('c1t* c4t* c2b* c5k* 2E', 'E').value, 0);
  A.deepEqual(MJ.settle('hk', { winner: 0, from: 2, value: 3 }, {}), [8, 0, -8, 0]);
  A.deepEqual(MJ.settle('hk', { winner: 0, from: null, value: 20 }, {}), [384, -128, -128, -128]);
  A.deepEqual(MJ.settle('hk', { winner: 0, from: 1, value: 3 }, { pay: 'all' }), [16, -8, -4, -4]);
  A.deepEqual(MJ.settle('hk', { winner: 0, from: 1, value: 20 }, { pay: 'all' }), [256, -128, -64, -64]);
  A.deepEqual(MJ.settle('hk', { winner: 0, from: 1, value: 0 }, { pay: 'all' }), [3, -1, -1, -1]);
});
test('HK: laatste steen, kong op kong, maan', () => {
  A.equal(hk('c1k* p4t* c2b* c5k* 2E', '1k', { self: true, last: true }).ok, false);
  A.equal(hk('c1k p4t* c2b* c5k* 2E', '1k', { self: true, last: true }).value, 6);
  A.equal(hk('c1k kN* c2b* c5k* 2W', '1k', { self: true, kong2: true }).value, 6);
});

const M = (s, w, v, o) => { const r = mcr(s, w, o); A.equal(r.base, v, JSON.stringify(r.lines)); return r; };
test('MCR: chow-combinaties en eenmaal-tellen', () => {
  // 123t 123k 456t 456k: 2x gemengd + 1x kleine straat (geen vierde)
  M('c1t* c1k* c4t* c4k 29k', '4k', 2 + 3 + 1); // alleen chows, + ontbrekende soort
  // zuivere straat 16 + 123k gemengd 1 + alleen chows 2 + ontbrekend 1
  M('c1t* c4t* c7t* c1k 22k', '1k', 16 + 1 + 2 + 1);
  // gemengde drievoudige chow 8 + kleine straat 1 + alleen chows 2
  M('c2t* c2k* c2b* c5b 29k', '5b', 8 + 1 + 2);
});
test('MCR: pung-combinaties', () => {
  M('p2t* p2k* p2b* p4k* 26k', '6k', 24 + 16 + 6); // alleen even + drievoudig + open spel
  M('p2t* p2k* p3t* p3k 29b', '3k', 6 + 2 + 2 + 1); // alleen pungs + 2x dubbele pung + geen troef
}, );
test('MCR: speciale handen', () => {
  M('11t 19t 11k 19k 11b 19b 1E 1S 1W 1N 1R 1G 1P 1P', 'P', 88);
  M('11t 19t 11k 19k 11b 19b 1E 1S 1W 1N 1R 1G 1P 1P', 'P', 92, { self: true });
  M('21t 22t 23t 24t 25t 26t 27t', '4t', 88);
  M('21t 23t 25k 27k 22b 2E 2R', 'E', 24 + 6); // zeven tweelingen + alle soorten
  M('p1b c2b c5b 28b p9b', '8b', 88);
  M('11t 14t 17t 12k 15k 18k 13b 1E 1S 1W 1N 1R 1G 1P', 'E', 24);
  M('11t 14t 17t 12k 15k 18k 13b 16b 19b 1E 1S 1W 1N 1R', 'E', 24);
  M('11t 14t 17t 12k 15k 18k 13b 16b 19b c1t 25k', '1t', 12 + 2 + 2); // verweven straat, alleen chows, gesloten
});
test('MCR: uitsluitingen', () => {
  M('pE* pS* pW* pN* 2R', 'R', 88 + 64 + 6); // grote winden + alleen troefstenen + open spel
  M('pR* pG* pP* c1t* 25t', '5t', 88 + 6 + 6); // + schoon spel, open spel
  const r = mcr('p2t p5k p7b p3b 2E', 'E', { self: true });
  A.deepEqual(names(r), ['Vier gesloten pungs', 'Geheel verborgen spel', 'Wachtend op sluitpaar']);
  A.ok(names(mcr('p2t p5k p7b p3b 2E', '2t')).includes('Drie gesloten pungs'));
  A.deepEqual(names(mcr('c1k* c4t* c6b* p8t 2E', '8t')), ['Kippenspel']);
  M('c1t c1t c7t c7t 25t', '5t', 64 + 2 + 1); // + gesloten + sluitpaar
  M('c1t* c7t* c1k* c7k 25b', '7k', 16 + 1); // + randsteen
});
test('MCR: kongs', () => {
  M('kR* k2t c4k* c4b 29b', '4b', 6 + 2 + 1);
  M('k3k k2t c4k* c4b 29b', '4b', 8 + 1 + 1);
});
test('MCR: uitbetaling', () => {
  A.deepEqual(MJ.settle('mcr', { winner: 0, from: 1, value: 10 }, {}), [34, -18, -8, -8]);
  A.deepEqual(MJ.settle('mcr', { winner: 0, from: null, value: 10 }, {}), [54, -18, -18, -18]);
});

test('Steekproef: 6000 willekeurige geldige handen', () => {
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  let n = 0;
  while (n < 6000) {
    const sets = [], c = Array(34).fill(0);
    while (sets.length < 5) {
      const t = sets.length === 4 ? '2' : 'ccppk'[rnd(5)], i = rnd(34);
      if (t === 'c' && (i > 26 || i % 9 > 6)) continue;
      const s = { t, i, o: t !== '2' && rnd(2) === 1 };
      if (MJ.setTiles(s).some(x => c[x] + (t === 'c' ? 1 : MJ.setTiles(s).length) > 4)) continue;
      MJ.setTiles(s).forEach(x => c[x]++); sets.push(s);
    }
    const free = sets.filter(s => s.t !== 'k' && !s.o), f = free[rnd(free.length)];
    const win = MJ.setTiles(f)[rnd(MJ.setTiles(f).length)], self = rnd(2) === 1, seat = rnd(4);
    for (const sys of ['nts', 'hk', 'mcr']) {
      const r = MJ.score(sys, { sets, win }, ctx({ self, seat, round: rnd(4), useFlowers: false }));
      A.ok(r.ok, JSON.stringify({ sys, sets, win, r }));
      A.ok(Number.isInteger(r.value) && r.value >= 0 && r.lines.every(l => l.n && !/undefined/.test(l.n)));
      if (sys === 'nts') A.ok(r.value >= 20 && r.value <= 2000);
      const w = rnd(4), d = MJ.settle(sys, { winner: w, from: self ? null : (w + 1) % 4, value: r.value, losers: [4, 8, 60, 2], east: rnd(4) }, { pay: ['one', 'all'][rnd(2)] });
      A.equal(d.reduce((a, b) => a + b), 0);
      A.ok(d.every(Number.isInteger));
    }
    n++;
  }
});
