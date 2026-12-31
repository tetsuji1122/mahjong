'use strict';
/* 鳴きテストの共通定義 */
const { T } = require('./helper');

const MY_PAIR = T('1479m 55p 369s 1234z');          // 5筒の対子を持つ 13枚
const SHANPON = T('234m 456m 678s 55p 77s');        // 5筒・7索待ち（5筒は対子でもある）
const PINFU = T('234m 456m 34p 678s 55s');          // 2筒・5筒待ち

/** from が tile をツモ切りする場面を作る（cfg は helper.setup の設定） */
function start(g, cfg, from, tile) {
  g.setup(Object.assign({ dealer: 1 }, cfg, { drawn: { [from]: tile }, turn: from }));
  g.ev(`discard(${from}, 'drawn', false)`);
}

/** 自分が「チー」を押し、手牌から使う2枚が combo（例：T('35p')）の組み合わせで鳴く。
 *  候補が複数なら選択画面でその組み合わせのボタンを押す */
function chiWith(g, combo) {
  g.click('チー');
  if (g.q('R.phase') === 'myChi') {
    const k = g.q('R.callCtx.chi').findIndex(c => c[0] === combo[0] && c[1] === combo[1]);
    if (k < 0) throw new Error('no such combo: ' + combo);
    g.clickIndex(k);
  }
}

module.exports = { start, chiWith, MY_PAIR, SHANPON, PINFU };
