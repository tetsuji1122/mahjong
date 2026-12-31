'use strict';
/* 既存機能のテスト（役・点数）。鳴きの導入前後で挙動が変わっていないことの確認用。
 * 改修前のコミットでも通る（MAHJONG_ROOT で別のチェックアウトを指定可能） */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');

const ev = (g, i, tile, tsumo) => g.q(`evaluate(${i}, ${tile}, ${tsumo})`);
const names = r => r.yaku.map(y => y.name);
const PINFU = T('234m 456m 34p 678s 55s');   // 2p・5p待ちのピンフ形

test('役・点数', async (t) => {
  const g = await load();

  await t.test('タンヤオ＋ピンフ（子のロン）は2翻30符 2000点', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU } });
    const r = ev(g, 0, T('5p')[0], false);
    assert.deepStrictEqual(names(r), ['タンヤオ', 'ピンフ']);
    assert.strictEqual(r.han, 2); assert.strictEqual(r.fu, 30); assert.strictEqual(r.total, 2000);
  });

  await t.test('親のロンは2900点', () => {
    g.setup({ dealer: 0, hands: { 0: PINFU } });
    assert.strictEqual(ev(g, 0, T('5p')[0], false).total, 2900);
  });

  await t.test('ピンフのツモは20符（門前清自摸和が付いて3翻、子：700/1300）', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU } });
    const r = ev(g, 0, T('5p')[0], true);
    assert.strictEqual(r.fu, 20); assert.strictEqual(r.fromDealer, 1300); assert.strictEqual(r.fromChild, 700);
    assert.strictEqual(r.total, 2700);
  });

  await t.test('門前ロンの10符が付く（嵌張待ちは40符）', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 567m 678s 88s 35p') } });
    const r = ev(g, 0, T('4p')[0], false);
    assert.deepStrictEqual(names(r), ['タンヤオ']);
    assert.strictEqual(r.fu, 40); assert.strictEqual(r.total, 1300);
  });

  await t.test('役牌（白の暗刻）は1翻', () => {
    g.setup({ dealer: 1, hands: { 0: T('234m 456p 678s 555z 5s') } });
    const r = ev(g, 0, T('5s')[0], false);
    assert.deepStrictEqual(names(r), ['白']);
    assert.strictEqual(r.han, 1); assert.strictEqual(r.fu, 40); assert.strictEqual(r.total, 1300);
  });

  await t.test('場風・自風', () => {
    g.setup({ dealer: 0, hands: { 0: T('234m 456p 678s 111z 5s') } });   // 自分=東家・東場：ダブ東
    assert.deepStrictEqual(names(ev(g, 0, T('5s')[0], false)), ['場風 東', '自風 東']);
  });

  await t.test('七対子は2翻25符 1600点', () => {
    g.setup({ dealer: 1, hands: { 0: T('1122m 3344p 5566s 7z') } });
    const r = ev(g, 0, T('7z')[0], false);
    assert.deepStrictEqual(names(r), ['七対子']);
    assert.strictEqual(r.fu, 25); assert.strictEqual(r.total, 1600);
  });

  await t.test('国士無双は役満（子のロン32000）', () => {
    g.setup({ dealer: 1, hands: { 0: T('19m 19p 19s 1234567z') } });
    const r = ev(g, 0, T('1m')[0], false);
    assert.strictEqual(r.yakuman, true); assert.strictEqual(r.total, 32000);
  });

  await t.test('ドラは翻数に加算される', () => {
    g.setup({ dealer: 1, dora: T('4p')[0], hands: { 0: PINFU } });   // ドラは5p
    const r = ev(g, 0, T('5p')[0], false);
    assert.strictEqual(r.han, 3);
    assert.ok(names(r).includes('ドラ'));
  });

  await t.test('役なし（ドラだけ）はアガれない', () => {
    g.setup({ dealer: 1, dora: T('1p')[0], hands: { 0: T('123m 456p 789s 13p 99m') } });   // ドラは2p
    assert.strictEqual(ev(g, 0, T('2p')[0], false), null);
  });

  await t.test('リーチ中はリーチ翻が付く', () => {
    g.setup({ dealer: 1, hands: { 0: PINFU }, riichi: [0] });
    assert.deepStrictEqual(names(ev(g, 0, T('5p')[0], false)), ['リーチ', 'タンヤオ', 'ピンフ']);
  });
  assert.deepStrictEqual(g.errors, []);
});
