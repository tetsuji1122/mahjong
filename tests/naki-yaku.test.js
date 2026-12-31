'use strict';
/* 鳴いた手の役・点数（食いタンヤオ・役牌・符・ドラ）。手牌（副露を除く）＋副露で構成する */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');

const P = s => T(s)[0];
const ev = (g, tile, tsumo) => g.q(`evaluate(0, ${tile}, ${tsumo})`);
const names = r => r.yaku.map(y => y.name);
const pon = (s, idx = 2) => ({ type: 'pon', tiles: T(s), calledIdx: idx, from: 1, called: T(s)[0] });
const chi = s => ({ type: 'chi', tiles: T(s), calledIdx: 0, from: 3, called: T(s)[0] });
const HAND = T('234m 678s 55p 34p');                // 10枚。2筒・5筒待ち

test('鳴いた手の役・点数', async (t) => {
  const g = await load();

  await t.test('食いタンヤオ（ポン）：鳴いても1翻、30符1000点', () => {
    g.setup({ dealer: 1, hands: { 0: HAND }, melds: { 0: [pon('555s')] } });
    const r = ev(g, P('2p'), false);
    assert.deepStrictEqual(names(r), ['タンヤオ']);
    assert.strictEqual(r.han, 1); assert.strictEqual(r.fu, 30); assert.strictEqual(r.total, 1000);
  });

  await t.test('食いタンヤオ（チー）', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 55p 66p') }, melds: { 0: [chi('456p')] } });
    assert.deepStrictEqual(names(ev(g, P('6p'), false)), ['タンヤオ']);
  });

  await t.test('副露にヤオチュウ牌があればタンヤオにならず、役なしでアガれない', () => {
    g.setup({ dealer: 1, hands: { 0: HAND }, melds: { 0: [pon('999s')] } });
    assert.strictEqual(ev(g, P('2p'), false), null);
  });

  await t.test('役牌（白ポン）は鳴いても1翻のまま', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 11p 99p') }, melds: { 0: [pon('555z')] } });
    const r = ev(g, P('1p'), false);
    assert.deepStrictEqual(names(r), ['白']);
    assert.strictEqual(r.han, 1);
  });

  await t.test('場風・自風のポン（東家・東場の東はダブ東、北家なら場風のみ）', () => {
    g.setup({ dealer: 0, hands: { 0: T('234m 678s 11p 99p') }, melds: { 0: [pon('111z')] } });
    assert.deepStrictEqual(names(ev(g, P('1p'), false)), ['場風 東', '自風 東']);
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 11p 99p') }, melds: { 0: [pon('111z')] } });
    assert.deepStrictEqual(names(ev(g, P('1p'), false)), ['場風 東']);
  });

  await t.test('ドラは鳴いた牌も数える（5筒がドラ：雀頭2枚＋和了牌1枚＋チー1枚）', () => {
    g.setup({ dealer: 1, dora: P('4p'), hands: { 0: HAND }, melds: { 0: [chi('456p')] } });
    const r = ev(g, P('5p'), false);                                  // 5筒：雀頭2＋和了牌1＋チー1＝4枚
    assert.deepStrictEqual(names(r), ['タンヤオ', 'ドラ']);
    assert.strictEqual(r.han, 5);
  });

  await t.test('役なし（ドラだけ）はアガれない', () => {
    g.setup({ dealer: 1, dora: P('8m'), hands: { 0: T('789m 789s 99p 23p') }, melds: { 0: [chi('456p')] } });
    assert.strictEqual(ev(g, P('1p'), false), null);
  });

  await t.test('鳴いたピンフ形（全順子・両面）はピンフが付かず、ロン・ツモとも30符', () => {
    g.setup({ dealer: 1, hands: { 0: HAND }, melds: { 0: [chi('456p')] } });
    const r = ev(g, P('2p'), false);
    assert.deepStrictEqual(names(r), ['タンヤオ']);
    assert.strictEqual(r.fu, 30); assert.strictEqual(r.total, 1000);
    assert.strictEqual(ev(g, P('2p'), true).fu, 30);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('鳴いた手の符・門前限定の役', async (t) => {
  const g = await load();

  await t.test('門前ロンの10符は鳴いた手では付かない（門前の同形は40符、ポンした手は30符）', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 55p 34p 555s') } });   // 20＋10＋暗刻4＝34→40
    assert.strictEqual(ev(g, P('2p'), false).fu, 40);
    g.setup({ dealer: 1, hands: { 0: HAND }, melds: { 0: [pon('555s')] } });   // 20＋明刻2＝22→30
    assert.strictEqual(ev(g, P('2p'), false).fu, 30);
  });

  await t.test('明刻（ポン）の符：字牌は4符。暗刻ヤオチュウ8符と合算して40符1300点', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 111p 22p 34p') }, melds: { 0: [pon('555z')] } });
    const r = ev(g, P('5p'), false);                                  // 20＋明刻4＋暗刻8＝32→40
    assert.deepStrictEqual(names(r), ['白']);
    assert.strictEqual(r.fu, 40); assert.strictEqual(r.total, 1300);
  });

  await t.test('国士無双は門前のみ（副露があれば成立しない）', () => {
    g.setup({ dealer: 1, hands: { 0: T('19m 19p 19s 1234567z') } });
    assert.strictEqual(ev(g, P('1m'), false).yakuman, true);
    g.setup({ dealer: 1, hands: { 0: T('19m 19p 19s 123456z') }, melds: { 0: [pon('777z')] } });
    assert.strictEqual(ev(g, P('1m'), false), null);
  });

  await t.test('七対子は門前のみ（副露があれば成立しない）', () => {
    g.setup({ dealer: 1, hands: { 0: T('1122m 3344p 55s') } });
    assert.strictEqual(ev(g, P('6s'), false), null);                  // 門前でも6s は待ちではない
    g.setup({ dealer: 1, hands: { 0: T('1122m 3344p 5566s 7z') } });
    assert.strictEqual(ev(g, P('7z'), false).fu, 25);
    g.setup({ dealer: 1, hands: { 0: T('1122m 3344p 5s') }, melds: { 0: [pon('777z')] } });
    assert.strictEqual(ev(g, P('5s'), false), null);
  });

  await t.test('鳴いた手はリーチできない（候補なし・ボタンなし）', () => {
    // 5筒をポン後、手牌10枚＋ツモ牌でテンパイ形が作れる状況でもリーチは出ない
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 55p 34p') }, melds: { 0: [pon('555s')] }, drawn: { 0: P('1z') }, turn: 0 });
    g.ev('humanTurn()');
    assert.strictEqual(g.q('R.riichiCand'), null);
    assert.ok(!g.buttonTexts().includes('リーチ'));
    assert.strictEqual(g.q('riichiCandidates(0).size'), 0);
  });

  await t.test('門前なら同じ形でリーチできる（比較）', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 55p 34p 555s') }, drawn: { 0: P('1z') }, turn: 0 });
    g.ev('humanTurn()');
    assert.ok(g.buttonTexts().includes('リーチ'));
  });

  await t.test('鳴いたあとでもツモアガリはできる（食いタンのツモ）', () => {
    g.setup({ dealer: 1, hands: { 0: HAND }, melds: { 0: [pon('555s')] }, drawn: { 0: P('5p') }, turn: 0 });
    g.ev('humanTurn()');
    assert.strictEqual(g.q('R.canTsumo'), true);
    g.click('ツモ');
    assert.strictEqual(g.q('R.over'), true);
    assert.deepStrictEqual(g.q('G.log[0].res.yaku.map(y => y.name)'), ['タンヤオ']);
  });
  assert.deepStrictEqual(g.errors, []);
});
