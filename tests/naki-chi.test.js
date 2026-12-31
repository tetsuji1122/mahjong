'use strict';
/* 鳴きのテスト（チー：上家のみ・複数候補の選択・スキップ） */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start } = require('./naki-common');

const CHI_HAND = T('147m 2356p 369s 123z');         // 4筒に対して 2-3 / 3-5 / 5-6 で鳴ける（13枚）
const P4 = T('4p')[0];

test('チー', async (t) => {
  const g = await load();

  await t.test('上家（CPU左）の捨て牌をチーできる（チー・スキップを表示）', () => {
    start(g, { hands: { 0: CHI_HAND } }, 3, P4);
    assert.strictEqual(g.q('R.phase'), 'myCall');
    assert.deepStrictEqual(g.buttonTexts(), ['チー', 'スキップ']);
  });

  await t.test('下家・対面の捨て牌はチーできない', () => {
    start(g, { hands: { 0: CHI_HAND } }, 1, P4);
    assert.notStrictEqual(g.q('R.phase'), 'myCall');
    start(g, { hands: { 0: CHI_HAND } }, 2, P4);
    assert.notStrictEqual(g.q('R.phase'), 'myCall');
  });

  await t.test('字牌はチーできない', () => {
    start(g, { hands: { 0: CHI_HAND } }, 3, T('1z')[0]);
    assert.notStrictEqual(g.q('R.phase'), 'myCall');
  });

  await t.test('組み合わせが複数あるときは選択肢を出し、選んだ組み合わせで鳴く（3-5筒）', () => {
    start(g, { hands: { 0: CHI_HAND } }, 3, P4);
    assert.deepStrictEqual(g.q('R.callCtx.chi'), [T('23p'), T('35p'), T('56p')]);
    g.click('チー');
    assert.strictEqual(g.q('R.phase'), 'myChi');
    assert.strictEqual(g.buttons().length, 4);                       // 3候補＋戻る
    assert.deepStrictEqual(g.buttons().slice(0, 3).map(b => b.querySelectorAll('.tile').length), [3, 3, 3]);
    g.clickIndex(1);                                                  // 3-5筒
    assert.deepStrictEqual(g.q('R.players[0].melds[0].tiles'), [P4, T('3p')[0], T('5p')[0]]);
    assert.strictEqual(g.q('R.players[0].melds[0].type'), 'chi');
    assert.strictEqual(g.q('R.players[0].melds[0].calledIdx'), 0);   // 鳴いた牌（左）が横向き
    assert.deepStrictEqual(g.q('R.players[0].hand'), T('147m 26p 369s 123z'));
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    assert.strictEqual(g.q('R.turn'), 0);
    assert.strictEqual(g.q('R.players[0].drawn'), null);
  });

  await t.test('2-3筒・5-6筒を選んだ場合もその組み合わせで鳴く', () => {
    start(g, { hands: { 0: CHI_HAND } }, 3, P4);
    g.click('チー'); g.clickIndex(0);
    assert.deepStrictEqual(g.q('R.players[0].melds[0].tiles'), [P4, T('2p')[0], T('3p')[0]]);
    assert.deepStrictEqual(g.q('R.players[0].hand'), T('147m 56p 369s 123z'));
    start(g, { hands: { 0: CHI_HAND } }, 3, P4);
    g.click('チー'); g.clickIndex(2);
    assert.deepStrictEqual(g.q('R.players[0].melds[0].tiles'), [P4, T('5p')[0], T('6p')[0]]);
    assert.deepStrictEqual(g.q('R.players[0].hand'), T('147m 23p 369s 123z'));
  });

  await t.test('選択画面の「戻る」でチー・スキップの画面に戻れる', () => {
    start(g, { hands: { 0: CHI_HAND } }, 3, P4);
    g.click('チー');
    g.click('戻る');
    assert.strictEqual(g.q('R.phase'), 'myCall');
    assert.deepStrictEqual(g.buttonTexts(), ['チー', 'スキップ']);
  });

  await t.test('候補が1つだけのときは選択なしで鳴く', () => {
    start(g, { hands: { 0: T('147m 5699p 369s 123z') } }, 3, P4);
    assert.deepStrictEqual(g.q('R.callCtx.chi'), [T('56p')]);
    g.click('チー');
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    assert.strictEqual(g.q('R.players[0].melds[0].type'), 'chi');
  });

  await t.test('ポンとチーが両方できるときは3つのボタンが出る', () => {
    start(g, { hands: { 0: T('147m 44p 3p 5p 369s 123z') } }, 3, P4);
    assert.deepStrictEqual(g.buttonTexts(), ['ポン', 'チー', 'スキップ']);
  });

  await t.test('スキップするとそのまま次（自分）のツモに進む', () => {
    start(g, { hands: { 0: CHI_HAND } }, 3, P4);
    g.click('スキップ');
    assert.strictEqual(g.q('R.players[0].melds.length'), 0);
    assert.strictEqual(g.q('R.players[0].passFuriten'), false);
    g.step();
    assert.strictEqual(g.q('R.turn'), 0);
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    assert.notStrictEqual(g.q('R.players[0].drawn'), null);
  });

  await t.test('テンパイ中にチーを見送ってもフリテンにならない', () => {
    start(g, { hands: { 0: T('456m 678s 234p 55s 77p') } }, 3, T('3p')[0]);   // 5索・7筒待ち。3筒は 2-4筒でチーできる
    assert.strictEqual(g.q('R.phase'), 'myCall');
    assert.deepStrictEqual(g.q('R.callCtx.chi'), [T('24p')]);
    g.click('スキップ');
    assert.strictEqual(g.q('R.players[0].passFuriten'), false);
    assert.strictEqual(g.q('isFuriten(0)'), false);
  });
  assert.deepStrictEqual(g.errors, []);
});
