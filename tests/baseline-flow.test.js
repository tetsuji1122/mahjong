'use strict';
/* 既存機能のテスト（リーチ・ツモ・ロン・フリテン）。改修前のコミットでも通る */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');

const PINFU = T('234m 456m 34p 678s 55s');   // 2p・5p待ちのピンフ形

test('リーチ', async (t) => {
  const g = await load();
  const setupMe = (extra) => {
    g.setup(Object.assign({ dealer: 1, hands: { 0: PINFU }, drawn: { 0: T('4z')[0] }, turn: 0 }, extra));
    g.ev('humanTurn()');
  };

  await t.test('リーチ候補は切ってテンパイになる牌だけ', () => {
    setupMe();
    assert.deepStrictEqual(g.q('Array.from(R.riichiCand)'), T('4z'));
    assert.ok(g.buttonTexts().includes('リーチ'));
  });

  await t.test('リーチすると1000点が供託に出る', () => {
    setupMe();
    g.click('リーチ');
    g.tapHand(13);                                   // ツモ牌（4z）を切ってリーチ
    assert.strictEqual(g.q('R.players[0].riichi'), true);
    assert.strictEqual(g.q('G.scores[0]'), 24000);
    assert.strictEqual(g.q('G.pot'), 1000);
    assert.strictEqual(g.q('R.players[0].river[0].riichi'), true);
  });

  await t.test('リーチ中は手牌の牌を切れずツモ切りだけ', () => {
    setupMe({ riichi: [0] });
    g.tapHand(0);
    assert.strictEqual(g.q('R.players[0].river.length'), 0);
    g.tapHand(13);
    assert.strictEqual(g.q('R.players[0].river.length'), 1);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('ツモ', async (t) => {
  const g = await load();
  await t.test('ツモボタンでアガれて点数が動く（子のツモ 700/1300）', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, drawn: { 0: T('5p')[0] }, turn: 0 });
    g.ev('humanTurn()');
    assert.strictEqual(g.q('R.canTsumo'), true);
    g.click('ツモ');
    assert.strictEqual(g.q('R.over'), true);
    assert.deepStrictEqual(g.q('G.scores'), [25000 + 2700, 25000 - 1300, 25000 - 700, 25000 - 700]);
  });
  await t.test('鳴いた手は役がなければツモできない', () => {
    g.setup({ dealer: 1, hands: { 0: T('123m 456p 13p 99m') }, drawn: { 0: T('2p')[0] }, turn: 0,
      melds: { 0: [{ type: 'chi', tiles: T('789s'), calledIdx: 0, from: 3, called: T('7s')[0] }] } });
    g.ev('humanTurn()');
    assert.strictEqual(g.q('R.canTsumo'), false);
    assert.ok(!g.buttonTexts().includes('ツモ'));
  });
  assert.deepStrictEqual(g.errors, []);
});

test('ロン', async (t) => {
  const g = await load();

  await t.test('他家の捨て牌でロンを選べる', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, drawn: { 3: T('5p')[0] }, turn: 3 });
    g.ev("discard(3, 'drawn', false)");
    assert.strictEqual(g.q('R.phase'), 'myRon');
    assert.deepStrictEqual(g.buttonTexts(), ['ロン', '見送る']);
    g.click('ロン');
    assert.strictEqual(g.q('R.over'), true);
    assert.strictEqual(g.q('G.scores[0]'), 27000);
    assert.strictEqual(g.q('G.scores[3]'), 23000);
  });

  await t.test('CPUは自分の捨て牌でロンする', () => {
    g.setup({ dealer: 1, hands: { 2: PINFU }, drawn: { 0: T('2p')[0] }, turn: 0 });
    g.ev('R.phase = "myDiscard"');
    g.ev("discard(0, 'drawn', false)");
    assert.strictEqual(g.q('R.over'), true);
    assert.strictEqual(g.q('G.log[0].winner'), 2);
    assert.strictEqual(g.q('G.log[0].from'), 0);
  });

  await t.test('複数人がロンできるときは放銃者の下家から（頭ハネ）', () => {
    g.setup({ dealer: 1, hands: { 1: PINFU, 2: PINFU }, drawn: { 0: T('5p')[0] }, turn: 0 });
    g.ev('R.phase = "myDiscard"');
    g.ev("discard(0, 'drawn', false)");
    assert.strictEqual(g.q('G.log[0].winner'), 1);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('フリテン', async (t) => {
  const g = await load();

  await t.test('自分の河に待ち牌があればフリテン（ロンできない）', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, river: { 0: T('2p') }, drawn: { 3: T('5p')[0] }, turn: 3 });
    assert.strictEqual(g.q('isFuriten(0)'), true);
    g.ev("discard(3, 'drawn', false)");
    assert.notStrictEqual(g.q('R.phase'), 'myRon');
    assert.strictEqual(g.q('R.over'), false);
  });

  await t.test('ロンを見送るとフリテンになる', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, drawn: { 3: T('5p')[0] }, turn: 3 });
    assert.strictEqual(g.q('isFuriten(0)'), false);
    g.ev("discard(3, 'drawn', false)");
    g.click('見送る');
    assert.strictEqual(g.q('R.players[0].passFuriten'), true);
    assert.strictEqual(g.q('isFuriten(0)'), true);
    assert.strictEqual(g.q('R.over'), false);
  });

  await t.test('自分が打牌すると一時フリテンは解消する', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, drawn: { 0: T('4z')[0] }, turn: 0 });
    g.ev('R.players[0].passFuriten = true; humanTurn()');
    g.tapHand(13);
    assert.strictEqual(g.q('R.players[0].passFuriten'), false);
  });

  await t.test('リーチ後に見送ったフリテンは解消しない', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, drawn: { 0: T('4z')[0] }, turn: 0, riichi: [0] });
    g.ev('R.players[0].passFuriten = true; humanTurn()');
    g.tapHand(13);
    assert.strictEqual(g.q('R.players[0].passFuriten'), true);
  });
  assert.deepStrictEqual(g.errors, []);
});
