'use strict';
/* リーチ棒の供託のタイミング・役なし見逃しのフリテン・終局時の供託のテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start, PINFU } = require('./naki-common');

const P = s => T(s)[0];
const NO_YAKU = T('123m 456p 789s 13p 99m');        // 2筒待ち・役なし

test('リーチ宣言牌でのロン', async (t) => {
  const g = await load();

  await t.test('CPUにロンされたらリーチ棒は出さない', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU, 2: PINFU }, drawn: { 0: P('5p') }, turn: 0 });
    g.ev("discard(0, 'drawn', true)");
    const e = g.q('G.log[0]');
    assert.strictEqual(e.winner, 2);
    assert.strictEqual(e.potGot, 0);
    assert.strictEqual(g.q('G.scores[0]'), 25000 - e.res.ron);
    assert.strictEqual(g.q('G.scores[2]'), 25000 + e.res.ron);
    assert.strictEqual(g.q('G.pot'), 0);
  });

  await t.test('自分がロンを選ぶまで供託は出ず、見送ると1000点が出る', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, drawn: { 3: P('5p') }, turn: 3 });
    g.ev("discard(3, 'drawn', true)");
    assert.strictEqual(g.q('R.phase'), 'myRon');
    assert.strictEqual(g.q('G.pot'), 0);
    g.click('見送る');
    assert.strictEqual(g.q('G.pot'), 1000);
    assert.strictEqual(g.q('G.scores[3]'), 24000);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('役なしの見逃しフリテン', async (t) => {
  const g = await load();

  await t.test('役がなくてロンできない待ち牌が出てもフリテンになる', () => {
    start(g, { hands: { 0: NO_YAKU } }, 1, P('2p'));
    assert.strictEqual(g.q('R.over'), false);
    assert.strictEqual(g.q('isFuriten(0)'), true);
  });

  await t.test('CPUにも適用され、待ち牌でなければフリテンにならない', () => {
    start(g, { hands: { 2: NO_YAKU } }, 1, P('2p'));
    assert.strictEqual(g.q('R.players[2].passFuriten'), true);
    start(g, { hands: { 0: NO_YAKU } }, 1, P('7z'));
    assert.strictEqual(g.q('R.players[0].passFuriten'), false);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('終局時に残った供託は1位が受け取る（同点なら起家に近い席）', async () => {
  const g = await load();
  g.setup({ dealer: 1, scores: [24000, 25000, 25000, 24000] });
  g.ev('G.pot = 2000; showFinal()');
  assert.deepStrictEqual(g.q('G.scores'), [24000, 27000, 25000, 24000]);
  assert.strictEqual(g.q('G.pot'), 0);
  assert.deepStrictEqual(g.errors, []);
});
