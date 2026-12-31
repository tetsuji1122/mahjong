'use strict';
/* 鳴きのテスト（ポン・食い替え禁止） */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start, MY_PAIR } = require('./naki-common');

test('ポン', async (t) => {
  const g = await load();

  await t.test('同じ牌を2枚持っていると他家の捨て牌をポンできる（ポン・スキップを表示）', () => {
    start(g, { hands: { 0: MY_PAIR } }, 1, T('5p')[0]);
    assert.strictEqual(g.q('R.phase'), 'myCall');
    assert.deepStrictEqual(g.buttonTexts(), ['ポン', 'スキップ']);
  });

  await t.test('1枚しか持っていない牌はポンできない', () => {
    start(g, { hands: { 0: MY_PAIR } }, 1, T('9p')[0]);
    assert.notStrictEqual(g.q('R.phase'), 'myCall');
    start(g, { hands: { 0: MY_PAIR } }, 1, T('1z')[0]);
    assert.notStrictEqual(g.q('R.phase'), 'myCall');
  });

  await t.test('ポンすると副露ができ、ツモらずに1枚切る', () => {
    start(g, { hands: { 0: MY_PAIR } }, 1, T('5p')[0]);
    g.click('ポン');
    assert.deepStrictEqual(g.q('R.players[0].melds.map(m => [m.type, m.tiles])'), [['pon', T('5p5p5p')]]);
    assert.strictEqual(g.q('R.turn'), 0);
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    assert.strictEqual(g.q('R.players[0].drawn'), null);
    assert.strictEqual(g.q('R.players[0].hand.length'), 11);
    assert.strictEqual(g.q('R.wall.length'), 40);                    // 山からは取っていない
    assert.strictEqual(g.q('R.players[1].river[0].called'), true);   // 河からは消える
    assert.strictEqual(g.win.document.querySelectorAll('#river1 .tile').length, 0);
    g.tapHand(0);
    assert.strictEqual(g.q('R.players[0].river.length'), 1);
    assert.strictEqual(g.q('R.players[0].hand.length'), 10);
  });

  await t.test('打牌後は次の人（下家）のツモに進む', () => {
    start(g, { hands: { 0: MY_PAIR } }, 1, T('5p')[0]);
    g.click('ポン');
    g.tapHand(0);
    g.step();
    assert.strictEqual(g.q('R.turn'), 1);
  });

  await t.test('鳴いた牌は横向きで、手牌の右側に表示される', () => {
    start(g, { hands: { 0: MY_PAIR } }, 1, T('5p')[0]);
    g.click('ポン');
    const d = g.win.document;
    assert.strictEqual(d.querySelectorAll('#hand > .tile').length, 11);
    const meld = d.querySelector('#hand > .melds .meld');
    assert.ok(meld, '副露が手牌の後ろにある');
    assert.strictEqual(meld.querySelectorAll('.tile').length, 3);
    assert.strictEqual(meld.querySelectorAll('.tile.called').length, 1);
    assert.strictEqual(d.querySelector('#hand').lastElementChild.className, 'melds');
  });

  await t.test('横向きの位置：上家=左・対面=真ん中・下家=右', () => {
    [[3, 0], [2, 1], [1, 2]].forEach(([from, idx]) => {
      start(g, { hands: { 0: MY_PAIR } }, from, T('5p')[0]);
      g.click('ポン');
      assert.strictEqual(g.q('R.players[0].melds[0].calledIdx'), idx, 'from=' + from);
    });
  });

  await t.test('スキップすると次の人のツモに進む', () => {
    start(g, { hands: { 0: MY_PAIR } }, 1, T('5p')[0]);
    g.click('スキップ');
    assert.strictEqual(g.q('R.callCtx'), null);
    assert.strictEqual(g.q('R.players[0].melds.length'), 0);
    g.step();
    assert.strictEqual(g.q('R.turn'), 2);
  });

  await t.test('テンパイ中にポンを見送ってもフリテンにならない', () => {
    start(g, { hands: { 0: T('234m 456m 678s 78p 55s') } }, 1, T('5s')[0]);   // 6筒・9筒待ち
    assert.strictEqual(g.q('R.phase'), 'myCall');
    g.click('スキップ');
    assert.strictEqual(g.q('R.players[0].passFuriten'), false);
    assert.strictEqual(g.q('isFuriten(0)'), false);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('食い替え禁止', async (t) => {
  const g = await load();

  await t.test('ポンした牌と同じ牌はその巡に切れない', () => {
    start(g, { hands: { 0: T('555p 147m 369s 1234z') } }, 1, T('5p')[0]);
    g.click('ポン');                                                  // 手に5筒が1枚残る
    const idx = g.q('R.players[0].hand').indexOf(T('5p')[0]);
    assert.ok(g.handTiles()[idx].classList.contains('disabled'));
    g.tapHand(idx);
    assert.strictEqual(g.q('R.players[0].river.length'), 0);
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    g.tapHand(g.q('R.players[0].hand').indexOf(T('1z')[0]));
    assert.strictEqual(g.q('R.players[0].river.length'), 1);
  });

  await t.test('禁止は鳴いた直後の1打だけ', () => {
    start(g, { hands: { 0: T('555p 147m 369s 1234z') } }, 1, T('5p')[0]);
    g.click('ポン');
    g.tapHand(g.q('R.players[0].hand').indexOf(T('1z')[0]));
    assert.strictEqual(g.q('R.kuikae'), null);
    assert.strictEqual(g.q('isKuikae(0, ' + T('5p')[0] + ')'), false);
  });

  await t.test('鳴いたあとに切れる牌が残らないポンはできない', () => {
    g.setup({ dealer: 1, hands: { 0: T('555p') } });                 // ポンすると手に5筒が1枚だけ残り、それは食い替え禁止
    assert.strictEqual(g.q('canPon(0, ' + T('5p')[0] + ')'), false);
    g.setup({ dealer: 1, hands: { 0: T('555p 1m') } });
    assert.strictEqual(g.q('canPon(0, ' + T('5p')[0] + ')'), true);
  });
  assert.deepStrictEqual(g.errors, []);
});
