'use strict';
/* カン（暗槓・大明槓・加槓・槍槓・嶺上開花・符・役）のテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load } = require('./helper');
const { start, PINFU } = require('./naki-common');

const P = s => T(s)[0];
const ankan = s => ({ type: 'ankan', tiles: T(s), calledIdx: -1, from: null, called: null });
const minkan = s => ({ type: 'minkan', tiles: T(s), calledIdx: 0, from: 3, called: P(s) });
const pon = s => ({ type: 'pon', tiles: T(s), calledIdx: 2, from: 1, called: P(s) });
const ev = (g, tile, tsumo) => g.q(`evaluate(0, ${P(tile)}, ${!!tsumo})`);
const names = r => r.yaku.map(y => y.name).filter(n => !/ドラ$/.test(n)).sort();
const myTurn = (g, cfg) => { g.setup(Object.assign({ dealer: 1, turn: 0 }, cfg)); g.ev('humanTurn()'); };

test('カンの操作', async (t) => {
  const g = await load();

  await t.test('暗槓：嶺上牌をツモり、ドラが増え、山が1枚減る。門前のまま', () => {
    myTurn(g, { hands: { 0: T('1111m 234p 567s 99s 3z') }, drawn: { 0: P('5z') } });
    const rinshan = g.q('R.dead[0]');
    g.click('カン');
    assert.strictEqual(g.q('R.players[0].melds[0].type'), 'ankan');
    assert.strictEqual(g.q('R.players[0].hand.length'), 10);
    assert.strictEqual(g.q('R.players[0].drawn'), rinshan);
    assert.strictEqual(g.q('R.phase'), 'myDiscard');
    assert.deepStrictEqual(g.q('[R.dora.length, R.ura.length, R.wall.length, R.dead.length]'), [2, 2, 39, 14]);
    assert.strictEqual(g.q('isClosed(R.players[0])'), true);
    assert.strictEqual(g.win.document.querySelectorAll('#hand .meld .tile.back').length, 2);
  });

  await t.test('大明槓：3枚持っていれば選べ、嶺上牌をツモる', () => {
    start(g, { hands: { 0: T('555p 147m 369s 1234z') } }, 1, P('5p'));
    assert.deepStrictEqual(g.buttonTexts(), ['ポン', 'カン', 'スキップ']);
    g.click('カン');
    assert.deepStrictEqual(g.q('[R.players[0].melds[0].type, R.players[0].hand.length, R.turn]'), ['minkan', 10, 0]);
    assert.notStrictEqual(g.q('R.players[0].drawn'), null);
    assert.strictEqual(g.q('isClosed(R.players[0])'), false);
  });

  const KAKAN = { hands: { 0: T('147m 369s 1234z') }, melds: { 0: [pon('555p')] }, drawn: { 0: P('5p') } };
  await t.test('加槓：ポンが4枚になる', () => {
    myTurn(g, KAKAN);
    g.click('カン');
    assert.deepStrictEqual(g.q('[R.players[0].melds[0].type, R.players[0].melds[0].tiles.length, R.players[0].hand.length, R.kans]'), ['kakan', 4, 10, 1]);
  });

  await t.test('加槓した牌はロンできる（槍槓）。嶺上牌はツモらない', () => {
    myTurn(g, Object.assign({}, KAKAN, { hands: { 0: KAKAN.hands[0], 2: PINFU } }));
    g.click('カン');
    assert.strictEqual(g.q('G.log[0].winner'), 2);
    assert.ok(names(g.q('G.log[0].res')).includes('槍槓'));
    assert.strictEqual(g.q('R.kans'), 0);
  });

  await t.test('カンできない場面：山が無い・4回済み・鳴いた直後', () => {
    const cfg = { hands: { 0: T('1111m 234p 567s 99s 3z') }, drawn: { 0: P('5z') } };
    myTurn(g, Object.assign({ wall: [] }, cfg));
    assert.deepStrictEqual(g.q('selfKans(0)'), []);
    myTurn(g, cfg);
    assert.deepStrictEqual(g.q('selfKans(0)'), [P('1m')]);
    g.ev('R.kans = 4');
    assert.deepStrictEqual(g.q('selfKans(0)'), []);
    g.ev('R.kans = 0; R.players[0].drawn = null');
    assert.deepStrictEqual(g.q('selfKans(0)'), []);
  });

  await t.test('リーチ後は待ちと形が変わらない暗槓だけ', () => {
    myTurn(g, { riichi: [0], hands: { 0: T('111m 234p 567s 99s 78p') }, drawn: { 0: P('1m') } });
    assert.deepStrictEqual(g.q('R.kanCand'), [P('1m')]);
    myTurn(g, { riichi: [0], hands: { 0: T('3335m 234p 567s 999s') }, drawn: { 0: P('3m') } });   // 4萬待ちが消える
    assert.deepStrictEqual(g.q('R.kanCand'), []);
  });

  await t.test('CPUは暗槓し、嶺上牌をツモって1枚切る', () => {
    g.setup({ dealer: 1, turn: 2, hands: { 2: T('1111m 234p 55678s 3z') }, drawn: { 2: P('9p') } });
    g.ev('cpuTurn()');
    assert.match(g.q('R.notice'), /CPU上がカン/);
    g.step();
    assert.strictEqual(g.q('R.players[2].melds[0].type'), 'ankan');
    g.ev('R.players[2].drawn = 33');
    g.step();
    assert.strictEqual(g.q('R.players[2].river.length'), 1);
  });
  assert.deepStrictEqual(g.errors, []);
});

test('カンの符と役', async (t) => {
  const g = await load();
  const HAND = T('234m 678s 55p 34p');

  await t.test('符：么九の暗槓32符・中張の明槓8符', () => {
    g.setup({ dealer: 1, riichi: [0], hands: { 0: HAND }, melds: { 0: [ankan('9999s')] } });
    assert.strictEqual(ev(g, '2p').fu, 70);                               // 20＋10＋32＝62
    g.setup({ dealer: 1, hands: { 0: T('234m 678s 55p 35p') }, melds: { 0: [minkan('8888m')] } });
    assert.strictEqual(ev(g, '4p').fu, 30);                               // 20＋8＋2＝30
  });

  await t.test('嶺上開花', () => {
    myTurn(g, { hands: { 0: T('9999m 234m 678s 55p 3p') }, drawn: { 0: P('4p') } });
    g.ev(`R.dead[0] = ${P('5p')}`);
    g.click('カン');
    assert.deepStrictEqual(names(ev(g, '5p', true)), ['嶺上開花', '門前清自摸和'].sort());
    g.click('ツモ');
    assert.strictEqual(g.q('G.log[0].winner'), 0);
  });

  await t.test('三槓子・四槓子', () => {
    const kans = [minkan('2222m'), minkan('5555p'), minkan('8888s'), minkan('1111z')];
    g.setup({ dealer: 1, hands: { 0: T('34m 99p') }, melds: { 0: kans.slice(0, 3) } });
    assert.deepStrictEqual(names(ev(g, '5m')), ['三槓子']);
    g.setup({ dealer: 1, hands: { 0: T('9p') }, melds: { 0: kans } });
    assert.deepStrictEqual(names(ev(g, '9p')), ['四槓子']);
  });
  assert.deepStrictEqual(g.errors, []);
});
