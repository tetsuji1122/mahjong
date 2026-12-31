'use strict';
/* jsdom テスト共通ヘルパ。index.html を実際に読み込み、タイマーを手動で進める。
 * MAHJONG_ROOT 環境変数で別のチェックアウト（例：改修前のコミット）を対象にできる */
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = process.env.MAHJONG_ROOT || path.resolve(__dirname, '..');

/** 牌の表記 '123m456p789s1234567z' → 牌コードの配列（m=萬 p=筒 s=索 z=字牌:東南西北白發中） */
function T(str) {
  const out = [];
  let nums = [];
  for (const ch of str.replace(/\s+/g, '')) {
    if (/[1-9]/.test(ch)) { nums.push(Number(ch)); continue; }
    const base = { m: 0, p: 9, s: 18, z: 27 }[ch];
    if (base === undefined) throw new Error('bad tile notation: ' + str);
    nums.forEach(n => out.push(base + n - 1));
    nums = [];
  }
  if (nums.length) throw new Error('missing suit: ' + str);
  return out;
}

/** 何も起きない（鳴き・ロンの対象にならない）手牌 13枚 */
const JUNK = T('147m 258p 369s 1234z');

class Game {
  constructor(win, queue, errors) {
    this.win = win; this.queue = queue; this.errors = errors;
  }

  /** ページ内で式を評価する */
  ev(code) { return this.win.eval(code); }
  /** ページ内の式を評価し、JSON経由で（別realmのオブジェクトを避けて）受け取る */
  q(expr) { const s = this.win.eval('JSON.stringify(' + expr + ')'); return s === undefined ? undefined : JSON.parse(s); }

  /** いま予約されているタイマーを1世代だけ実行する */
  step() {
    const fns = this.queue.splice(0);
    fns.forEach(f => f());
    return fns.length;
  }
  /** 人間の操作待ち・局終了になるまでタイマーを進める */
  run(max = 500) {
    for (let k = 0; k < max && this.queue.length; k++) {
      if (this.waiting()) return;
      this.step();
    }
  }
  waiting() { return this.ev('R.over') || ['myDiscard', 'myRon', 'myCall', 'myChi'].includes(this.ev('R.phase')); }

  /** 局を決め打ちで作る。cfg: dealer, wind, dora(表示牌), hands{i:[牌]}, drawn{i:牌}, turn, riichi[i],
   *  river{i:[牌]}, melds{i:[副露]}, scores, wall */
  setup(cfg) {
    this.win.__cfg = Object.assign({ hands: {}, drawn: {}, river: {}, melds: {}, riichi: [] }, cfg);
    this.win.__junk = JUNK;
    this.win.eval(`(function () {
      const c = window.__cfg;
      G.dealer = c.dealer || 0; G.windIdx = c.wind || 0; G.kyokuNum = c.kyoku || 0; G.pot = c.pot || 0;
      G.honba = c.honba || 0; G.winds = c.winds || 1; G.log = [];
      G.scores = c.scores ? c.scores.slice() : [25000, 25000, 25000, 25000];
      startRound();
      R.dora = [c.dora !== undefined ? c.dora : 31];
      R.ura = [c.ura !== undefined ? c.ura : 31];
      R.firstGo = !!c.firstGo;                 // 既定は第一巡ではない
      R.wall = c.wall ? c.wall.slice() : new Array(40).fill(33);
      R.players.forEach((p, i) => {
        p.hand = (c.hands[i] || window.__junk).slice();
        sortHand(p.hand);
        p.drawn = c.drawn[i] !== undefined ? c.drawn[i] : null;
        p.river = (c.river[i] || []).map(t => ({ t, riichi: false }));
        if (c.melds[i]) p.melds = c.melds[i].map(m => Object.assign({}, m));
        p.riichi = c.riichi.includes(i);
        p.passFuriten = false;
      });
      R.turn = c.turn !== undefined ? c.turn : 0;
      R.phase = 'busy'; R.last = null;
      render();
    })()`);
    this.queue.length = 0;   // startRound が予約したタイマーは捨てる
  }

  buttons() { return Array.from(this.win.document.querySelectorAll('#actions button')); }
  buttonTexts() { return this.buttons().map(b => b.textContent); }
  /** 操作ボタンを文言で押す（チーの選択肢は牌が入っているので index で） */
  click(text) {
    const b = this.buttons().find(x => x.textContent === text);
    if (!b) throw new Error('button not found: ' + text + ' in [' + this.buttonTexts().join(',') + ']');
    b.click();
  }
  clickIndex(k) { this.buttons()[k].click(); }
  /** 自分の手牌の k 枚目（ツモ牌を含む表示順）をタップする */
  tapHand(k) { this.win.document.querySelectorAll('#hand > .tile')[k].click(); }
  handTiles() { return Array.from(this.win.document.querySelectorAll('#hand > .tile')); }
}

/** localStorage の代わり（複数のページで共有すると、開き直しを再現できる） */
function fakeStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } };
}

/** ページを開く。opts.storage で保存先を渡せる。opts.menu が真なら開始画面のまま、既定では東風戦を始める */
async function load(opts = {}) {
  const errors = [];
  const queue = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String((e && e.stack) || e)));
  vc.on('error', (...a) => errors.push(a.join(' ')));
  const dom = await JSDOM.fromFile(path.join(ROOT, 'index.html'), {
    runScripts: 'dangerously', resources: 'usable', virtualConsole: vc,
    beforeParse(win) {                       // タイマーは手動で進める（時間を待たない）
      win.setTimeout = fn => { queue.push(fn); return queue.length; };
      win.clearTimeout = () => {};
      if (opts.storage) Object.defineProperty(win, 'localStorage', { value: opts.storage, configurable: true });
    },
  });
  const win = dom.window;
  if (win.document.readyState !== 'complete') await new Promise(res => win.addEventListener('load', res));
  if (!opts.menu && win.eval('G === null')) win.eval('closeMenu(); newGame(1)');
  return new Game(win, queue, errors);
}

module.exports = { T, JUNK, load, fakeStorage, ROOT };
