'use strict';
/* 1280×800 で副露・鳴きボタンを表示した状態を撮影する（出力先：tests/out/）。
 * ブラウザは CHROMIUM_PATH、未指定なら playwright-core の既定の Chromium を使う */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');
const { T, ROOT } = require('./helper');

const OUT = path.join(__dirname, 'out');
const pon = (s, calledIdx) => ({ type: 'pon', tiles: T(s), calledIdx });
const chi = s => ({ type: 'chi', tiles: T(s), calledIdx: 0 });

/** 各席の副露。n 組ずつ使う */
const MELDS = [
  [pon('555z', 0), chi('423p'), pon('999s', 2), chi('768m')],
  [pon('111m', 1), chi('312s'), pon('777z', 0), chi('645p')],
  [pon('888p', 2), chi('534m'), pon('222z', 1), chi('978s')],
  [pon('666z', 1), chi('756s'), pon('333p', 2), chi('123m')],
];

/** ページ内で局面を作る */
function setup({ melds, hands, phase, callCtx }) {
  startRound();
  R.players.forEach((p, i) => {
    p.melds = melds[i];
    p.hand = hands[i];
    p.drawn = null;
    p.river = hands[(i + 1) % 4].concat(hands[i]).slice(0, 14).map(t => ({ t, riichi: false }));
  });
  R.turn = 0;
  R.phase = phase;
  R.callCtx = callCtx;
  render();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { window.setTimeout = () => 0; });   // 対局が勝手に進まないようにする
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
  await page.evaluate(() => { closeMenu(); newGame(1); });

  const hand = T('234567m 234567p 2s');
  const shot = async (name, n, extra) => {
    const hands = [0, 1, 2, 3].map(() => hand.slice(0, 13 - 3 * n));
    const melds = MELDS.map(m => m.slice(0, n));
    await page.evaluate(setup, Object.assign({ melds, hands, phase: 'myDiscard', callCtx: null }, extra));
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    // 副露が画面内に収まっているか（はみ出した要素の数）
    const outside = await page.evaluate(() => Array.from(document.querySelectorAll('.melds .tile')).filter(el => {
      const r = el.getBoundingClientRect();
      return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
    }).length);
    console.log(name, 'tiles outside viewport:', outside);
    if (outside > 0) errors.push(name + ': meld tiles outside viewport');
  };

  await shot('melds2', 2);
  await shot('melds4', 4);
  const call = { from: 3, t: T('4p')[0], pon: true, chi: [T('23p'), T('35p'), T('56p')] };
  await shot('call', 1, { phase: 'myCall', callCtx: call });
  await shot('chi', 1, { phase: 'myChi', callCtx: call });

  await browser.close();
  errors.forEach(e => console.log(e));
  process.exit(errors.length ? 1 : 0);
})();
