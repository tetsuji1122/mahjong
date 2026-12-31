'use strict';
/* 局の進行（連荘・本場・テンパイ料・終了条件・最終ポイント・対局の選択）のテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start, PINFU } = require('./naki-common');

const P = s => T(s)[0];
const click = (g, id) => g.win.document.getElementById(id).click();
const state = g => g.q('[G.windIdx, G.kyokuNum, G.dealer, G.honba]');
const draw = (g, cfg) => { g.setup(Object.assign({ wall: [] }, cfg)); g.ev('drawTile()'); };

test('本場', async (t) => {
  const g = await load();
  await t.test('ロンは1本場300点、供託も受け取る', () => {
    start(g, { hands: { 2: PINFU }, honba: 2, pot: 1000 }, 0, P('5p'));   // 子の2000点
    assert.deepStrictEqual(g.q('G.scores'), [22400, 25000, 28600, 25000]);
    assert.strictEqual(g.q('G.pot'), 0);
  });
  await t.test('ツモは1本場につき100点ずつ', () => {
    g.setup({ dealer: 1, honba: 1, hands: { 0: PINFU }, drawn: { 0: P('5p') } });
    g.ev('humanTurn()');
    g.click('ツモ');                                                      // 700/1300
    assert.deepStrictEqual(g.q('G.scores'), [28000, 23600, 24200, 24200]);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('流局のテンパイ料', async (t) => {
  const g = await load();
  const cases = [
    [[], [0, 0, 0, 0]],
    [[0], [3000, -1000, -1000, -1000]],
    [[0, 2], [1500, -1500, 1500, -1500]],
    [[0, 1, 2], [1000, 1000, 1000, -3000]],
    [[0, 1, 2, 3], [0, 0, 0, 0]],
  ];
  for (const [who, gain] of cases) {
    await t.test(`${who.length}人テンパイ`, () => {
      draw(g, { hands: Object.fromEntries(who.map(i => [i, PINFU])) });
      assert.deepStrictEqual(g.q('G.log[0].gain'), gain);
      assert.strictEqual(g.win.document.querySelectorAll('[id^=resTenpai]').length, who.length);
    });
  }
  assert.deepStrictEqual(g.errors, []);
});

test('連荘と親の交代', async (t) => {
  const g = await load();
  await t.test('親のアガリは連荘して本場が増える', () => {
    start(g, { dealer: 2, kyoku: 2, hands: { 2: PINFU } }, 0, P('5p'));
    click(g, 'btnNext');
    assert.deepStrictEqual(state(g), [0, 2, 2, 1]);
  });
  await t.test('子のアガリは親が交代し、本場は0に戻る', () => {
    start(g, { dealer: 1, kyoku: 1, honba: 3, hands: { 2: PINFU } }, 0, P('5p'));
    click(g, 'btnNext');
    assert.deepStrictEqual(state(g), [0, 2, 2, 0]);
  });
  await t.test('流局：親テンパイは連荘、親ノーテンは交代。どちらも本場が増える', () => {
    draw(g, { dealer: 0, honba: 1, hands: { 0: PINFU } });
    click(g, 'btnNext');
    assert.deepStrictEqual(state(g), [0, 0, 0, 2]);
    draw(g, { dealer: 0, honba: 1, hands: { 1: PINFU } });
    click(g, 'btnNext');
    assert.deepStrictEqual(state(g), [0, 1, 1, 2]);
  });
  await t.test('東南戦は東4局の次が南1局', () => {
    draw(g, { dealer: 3, kyoku: 3, winds: 2 });
    click(g, 'btnNext');
    assert.deepStrictEqual(state(g), [1, 0, 0, 1]);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('ゲームの終了', async (t) => {
  const g = await load();
  const next = () => g.win.document.getElementById('btnNext').textContent;
  const LAST = { dealer: 3, kyoku: 3 };

  await t.test('最終局が終わると終了', () => {
    draw(g, LAST);
    assert.strictEqual(next(), '結果を見る');
  });
  await t.test('最終局の親の連荘は、1位なら終了、そうでなければ続行', () => {
    draw(g, Object.assign({ hands: { 3: PINFU } }, LAST));                // 28000点で1位
    assert.strictEqual(next(), '結果を見る');
    draw(g, Object.assign({ hands: { 3: PINFU }, scores: [40000, 20000, 20000, 20000] }, LAST));
    assert.strictEqual(next(), '次の局へ');
  });
  await t.test('0点未満は終了、ちょうど0点は続行', () => {
    draw(g, { hands: { 0: PINFU }, scores: [49100, 900, 25000, 25000] });
    assert.strictEqual(next(), '結果を見る');
    draw(g, { hands: { 0: PINFU }, scores: [49000, 1000, 25000, 25000] });
    assert.strictEqual(next(), '次の局へ');
  });
  await t.test('最終ポイント：30000点返し・ウマ10-20・オカは1位', () => {
    g.setup({ scores: [40000, 30000, 20000, 10000] });
    assert.deepStrictEqual(g.q('finalPoints(ranking())'), [50, 10, -20, -40]);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('対局の途中で東南戦を始められ、前の対局のタイマーは動かない', async () => {
  const g = await load();                                                 // 最初の対局のツモが予約済み
  click(g, 'btnLog');
  click(g, 'btnSouth');
  assert.strictEqual(g.q('G.winds'), 2);
  assert.ok(!g.win.document.getElementById('logModal').classList.contains('show'));
  g.step();
  assert.strictEqual(g.q('R.wall.length'), 69);                           // ツモは1回だけ
  assert.deepStrictEqual(g.errors, []);
});
