'use strict';
/* 開始画面・設定・保存と再開・発声のテスト */
const test = require('node:test');
const assert = require('node:assert');
const { T, load, fakeStorage } = require('./helper');
const { start, PINFU, MY_PAIR } = require('./naki-common');

const SAVE = 'mahjong.save.v1';
const P = s => T(s)[0];
const el = (g, id) => g.win.document.getElementById(id);
const shown = (g, id) => el(g, id).classList.contains('show');
const open = storage => load({ storage, menu: true });

test('開始画面', async () => {
  const g = await open(fakeStorage());
  assert.ok(shown(g, 'menuModal'));
  assert.strictEqual(g.q('G'), null);                                    // 選ぶまで対局は始まらない
  assert.strictEqual(el(g, 'btnResume'), null);
  el(g, 'btnSouth').click();
  assert.ok(!shown(g, 'menuModal'));
  assert.strictEqual(g.q('G.winds'), 2);
  assert.deepStrictEqual(g.errors, []);
});

test('保存と再開', async (t) => {
  /** g を保存した状態から別のページで再開する。再開直後の保存内容が元と同じことも確かめる */
  const reopen = async (storage) => {
    const before = storage.getItem(SAVE);
    assert.ok(before);
    const g = await open(storage);
    el(g, 'btnResume').click();
    assert.strictEqual(storage.getItem(SAVE), before);
    return g;
  };

  await t.test('リーチできる手番から再開し、そのままリーチできる', async () => {
    const storage = fakeStorage();
    const a = await load({ storage });
    a.setup({ dealer: 1, turn: 0, hands: { 0: PINFU }, drawn: { 0: P('4z') } });
    a.ev('humanTurn()');
    const g = await reopen(storage);
    g.click('リーチ');
    g.tapHand(13);
    assert.strictEqual(g.q('R.players[0].riichi'), true);
    assert.deepStrictEqual(g.errors, []);
  });

  await t.test('鳴きの選択と、鳴いた直後の食い替え禁止も復元する', async () => {
    const storage = fakeStorage();
    const a = await load({ storage });
    start(a, { hands: { 0: MY_PAIR } }, 1, P('5p'));
    const b = await reopen(storage);
    b.click('ポン');
    const g = await reopen(storage);
    assert.strictEqual(g.q(`isKuikae(0, ${P('5p')})`), true);
    g.tapHand(0);
    g.step();
    assert.strictEqual(g.q('R.turn'), 1);
    assert.deepStrictEqual(g.errors, []);
  });

  await t.test('局の終了後は結果画面から再開し、点数は二重に動かない', async () => {
    const storage = fakeStorage();
    const a = await load({ storage });
    start(a, { hands: { 2: PINFU } }, 0, P('5p'));
    const scores = a.q('G.scores');
    const g = await reopen(storage);
    assert.ok(shown(g, 'modal'));
    assert.deepStrictEqual(g.q('G.scores'), scores);
    el(g, 'btnNext').click();
    assert.strictEqual(g.q('R.over'), false);
    assert.deepStrictEqual(g.errors, []);
  });

  await t.test('ゲームが終わると保存は消える。壊れた保存は無視する', async () => {
    const storage = fakeStorage();
    const a = await load({ storage });
    a.ev('ryukyoku(); showFinal()');
    assert.strictEqual(storage.getItem(SAVE), null);
    storage.setItem(SAVE, '{"G":{');
    const g = await open(storage);
    assert.strictEqual(el(g, 'btnResume'), null);
    assert.deepStrictEqual(g.errors, []);
  });
});

test('設定は保存され、次に開いたときも使われる', async () => {
  const storage = fakeStorage();
  const a = await open(storage);
  a.win.document.querySelector('[data-value=fast]').click();
  a.win.document.querySelector('[data-value=off]').click();
  const g = await open(storage);
  assert.deepStrictEqual(g.q('settings'), { speed: 'fast', sound: 'off' });
  assert.ok(g.win.document.querySelector('[data-value=fast]').classList.contains('on'));
  assert.deepStrictEqual(g.errors, []);
});

test('発声を席の前に表示する', async () => {
  const g = await load();
  start(g, { hands: { 2: PINFU } }, 0, P('5p'));
  assert.strictEqual(el(g, 'callout').textContent, 'ロン');
  assert.ok(el(g, 'callout').classList.contains('p2'));
  g.setup({ dealer: 1, turn: 0, hands: { 0: PINFU }, drawn: { 0: P('4z') } });
  g.ev("discard(0, 'drawn', true)");
  assert.strictEqual(el(g, 'callout').textContent, 'リーチ');
  assert.deepStrictEqual(g.errors, []);
});
