'use strict';
/* ゲーム状態（G=ゲーム全体 / R=1局）と開始・配牌 */
/* ================================================================
 * ゲーム状態
 * ================================================================ */
const GAME_WINDS = 1;           // 何場まで遊ぶか（1=東風戦, 2=東南戦）
const START_SCORE = 25000;      // 配給原点
// 0=自分, 1=下家(画面右), 2=対面(画面上), 3=上家(画面左)。手番は 0→1→2→3 の順
const PLAYER_NAMES = ['あなた', 'CPU右', 'CPU上', 'CPU左'];

let G = null; // ゲーム全体（持ち点・局数・記録）
let R = null; // 現在の局（山・手牌・河・進行状況）

/** Fisher-Yates シャッフル */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 手牌を理牌（昇順ソート：萬→筒→索→字牌） */
const sortHand = h => h.sort((a, b) => a - b);

/** ドラ表示牌から実際のドラ牌を求める */
function doraFromIndicator(t) {
  if (t < 27) return Math.floor(t / 9) * 9 + ((t % 9) + 1) % 9; // 9の次は1
  if (t < 31) return 27 + ((t - 27) + 1) % 4;                    // 東→南→西→北→東
  return 31 + ((t - 31) + 1) % 3;                                // 白→發→中→白
}

/** 局に紐づくタイマー。局が変わっていたり終了していたら実行しない */
function later(fn, ms) {
  const id = R.id;
  setTimeout(() => { if (R && R.id === id && !R.over) fn(); }, ms);
}

/** 自風（0=東 1=南 2=西 3=北）。親が東 */
const seatWind = i => (i - G.dealer + 4) % 4;
/** 場風（0=東場 1=南場） */
const roundWind = () => G.windIdx;

/** 新しいゲームを開始 */
function newGame() {
  G = {
    scores: [START_SCORE, START_SCORE, START_SCORE, START_SCORE],
    windIdx: 0,   // 場（0=東場, 1=南場）
    kyokuNum: 0,  // 局（0=1局）
    dealer: 0,    // 親のプレイヤー番号
    pot: 0,       // リーチ棒の供託（点数）
    log: [],      // 局ごとの記録
  };
  R = null;
  startRound();
}

/** 1局を開始：山を作り、配牌する */
function startRound() {
  const wall = [];
  for (let t = 0; t < 34; t++) for (let k = 0; k < 4; k++) wall.push(t);
  shuffle(wall);
  const dead = wall.splice(0, 14); // 王牌14枚。dead[4] をドラ表示牌とする
  R = {
    id: (R ? R.id : 0) + 1,
    wall, dead,
    dora: [dead[4]],                 // ドラ表示牌
    startScores: G.scores.slice(),   // 局開始時の持ち点（増減計算用）
    players: [0, 1, 2, 3].map(() => ({
      hand: [],          // 手牌（ツモ牌を除く）
      drawn: null,       // ツモ牌
      river: [],         // 河 {t, riichi, called(鳴かれた牌)}
      melds: [],         // 副露 {type:'pon'|'chi', tiles:[表示順の3枚], calledIdx:横向きにする牌の位置, from, called}
      riichi: false,     // リーチ中か
      passFuriten: false // ロンを見逃した（同巡内／リーチ後フリテン）
    })),
    turn: G.dealer,
    phase: 'busy',       // busy / myDiscard / myRon / myCall / myChi / over
    last: null,          // 直前の捨て牌 {p, t}
    riichiMode: null,    // リーチ宣言中に切れる牌の集合
    riichiCand: null,    // リーチ可能な打牌候補
    canTsumo: false,
    ronCtx: null,
    callCtx: null,       // 自分が鳴ける場面 {from, t, pon, chi:[[a,b],..]}
    kuikae: null,        // 鳴いた直後の食い替え禁止 {p, tiles:Set}
    ronPassed: false,    // 直前の捨て牌に対するロンを自分が見送った（鳴きは発生しない）
    notice: null,        // CPUの鳴きの告知テキスト
    over: false,
  };
  // 配牌：1人ずつ13枚
  for (let k = 0; k < 13; k++) for (let i = 0; i < 4; i++) R.players[i].hand.push(R.wall.pop());
  R.players.forEach(p => sortHand(p.hand));
  $('modal').classList.remove('show');
  render();
  later(drawTile, 600);
}
