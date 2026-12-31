'use strict';
/* CPUの思考（打牌・役の見込み・オリ・リーチ判断）のテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');

const P = s => T(s)[0];
/** CPU右(1)が切る牌の牌コード */
const choice = g => g.q("(w => w === 'drawn' ? R.players[1].drawn : R.players[1].hand[w])(cpuChoose(1))");
const setup = (g, hand, drawn, extra) =>
  g.setup(Object.assign({ dealer: 0, turn: 1, hands: { 1: T(hand) }, drawn: { 1: P(drawn) } }, extra));

test('CPUの打牌', async (t) => {
  const g = await load();

  await t.test('シャンテン数が減らない孤立牌を切る', () => {
    setup(g, '234m 456m 34p 678s 55s', '3z');
    assert.strictEqual(choice(g), P('3z'));
  });

  await t.test('受け入れの多い待ちを残す（両面＞嵌張）', () => {
    setup(g, '234m 678m 234s 13p 55s', '4p');                             // 1筒切り=2・5筒待ち / 4筒切り=2筒待ち
    assert.strictEqual(choice(g), P('1p'));
  });

  await t.test('タンヤオで鳴いた手は、么九牌を残さない', () => {
    setup(g, '234m 678s 55p 7p', '9p', { melds: { 1: [{ type: 'chi', tiles: T('456m'), calledIdx: 0, from: 0, called: P('4m') }] } });
    assert.strictEqual(choice(g), P('9p'));
  });
  assert.deepStrictEqual(g.errors, []);
});

test('CPUの鳴き：役の見込み', async (t) => {
  const g = await load();
  const wants = (hand, tile) => { g.setup({ dealer: 0, hands: { 1: T(hand) } }); return g.q(`cpuWantsPon(1, ${P(tile)})`); };

  await t.test('役が付かないポンはしない', () => {
    assert.strictEqual(wants('123m 678p 456s 99s 11z', '9s'), false);     // シャンテン数は減らず、役もない
    assert.strictEqual(wants('123m 789p 45s 99s 44z 7m', '9s'), false);
  });
  await t.test('タンヤオになるポンはする', () => {
    assert.strictEqual(wants('234m 678m 55p 88s 45s 9s', '8s'), true);
  });
  await t.test('他家のリーチ中は、テンパイしない役牌ポンはしない', () => {
    g.setup({ dealer: 0, riichi: [2], hands: { 1: T('1479m 69p 369s 1255z') } });
    assert.strictEqual(g.q(`cpuWantsPon(1, ${P('5z')})`), false);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('CPUのオリ', async (t) => {
  const g = await load();
  const FAR = '147m 258p 36s 1234z 5z';

  await t.test('手が遠ければ現物を切る', () => {
    setup(g, FAR, '9s', { riichi: [2], river: { 2: T('5p') } });
    assert.strictEqual(choice(g), P('5p'));
  });
  await t.test('リーチ後に通った牌も現物になる', () => {
    setup(g, FAR, '9s', { riichi: [2], river: { 2: T('9m') } });
    g.ev(`R.players[2].passed.push(${P('8p')})`);
    assert.strictEqual(choice(g), P('8p'));
  });
  await t.test('危険度：現物＜スジ＜無スジ', () => {
    setup(g, FAR, '9s', { riichi: [2], river: { 2: T('4p') } });
    const d = s => g.q(`dangerOf(${P(s)}, R.players[2], visibleCounts(1))`);
    assert.strictEqual(d('4p'), 0);
    assert.ok(d('4p') < d('1p') && d('1p') < d('1m') && d('1m') < d('5m'));
  });
  await t.test('テンパイなら押す', () => {
    setup(g, '234m 456m 34p 678s 55s', '3z', { riichi: [2], river: { 2: T('5s') } });
    assert.strictEqual(choice(g), P('3z'));
  });
  assert.deepStrictEqual(g.errors, []);
});

test('CPUのリーチ判断', async (t) => {
  const g = await load();
  const HAND = '234m 456m 34p 678s 55s';                                  // 2筒・5筒待ち
  const riichi = extra => { setup(g, HAND, '3z', extra); g.ev('cpuTurn()'); return g.q('R.players[1].riichi'); };

  await t.test('待ちが生きていればリーチ、フリテンや枯れた待ちならしない', () => {
    assert.strictEqual(riichi(), true);
    assert.strictEqual(riichi({ river: { 1: T('2p') } }), false);
    assert.strictEqual(riichi({ river: { 2: T('2222p 5555p') } }), false);
  });
  assert.deepStrictEqual(g.errors, []);
});
