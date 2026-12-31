'use strict';
/* 鳴きのテスト（ロン＞ポン＞チーの優先順位、ロン見送り、CPUの鳴き） */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start, MY_PAIR, SHANPON, PINFU } = require('./naki-common');

const P = s => T(s)[0];

test('ロン優先', async (t) => {
  const g = await load();

  await t.test('ロンできるときは鳴きの選択肢は出ない（ロン・見送るのみ）', () => {
    start(g, { hands: { 0: SHANPON } }, 1, P('5p'));                  // 5筒はロンもポンもできる形
    assert.strictEqual(g.q('R.phase'), 'myRon');
    assert.deepStrictEqual(g.buttonTexts(), ['ロン', '見送る']);
  });

  await t.test('ロンを見送ると、同じ牌のポンも発生せずフリテンになる', () => {
    start(g, { hands: { 0: SHANPON } }, 1, P('5p'));
    g.click('見送る');
    assert.strictEqual(g.q('R.callCtx'), null);
    assert.strictEqual(g.q('R.players[0].melds.length'), 0);
    assert.strictEqual(g.q('R.players[0].passFuriten'), true);
    assert.strictEqual(g.q('isFuriten(0)'), true);
    g.step();
    assert.strictEqual(g.q('R.turn'), 2);
  });

  await t.test('チーできる牌でロンできるときも、ロンが優先（鳴きなし）', () => {
    start(g, { hands: { 0: T('234m 678s 35p 456s 77p') } }, 3, P('4p'));   // 4筒でロン（嵌張）・チーもできる
    assert.strictEqual(g.q('R.phase'), 'myRon');
    g.click('見送る');
    assert.strictEqual(g.q('R.callCtx'), null);
    assert.strictEqual(g.q('R.players[0].melds.length'), 0);
  });

  await t.test('他のCPUがロンできるなら、自分がポンできても鳴きは発生せずロンが成立する', () => {
    start(g, { hands: { 0: MY_PAIR, 3: PINFU } }, 1, P('5p'));
    assert.strictEqual(g.q('R.over'), true);
    assert.strictEqual(g.q('G.log[0].winner'), 3);
    assert.strictEqual(g.q('R.players[0].melds.length'), 0);
  });

  await t.test('CPUのポンよりCPUのロンが優先される', () => {
    start(g, { hands: { 2: MY_PAIR, 3: PINFU } }, 1, P('5p'));
    assert.strictEqual(g.q('G.log[0].winner'), 3);
    assert.strictEqual(g.q('R.players[2].melds.length'), 0);
  });

  await t.test('ポンはチーより優先：CPUがポンできるなら自分のチーは発生しない', () => {
    g.setup({ dealer: 1, hands: { 0: T('147m 2356p 369s 123z'), 2: T('44p 147m 369s 12z 3z 7z') }, drawn: { 3: P('4p') }, turn: 3 });
    g.ev('cpuWantsPon = () => true');
    g.ev("discard(3, 'drawn', false)");
    assert.notStrictEqual(g.q('R.phase'), 'myCall');
    assert.match(g.q('R.notice'), /CPU上がポン/);
  });

  await t.test('上家の捨て牌をポンもチーもできるときは両方を選べる', () => {
    // 自分(0)が4筒をポンできる手牌で、上家(3)が4筒を捨てる。CPU左(3)の次は自分なので、チーは自分だけ。
    start(g, { hands: { 0: T('147m 44p 35p 369s 123z') } }, 3, P('4p'));
    assert.deepStrictEqual(g.buttonTexts(), ['ポン', 'チー', 'スキップ']);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('CPUの鳴き', async (t) => {
  const g = await load();
  const step2 = () => { g.step(); g.step(); };

  await t.test('役牌（白）のポンは必ずする。鳴いたらツモらずに1枚切る', () => {
    start(g, { hands: { 2: T('1479m 69p 369s 1255z') } }, 1, P('5z'));
    assert.match(g.q('R.notice'), /CPU上がポン/);
    g.step();
    assert.strictEqual(g.q('R.turn'), 2);
    assert.deepStrictEqual(g.q('R.players[2].melds[0].tiles'), T('555z'));
    assert.strictEqual(g.q('R.players[2].drawn'), null);
    g.step();
    assert.strictEqual(g.q('R.players[2].river.length'), 1);
    assert.strictEqual(g.q('R.players[2].hand.length'), 10);
  });

  await t.test('場風・自風のポンもする（親=自分・東場：CPU右は南家＝南が自風、東が場風）', () => {
    start(g, { dealer: 0, hands: { 1: T('1479m 69p 369s 2255z') } }, 0, P('2z'));
    assert.match(g.q('R.notice'), /CPU右がポン/);
    start(g, { dealer: 0, hands: { 1: T('1479m 69p 369s 1155z') } }, 2, P('1z'));
    assert.match(g.q('R.notice'), /CPU右がポン/);
    start(g, { dealer: 0, hands: { 1: T('1479m 69p 369s 3355z') } }, 0, P('3z'));   // 西は役牌ではない
    assert.ok(!g.q('R.notice'));
  });

  await t.test('役牌でない牌は、シャンテン数が減らないポンはしない', () => {
    g.setup({ dealer: 1, hands: { 2: MY_PAIR } });
    assert.strictEqual(g.q('cpuWantsPon(2, ' + P('5p') + ')'), false);
  });

  await t.test('役牌でなくても、ポンでシャンテン数が減る（テンパイになる）ならする', () => {
    g.setup({ dealer: 1, hands: { 2: T('123m 456m 789m 55p 19s') } });   // 5筒ポンで一向聴→テンパイ
    assert.strictEqual(g.q('shanten(toCounts(R.players[2].hand), 0)'), 1);
    assert.strictEqual(g.q('cpuWantsPon(2, ' + P('5p') + ')'), true);
  });

  await t.test('チーでシャンテン数が減るなら鳴き、減らないなら鳴かない', () => {
    g.setup({ dealer: 1, hands: { 1: T('123m 456m 789m 34p 19s 1z') } });   // 2筒チーでテンパイ
    assert.deepStrictEqual(g.q('cpuChiChoice(1, ' + P('2p') + ', 0)'), T('34p'));
    g.setup({ dealer: 1, hands: { 1: T('13m 258p 369s 1234z 5z') } });
    assert.strictEqual(g.q('cpuChiChoice(1, ' + P('2m') + ', 0)'), null);
  });

  await t.test('チーは上家の捨て牌だけ（CPU右は自分の捨て牌のみ）', () => {
    g.setup({ dealer: 1, hands: { 1: T('123m 456m 789m 34p 19s 1z') } });
    assert.deepStrictEqual(g.q('chiCombos(0, 1, ' + P('2p') + ')'), [T('34p')]);
    assert.deepStrictEqual(g.q('chiCombos(2, 1, ' + P('2p') + ')'), []);
    assert.deepStrictEqual(g.q('chiCombos(3, 1, ' + P('2p') + ')'), []);
  });

  await t.test('リーチしているCPUは鳴かない', () => {
    start(g, { hands: { 2: T('1479m 69p 369s 1255z') }, riichi: [2] }, 1, P('5z'));
    assert.strictEqual(g.q('R.players[2].melds.length'), 0);
    assert.strictEqual(g.q('canPon(2, 31)'), false);
    assert.deepStrictEqual(g.q('chiCombos(1, 2, ' + P('2p') + ')'), []);
  });

  await t.test('鳴いたCPUはリーチしない（テンパイでもツモ切り以外の通常打牌）', () => {
    g.setup({ dealer: 2, hands: { 1: T('456m 678s 55s 78p') }, drawn: { 1: P('1z') }, turn: 1, wall: new Array(40).fill(5),
      melds: { 1: [{ type: 'chi', tiles: T('432p'), calledIdx: 0, from: 0, called: P('4p') }] } });
    g.ev('cpuTurn()');
    assert.strictEqual(g.q('R.players[1].riichi'), false);
    assert.strictEqual(g.q('R.players[1].river.length'), 1);
  });
  assert.deepStrictEqual(g.errors, []);
});
