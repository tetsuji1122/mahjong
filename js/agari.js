'use strict';
/* アガリ形の判定・待ち牌・フリテン・リーチ候補（役・点数は score.js） */
/* ================================================================
 * アガリ判定（形・待ち・フリテン）
 * ================================================================ */

/** 4面子1雀頭の分解をすべて列挙する。cnt は牌14枚分（3n+2枚）の数え上げ配列。
 *  戻り値：[{pair: 牌, melds: [{k:'s'(順子)|'k'(刻子), t: 先頭牌}]}] */
function decompose(cnt) {
  const out = [];
  const c = cnt.slice();
  // 先頭から面子を取り除いていく再帰
  function rec(melds, pair) {
    let i = 0;
    while (i < 34 && c[i] === 0) i++;
    if (i === 34) { out.push({ pair, melds: melds.slice() }); return; }
    if (c[i] >= 3) {                                  // 刻子として取る
      c[i] -= 3; melds.push({ k: 'k', t: i }); rec(melds, pair); melds.pop(); c[i] += 3;
    }
    if (i < 27 && numOf(i) <= 6 && c[i + 1] > 0 && c[i + 2] > 0) { // 順子として取る
      c[i]--; c[i + 1]--; c[i + 2]--;
      melds.push({ k: 's', t: i }); rec(melds, pair); melds.pop();
      c[i]++; c[i + 1]++; c[i + 2]++;
    }
  }
  for (let p = 0; p < 34; p++) {
    if (c[p] < 2) continue;
    c[p] -= 2;                                        // 雀頭候補
    rec([], p);
    c[p] += 2;
  }
  return out;
}

/** 七対子の形か（同じ牌4枚を2対子とは数えない） */
function isChiitoi(cnt) {
  let pairs = 0;
  for (let t = 0; t < 34; t++) { if (cnt[t] === 2) pairs++; else if (cnt[t] !== 0) return false; }
  return pairs === 7;
}

/** 国士無双の形か */
function isKokushi(cnt) {
  let sum = 0;
  for (const t of YAOCHU) { if (cnt[t] === 0) return false; sum += cnt[t]; }
  return sum === 14;
}

/** 14枚がアガリ形か（形のみ。役は問わない） */
function isAgariShape(cnt) {
  return isKokushi(cnt) || isChiitoi(cnt) || decompose(cnt).length > 0;
}

/** 門前か（暗槓は門前のまま） */
const isClosed = p => p.melds.every(m => m.type === 'ankan');

/** 副露（melds）で使われている牌の数え上げ配列(34) */
function meldCounts(melds) {
  const c = new Array(34).fill(0);
  melds.forEach(m => m.tiles.forEach(t => c[t]++));
  return c;
}

/** 手牌（副露を除く 3n+1 枚）の数え上げ配列から待ち牌を求める。
 *  used は副露で使われている牌の数（4枚使い切った牌は待ちに含めない） */
function waitsOfCounts(cnt, used) {
  const res = [];
  for (let t = 0; t < 34; t++) {
    if (cnt[t] + (used ? used[t] : 0) >= 4) continue;
    cnt[t]++;
    if (isAgariShape(cnt)) res.push(t);
    cnt[t]--;
  }
  return res;
}
const waitsOf = (hand, melds) => waitsOfCounts(toCounts(hand), melds && melds.length ? meldCounts(melds) : null);

/** フリテンか（自分の河に待ち牌がある／見逃し後）。河は鳴かれた牌も含む */
function isFuriten(i) {
  const p = R.players[i];
  if (p.passFuriten) return true;
  return waitsOf(p.hand, p.melds).some(t => p.river.some(r => r.t === t));
}

/** シャンテン数（-1=アガリ形, 0=テンパイ）。cnt は手牌（副露を除く）、nMelds は副露の数。
 *  七対子・国士無双は門前（nMelds=0）のときだけ数える */
function shanten(cnt, nMelds) {
  let best = shantenRegular(cnt, nMelds);
  if (nMelds === 0) best = Math.min(best, shantenChiitoi(cnt), shantenKokushi(cnt));
  return best;
}

const BLOCK_CACHE = new Map();         // 1色分の枚数 → 分け方の表（CPUが何度も計算するため）

/** 1色分（または字牌）の分け方の表。[雀頭の有無][面子数] = 最大のターツ数（作れなければ -1） */
function blockTable(c, isSuit) {
  const key = (isSuit ? 's' : 'h') + c.join('');
  const hit = BLOCK_CACHE.get(key);
  if (hit) return hit;
  const best = [[-1, -1, -1, -1, -1], [-1, -1, -1, -1, -1]];
  const take = (tiles, next) => {
    tiles.forEach(k => { c[k]--; });
    next();
    tiles.forEach(k => { c[k]++; });
  };
  function rec(i, m, t, pair) {                         // m=面子数 t=ターツ数
    while (i < c.length && c[i] === 0) i++;
    if (i === c.length) { best[pair][m] = Math.max(best[pair][m], t); return; }
    const has = k => isSuit && i + k < 9 && c[i + k] > 0;
    if (m < 4 && c[i] >= 3) take([i, i, i], () => rec(i, m + 1, t, pair));
    if (m < 4 && has(1) && has(2)) take([i, i + 1, i + 2], () => rec(i, m + 1, t, pair));
    if (c[i] >= 2) {
      if (!pair) take([i, i], () => rec(i, m, t, 1));   // 雀頭
      take([i, i], () => rec(i, m, t + 1, pair));       // 対子（ターツ）
    }
    if (has(1)) take([i, i + 1], () => rec(i, m, t + 1, pair)); // 両面・辺張
    if (has(2)) take([i, i + 2], () => rec(i, m, t + 1, pair)); // 嵌張
    rec(i + 1, m, t, pair);                             // この牌の残りは使わない
  }
  rec(0, 0, 0, 0);
  if (BLOCK_CACHE.size > 50000) BLOCK_CACHE.clear();
  BLOCK_CACHE.set(key, best);
  return best;
}

/** 4面子1雀頭形のシャンテン数（色ごとの表を組み合わせる） */
function shantenRegular(cnt, nMelds) {
  let dp = [[-1, -1, -1, -1, -1], [-1, -1, -1, -1, -1]];
  dp[0][nMelds] = 0;
  for (const from of [0, 9, 18, 27]) {
    const tb = blockTable(cnt.slice(from, from + 9), from < 27);
    const nx = [[-1, -1, -1, -1, -1], [-1, -1, -1, -1, -1]];
    for (let p = 0; p < 2; p++) for (let m = 0; m <= 4; m++) {
      if (dp[p][m] < 0) continue;
      for (let q = 0; p + q < 2; q++) for (let k = 0; m + k <= 4; k++) {
        if (tb[q][k] >= 0) nx[p + q][m + k] = Math.max(nx[p + q][m + k], dp[p][m] + tb[q][k]);
      }
    }
    dp = nx;
  }
  let best = 8;
  for (let p = 0; p < 2; p++) for (let m = 0; m <= 4; m++) {
    if (dp[p][m] >= 0) best = Math.min(best, 8 - 2 * m - Math.min(dp[p][m], 4 - m) - p); // 面子＋ターツは4まで
  }
  return best;
}

function shantenChiitoi(cnt) {
  let pairs = 0, kinds = 0;
  for (let t = 0; t < 34; t++) { if (cnt[t] > 0) kinds++; if (cnt[t] >= 2) pairs++; }
  return 6 - pairs + Math.max(0, 7 - kinds);
}

function shantenKokushi(cnt) {
  let kinds = 0, pair = 0;
  for (const t of YAOCHU) { if (cnt[t] > 0) kinds++; if (cnt[t] >= 2) pair = 1; }
  return 13 - kinds - pair;
}

/** リーチ可能な打牌（切ってテンパイになる牌）の集合。ツモ牌込み14枚から1枚切る。
 *  副露している（門前でない）場合は空 */
function riichiCandidates(i) {
  const p = R.players[i];
  if (!isClosed(p)) return new Set();
  const used = meldCounts(p.melds);
  const all = p.hand.concat([p.drawn]);
  const cnt = toCounts(all);
  const set = new Set();
  for (let t = 0; t < 34; t++) {
    if (cnt[t] === 0 || set.has(t)) continue;
    cnt[t]--;
    if (waitsOfCounts(cnt, used).length > 0) set.add(t);
    cnt[t]++;
  }
  return set;
}
