'use strict';
/* 鳴きのテスト（チーの食い替え禁止：同じ牌と筋の牌） */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start, chiWith } = require('./naki-common');

const P = s => T(s)[0];
const forbidden = g => g.q('Array.from(R.kuikae.tiles).sort((a, b) => a - b)');

test('チーの食い替え禁止', async (t) => {
  const g = await load();

  await t.test('4筒を5-6筒でチー → 4筒と7筒がその巡に切れない', () => {
    start(g, { hands: { 0: T('147m 5677p 4p 369s 12z') } }, 3, P('4p'));
    chiWith(g, T('56p'));
    assert.deepStrictEqual(forbidden(g), T('47p'));
    const hand = g.q('R.players[0].hand');
    g.handTiles().forEach((el, k) => {
      const disabled = hand[k] === P('4p') || hand[k] === P('7p');
      assert.strictEqual(el.classList.contains('disabled'), disabled, 'tile ' + hand[k]);
    });
    g.tapHand(hand.indexOf(P('7p')));                                 // 筋の7筒は切れない
    assert.strictEqual(g.q('R.players[0].river.length'), 0);
    g.tapHand(hand.indexOf(P('4p')));                                 // 同じ4筒も切れない
    assert.strictEqual(g.q('R.players[0].river.length'), 0);
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    g.tapHand(hand.indexOf(P('7m')));                                 // 他の牌は切れる
    assert.strictEqual(g.q('R.players[0].river.length'), 1);
  });

  await t.test('4筒を2-3筒でチー → 4筒と1筒が切れない', () => {
    start(g, { hands: { 0: T('147m 23p 1p 369s 123z 5p') } }, 3, P('4p'));
    chiWith(g, T('23p'));
    assert.deepStrictEqual(forbidden(g), T('14p'));
  });

  await t.test('嵌張（3-5筒で4筒）は4筒だけが禁止', () => {
    start(g, { hands: { 0: T('147m 35p 1p 7p 369s 123z') } }, 3, P('4p'));
    chiWith(g, T('35p'));
    assert.deepStrictEqual(forbidden(g), [P('4p')]);
  });

  await t.test('辺張（1-2筒で3筒）は筋の牌がないので3筒だけが禁止', () => {
    start(g, { hands: { 0: T('147m 12p 6p 369s 1234z') } }, 3, P('3p'));
    chiWith(g, T('12p'));
    assert.deepStrictEqual(forbidden(g), [P('3p')]);
  });

  await t.test('辺張（8-9筒で7筒）も7筒だけが禁止', () => {
    start(g, { hands: { 0: T('147m 89p 4p 369s 1234z') } }, 3, P('7p'));
    chiWith(g, T('89p'));
    assert.deepStrictEqual(forbidden(g), [P('7p')]);
  });

  await t.test('禁止はその1打だけ。打牌後は解除される', () => {
    start(g, { hands: { 0: T('147m 5677p 4p 369s 12z') } }, 3, P('4p'));
    chiWith(g, T('56p'));
    g.tapHand(g.q('R.players[0].hand').indexOf(P('7m')));
    assert.strictEqual(g.q('R.kuikae'), null);
    assert.strictEqual(g.q('isKuikae(0, ' + P('7p') + ')'), false);
  });

  await t.test('鳴いたあとに切れる牌が禁止牌しか残らないチーはできない', () => {
    g.setup({ dealer: 1, hands: { 0: T('35p 4p') } });                // 3-5筒でチー → 残りは4筒だけ（切れない）
    assert.deepStrictEqual(g.q('chiCombos(3, 0, ' + P('4p') + ')'), []);
    g.setup({ dealer: 1, hands: { 0: T('35p 1m') } });
    assert.deepStrictEqual(g.q('chiCombos(3, 0, ' + P('4p') + ')'), [T('35p')]);
  });

  await t.test('CPUもチー後に食い替え禁止の牌を切らない', () => {
    // CPU右(1)の上家は自分(0)。自分が4筒を切り、CPU右が5-6筒でチーする（残りの 4筒・7筒は切れない）
    g.setup({ dealer: 2, hands: { 1: T('4p 7p 56p 147m 369s 123z') }, drawn: { 0: P('4p') }, turn: 0 });
    g.ev("R.phase = 'myDiscard'; cpuChiChoice = () => " + JSON.stringify(T('56p')));
    g.ev("discard(0, 'drawn', false)");
    g.step();                                                         // チーの実行
    assert.strictEqual(g.q('R.players[1].melds[0].type'), 'chi');
    g.step();                                                         // 1枚切る
    const river = g.q('R.players[1].river.map(r => r.t)');
    assert.strictEqual(river.length, 1);
    assert.ok(![P('4p'), P('7p')].includes(river[0]), 'discarded ' + river[0]);
  });
  assert.deepStrictEqual(g.errors, []);
});
