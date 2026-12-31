'use strict';
/* 自動対局：人間側もランダムに操作し（ポン・チー・スキップ・ロン見送り・リーチなど）、
 * 局ごとに不変条件（牌の保存・持ち点合計）を検査する。使い方: node tests/autoplay.js [最低局数=40] */
const { load } = require('./helper');

const T0 = Date.now();
const MIN_ROUNDS = Number(process.argv[2] || 40);
let seed = Number(process.env.SEED || 12345);
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

(async () => {
  const g = await load();
  g.win.Math.random = rnd;                                  // 再現できるよう乱数を固定
  const problems = [];
  const stats = { rounds: 0, games: 0, tsumo: 0, ron: 0, ryukyoku: 0, myPon: 0, myChi: 0,
    cpuCall: 0, myKan: 0, kans: 0, aborts: 0, skip: 0, passRon: 0, potLeft: 0, kuikaeBlocked: 0, totalChecks: 0 };
  const check = (cond, msg) => { if (!cond) problems.push(`round ${stats.rounds}: ${msg}`); };

  /** 牌の保存則：136枚が山・王牌・手牌・ツモ牌・副露・河（鳴かれた牌を除く）のどこかに1回ずつある */
  const conservation = () => {
    const cnt = new Array(34).fill(0);
    g.ev(`(function () {
      const c = window.__cnt = new Array(34).fill(0);
      R.wall.concat(R.dead).forEach(t => c[t]++);
      R.players.forEach(p => {
        p.hand.forEach(t => c[t]++);
        if (p.drawn !== null) c[p.drawn]++;
        p.melds.forEach(m => m.tiles.forEach(t => c[t]++));
        p.river.forEach(r => { if (!r.called) c[r.t]++; });
      });
    })()`);
    const c = g.q('window.__cnt');
    check(g.q('R.dead.length') === 14 && g.q('R.dora.length === R.kans + 1 && R.ura.length === R.kans + 1'), 'dead wall / dora count');
    c.forEach((n, t) => check(n === 4, `tile ${t} appears ${n} times`));
    for (let i = 0; i < 4; i++) {
      const n = g.q(`R.players[${i}].hand.length + 3 * R.players[${i}].melds.length`);
      const d = g.q(`R.players[${i}].drawn !== null`);
      check(n === 13 || n === 14, `player ${i} has ${n} tiles (+3*melds) drawn=${d}`);
    }
  };

  /** 持ち点の合計＋供託（リーチ棒）は常に100000点 */
  const checkTotal = () => {
    const total = g.q('G.scores.reduce((a, b) => a + b, 0) + G.pot');
    check(total === 100000, `scores + pot = ${total}`);
    stats.totalChecks++;
  };

  const humanAct = () => {
    const phase = g.ev('R.phase');
    if (phase === 'myRon') {
      if (rnd() < 0.8) g.click('ロン'); else { g.click('見送る'); stats.passRon++; }
    } else if (phase === 'myCall') {
      const texts = g.buttonTexts();
      const r = rnd();
      if (texts.includes('カン') && r < 0.5) { g.click('カン'); stats.myKan++; return; }
      if (texts.includes('ポン') && r < 0.4) { g.click('ポン'); stats.myPon++; }
      else if (texts.includes('チー') && r < 0.8) {
        g.click('チー');
        if (g.ev('R.phase') === 'myChi') g.clickIndex(Math.floor(rnd() * g.q('R.callCtx.chi.length')));
        stats.myChi++;
      } else { g.click('スキップ'); stats.skip++; }
    } else if (phase === 'myDiscard') {
      if (g.q('R.canTsumo') && rnd() < 0.9) { g.click('ツモ'); return; }
      const kan = g.buttonTexts().find(x => x.startsWith('カン'));
      if (kan && rnd() < 0.8) { g.click(kan); stats.myKan++; return; }
      if (g.buttonTexts().includes('九種九牌') && rnd() < 0.5) { g.click('九種九牌'); return; }
      if (g.buttonTexts().includes('リーチ') && rnd() < 0.5) g.click('リーチ');
      const tiles = g.handTiles();
      const ok = tiles.map((el, k) => k).filter(k => g.handTiles()[k].classList.contains('tappable'));
      check(ok.length > 0, 'no tappable tile for human');
      const before = g.q('R.players[0].river.length');
      // 禁止牌・無効牌を押しても何も起きないことも確認しつつ、切れる牌を切る
      tiles.forEach((el, k) => {
        if (el.classList.contains('disabled')) {
          g.tapHand(k);
          check(g.q('R.players[0].river.length') === before, 'disabled tile was discarded');
          stats.kuikaeBlocked++;
        }
      });
      g.tapHand(ok[Math.floor(rnd() * ok.length)]);
      check(g.q('R.players[0].river.length') === before + 1, 'human discard failed');
    }
  };

  const nextRound = () => {
    const pot = g.q('G.pot');
    checkTotal();
    if (pot > 0) stats.potLeft++;
    const last = g.q('G.log[G.log.length - 1].type');
    if (last === 'ツモ') stats.tsumo++; else if (last === 'ロン') stats.ron++; else stats.ryukyoku++;
    stats.kans += g.q('R.kans');
    if (g.q('!!G.log[G.log.length - 1].reason')) stats.aborts++;
    stats.rounds++; if (process.env.VERBOSE) console.error('round', stats.rounds, last, Date.now() - T0);
    g.ev("document.getElementById('btnNext').click()");
    if (g.win.document.querySelector('#modalCard #btnEast')) {      // ゲーム終了
      stats.games++;
      g.win.document.getElementById(stats.games % 2 ? 'btnSouth' : 'btnEast').click();   // 東風戦と東南戦を交互に
    }
  };

  let guard = 0;
  while (stats.rounds < MIN_ROUNDS && guard++ < 200000) {
    if (g.ev('R.over')) { nextRound(); continue; }
    if (g.waiting()) { humanAct(); checkTotal(); continue; }
    const before = g.q('R.players.map(p => p.melds.length).reduce((a, b) => a + b, 0)');
    if (!g.step()) { problems.push('stalled: no timers. phase=' + g.ev('R.phase')); break; }
    const after = g.q('R.players.map(p => p.melds.length).reduce((a, b) => a + b, 0)');
    if (after > before) stats.cpuCall += after - before;
    checkTotal();
    if (g.ev('!R.over')) conservation();
  }
  const errors = g.errors.slice();
  console.log(JSON.stringify(stats));
  console.log('JS errors:', errors.length, ' invariant problems:', problems.length);
  errors.slice(0, 5).forEach(e => console.log(e));
  problems.slice(0, 10).forEach(p => console.log(p));
  process.exit(errors.length === 0 && problems.length === 0 && stats.rounds >= MIN_ROUNDS ? 0 : 1);
})();
