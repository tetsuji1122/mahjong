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

/** 13枚の数え上げ配列から待ち牌を求める */
function waitsOfCounts(cnt) {
  const res = [];
  for (let t = 0; t < 34; t++) {
    if (cnt[t] >= 4) continue;
    cnt[t]++;
    if (isAgariShape(cnt)) res.push(t);
    cnt[t]--;
  }
  return res;
}
const waitsOf = hand => waitsOfCounts(toCounts(hand));

/** フリテンか（自分の河に待ち牌がある／見逃し後） */
function isFuriten(i) {
  const p = R.players[i];
  if (p.passFuriten) return true;
  return waitsOf(p.hand).some(t => p.river.some(r => r.t === t));
}

/** リーチ可能な打牌（切ってテンパイになる牌）の集合。ツモ牌込み14枚から1枚切る */
function riichiCandidates(i) {
  const p = R.players[i];
  const all = p.hand.concat([p.drawn]);
  const cnt = toCounts(all);
  const set = new Set();
  for (let t = 0; t < 34; t++) {
    if (cnt[t] === 0 || set.has(t)) continue;
    cnt[t]--;
    if (waitsOfCounts(cnt).length > 0) set.add(t);
    cnt[t]++;
  }
  return set;
}
