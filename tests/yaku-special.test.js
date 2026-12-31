'use strict';
/* 役満・状況による役（一発・ダブルリーチ・海底・河底）・裏ドラのテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { PINFU } = require('./naki-common');

const P = s => T(s)[0];
const ev = (g, tile, tsumo) => g.q(`evaluate(0, ${P(tile)}, ${!!tsumo})`);
const names = r => r.yaku.map(y => y.name).filter(n => !/ドラ$/.test(n)).sort();
const hanOf = (r, name) => (r.yaku.find(y => y.name === name) || {}).han;

test('役満', async (t) => {
  const g = await load();
  const cases = [
    ['222m 555p 888s 33p 77s', '3p', true, '四暗刻'],
    ['555z 666z 777z 23m 99p', '4m', false, '大三元'],
    ['111z 222z 555z 66z 77z', '6z', false, '字一色'],
    ['234s 234s 666s 88s 66z', '6z', false, '緑一色'],
    ['111m 999m 111p 99p 11s', '9p', false, '清老頭'],
    ['111z 222z 333z 44z 23m', '4m', false, '小四喜'],
    ['111z 222z 333z 44z 55m', '4z', false, '大四喜'],
    ['1112345678999m', '5m', false, '九蓮宝燈'],
  ];
  for (const [hand, win, tsumo, expected] of cases) {
    await t.test(expected, () => {
      g.setup({ dealer: 1, hands: { 0: T(hand) } });
      const r = ev(g, win, tsumo);
      assert.deepStrictEqual(names(r), [expected]);
      assert.strictEqual(r.total, 32000);                // 子の役満はロン・ツモとも合計32000点
    });
  }
  await t.test('複合は加算（大三元＋字一色は子のロン64000点）', () => {
    g.setup({ dealer: 1, hands: { 0: T('555z 666z 777z 11z 22z') } });
    const r = ev(g, '1z');
    assert.deepStrictEqual(names(r), ['大三元', '字一色'].sort());
    assert.strictEqual(r.total, 64000);
  });
  await t.test('天和・地和は第一巡のツモだけ', () => {
    g.setup({ dealer: 0, hands: { 0: PINFU }, firstGo: true });
    assert.deepStrictEqual(names(ev(g, '5p', true)), ['天和']);
    g.setup({ dealer: 1, hands: { 0: PINFU }, firstGo: true });
    assert.deepStrictEqual(names(ev(g, '5p', true)), ['地和']);
    assert.strictEqual(ev(g, '5p', false).yakuman, false);
    g.setup({ dealer: 1, hands: { 0: PINFU }, firstGo: true, river: { 0: T('1z') } });
    assert.strictEqual(ev(g, '5p', true).yakuman, false);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('状況による役・裏ドラ', async (t) => {
  const g = await load();
  const riichi = extra => {
    g.setup(Object.assign({ dealer: 1, hands: { 0: PINFU, 2: T('44z 147m 258p 369s 12z') }, drawn: { 0: P('4z') }, turn: 0 }, extra));
    g.ev("discard(0, 'drawn', true)");
  };

  await t.test('一発は鳴きが入ると消える', () => {
    riichi();
    assert.ok(names(ev(g, '5p')).includes('一発'));
    g.ev(`doCall(2, 'pon', 0, ${P('4z')}, null)`);
    assert.ok(!names(ev(g, '5p')).includes('一発'));
    assert.ok(names(ev(g, '5p')).includes('リーチ'));
  });

  await t.test('一発は次の自分の打牌で消える', () => {
    riichi();
    g.ev(`R.players[0].drawn = ${P('7z')}; discard(0, 'drawn', false)`);
    assert.ok(!names(ev(g, '5p')).includes('一発'));
  });

  await t.test('第一巡のリーチはダブルリーチ', () => {
    riichi({ firstGo: true });
    assert.strictEqual(hanOf(ev(g, '5p'), 'ダブルリーチ'), 2);
    assert.ok(!names(ev(g, '5p')).includes('リーチ'));
  });

  await t.test('海底・河底', () => {
    g.setup({ dealer: 1, hands: { 0: T('123m 456p 789s 13p 99m') }, wall: [] });
    assert.deepStrictEqual(names(ev(g, '2p')), ['河底撈魚']);
    assert.deepStrictEqual(names(ev(g, '2p', true)), ['海底摸月', '門前清自摸和'].sort());
  });

  await t.test('裏ドラはリーチしたときだけ数え、結果画面に出る', () => {
    const cfg = { dealer: 1, hands: { 0: PINFU }, ura: P('4p'), drawn: { 3: P('5p') }, turn: 3 };
    g.setup(cfg);
    assert.strictEqual(hanOf(ev(g, '5p'), '裏ドラ'), undefined);
    g.setup(Object.assign({ riichi: [0] }, cfg));
    g.ev("discard(3, 'drawn', false)");
    g.click('ロン');
    assert.strictEqual(hanOf(g.q('G.log[0].res'), '裏ドラ'), 1);
    assert.strictEqual(g.q("document.querySelectorAll('#resUra .tile').length"), 1);
  });
  assert.deepStrictEqual(g.errors, []);
});
