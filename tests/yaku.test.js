'use strict';
/* 追加した通常の役・食い下がりのテスト（役満・状況役は yaku-special.test.js） */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');

const P = s => T(s)[0];
const chi = s => ({ type: 'chi', tiles: T(s), calledIdx: 0, from: 3, called: P(s) });
const ev = (g, tile, tsumo) => g.q(`evaluate(0, ${P(tile)}, ${!!tsumo})`);
/** ドラを除いた役名（順不同で比べるためソートする） */
const names = r => r.yaku.map(y => y.name).filter(n => !/ドラ$/.test(n)).sort();
const hanOf = (r, name) => (r.yaku.find(y => y.name === name) || {}).han;

test('通常の役（門前）', async (t) => {
  const g = await load();
  const cases = [
    // [手牌, 和了牌, ツモか, 役]
    ['123m 456p 789s 13p 99m', '2p', true, ['門前清自摸和']],
    ['223344m 678p 55s 78s', '9s', false, ['ピンフ', '一盃口']],
    ['223344m 667788p 5s', '5s', false, ['タンヤオ', '二盃口']],
    ['234m 234p 24s 999m 11s', '3s', false, ['三色同順']],
    ['222m 222p 22s 456m 99s', '2s', false, ['三色同刻']],
    ['123456789m 23p 99s', '4p', false, ['ピンフ', '一気通貫']],
    ['222m 555p 888s 33p 77s', '3p', false, ['タンヤオ', '対々和', '三暗刻']],
    ['123m 789p 23s 333z 99m', '1s', false, ['チャンタ']],
    ['123m 789p 23s 999s 11p', '1s', false, ['純チャン']],
    ['111m 999p 11s 99s 333z', '1s', false, ['対々和', '三暗刻', '混老頭']],
    ['555z 666z 77z 234m 56p', '7p', false, ['白', '發', '小三元']],
    ['123m 345m 99m 67m 333z', '8m', false, ['混一色']],
  ];
  for (const [hand, win, tsumo, expected] of cases) {
    await t.test(expected.join('・'), () => {
      g.setup({ dealer: 1, hands: { 0: T(hand) } });
      assert.deepStrictEqual(names(ev(g, win, tsumo)), expected.slice().sort());
    });
  }

  await t.test('清一色は6翻', () => {
    g.setup({ dealer: 1, hands: { 0: T('222m 345m 456m 99m 67m') } });
    assert.strictEqual(hanOf(ev(g, '8m'), '清一色'), 6);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('食い下がり', async (t) => {
  const g = await load();
  const cases = [
    ['三色同順', '234m 24s 999m 11s', '234p', '3s', 1],
    ['一気通貫', '456789m 23p 99s', '123m', '4p', 1],
    ['チャンタ', '789p 23s 333z 99m', '123m', '1s', 1],
    ['純チャン', '789p 23s 999s 11p', '123m', '1s', 2],
    ['混一色', '345m 99m 67m 333z', '123m', '8m', 2],
    ['清一色', '345m 456m 99m 67m', '123m', '8m', 5],
  ];
  for (const [name, hand, meld, win, han] of cases) {
    await t.test(`${name}は鳴くと${han}翻`, () => {
      g.setup({ dealer: 1, hands: { 0: T(hand) }, melds: { 0: [chi(meld)] } });
      assert.strictEqual(hanOf(ev(g, win), name), han);
    });
  }
  await t.test('鳴いた手に一盃口・門前清自摸和は付かない', () => {
    g.setup({ dealer: 1, hands: { 0: T('223344m 55s 78s') }, melds: { 0: [chi('678p')] } });
    assert.strictEqual(ev(g, '9s', true), null);
  });
  assert.deepStrictEqual(g.errors, []);
});
