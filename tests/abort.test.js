'use strict';
/* 途中流局（九種九牌・四風連打・四家立直・四槓散了）のテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { PINFU } = require('./naki-common');

const P = s => T(s)[0];
const reason = g => g.q('G.log.length ? G.log[0].reason || null : null');

test('途中流局', async (t) => {
  const g = await load();
  const KYUSHU = { turn: 0, hands: { 0: T('19m 19p 19s 123z 2345p') }, drawn: { 0: P('4z') } };

  await t.test('九種九牌：最終局でも親はそのままで本場が増え、続行する', () => {
    g.setup(Object.assign({ dealer: 3, kyoku: 3, firstGo: true, scores: [20000, 20000, 20000, 40000] }, KYUSHU));
    g.ev('humanTurn()');
    g.click('九種九牌');
    assert.strictEqual(reason(g), '九種九牌');
    assert.deepStrictEqual(g.q('G.log[0].gain'), [0, 0, 0, 0]);
    g.win.document.getElementById('btnNext').click();
    assert.deepStrictEqual(g.q('[G.dealer, G.kyokuNum, G.honba]'), [3, 3, 1]);
  });

  await t.test('九種九牌は第一巡だけ', () => {
    g.setup(KYUSHU);
    g.ev('humanTurn()');
    assert.ok(!g.buttonTexts().includes('九種九牌'));
  });

  await t.test('CPUの九種九牌：国士無双に遠ければ流し、近ければ続ける', () => {
    const go = hand => {
      g.setup({ dealer: 1, turn: 1, firstGo: true, hands: { 1: T(hand) }, drawn: { 1: P('4z') } });
      g.ev('cpuTurn()');
      return reason(g);
    };
    assert.strictEqual(go('19m 19p 19s 123z 2345p'), '九種九牌');
    assert.strictEqual(go('19m 19p 19s 12355z 25p'), null);              // 么九牌11種＋対子
  });

  await t.test('四風連打：第一巡に4人が同じ風牌を切る', () => {
    const go = (river3, firstGo) => {
      g.setup({ dealer: 1, turn: 0, firstGo, river: { 1: T('1z'), 2: T('1z'), 3: T(river3) }, drawn: { 0: P('1z') } });
      g.ev("discard(0, 'drawn', false)");
      return reason(g);
    };
    assert.strictEqual(go('1z', true), '四風連打');
    assert.strictEqual(go('2z', true), null);
    assert.strictEqual(go('1z', false), null);
  });

  await t.test('四家立直：4人目の宣言牌がロンされなければ流局し、供託は残る', () => {
    g.setup({ dealer: 1, turn: 0, riichi: [1, 2, 3], hands: { 0: PINFU }, drawn: { 0: P('4z') } });
    g.ev("discard(0, 'drawn', true)");
    assert.strictEqual(reason(g), '四家立直');
    assert.strictEqual(g.q('G.pot'), 1000);
  });

  await t.test('四槓散了：2人以上で4回なら流局、1人で4回なら続行', () => {
    const kan = s => ({ type: 'ankan', tiles: T(s), calledIdx: -1, from: null, called: null });
    const all = [kan('1111m'), kan('2222p'), kan('3333s'), kan('5555z')];
    const go = melds => {
      g.setup({ dealer: 1, turn: 0, hands: { 0: T('9m') }, melds, drawn: { 0: P('6z') } });
      g.ev("R.kans = 4; discard(0, 'drawn', false)");
      return reason(g);
    };
    assert.strictEqual(go({ 0: all.slice(0, 3), 1: all.slice(3) }), '四槓散了');
    assert.strictEqual(go({ 0: all }), null);
  });
  assert.deepStrictEqual(g.errors, []);
});
