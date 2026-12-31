'use strict';
/* CPUの思考 */
/* ================================================================
 * CPUの思考（簡易）
 * 孤立した牌（前後に近い牌・同じ牌がないもの）から切る
 * ================================================================ */

/** 牌 t をどれだけ「手牌に必要か」点数化する（低いほど切りたい牌） */
function keepScore(t, cnt, doras) {
  let s = 0;
  s += (cnt[t] - 1) * 4;                       // 対子・刻子は残す
  if (!isHonor(t)) {
    const n = numOf(t);
    if (n >= 1) s += cnt[t - 1] * 3;           // 隣り合う牌（同じ色のみ）
    if (n <= 7) s += cnt[t + 1] * 3;
    if (n >= 2) s += cnt[t - 2] * 2;           // 1つ飛ばしの牌
    if (n <= 6) s += cnt[t + 2] * 2;
    s += (n >= 2 && n <= 6) ? 1 : (n === 1 || n === 7) ? 0.5 : 0; // 真ん中寄りを少し優遇
  }
  if (doras.includes(t)) s += 1.5;             // ドラは少し残す
  return s;
}

/** CPUが切る牌を決める。戻り値は 'drawn' または手牌index。
 *  allowed を渡すと、その牌の中からだけ選ぶ（リーチ時用） */
function cpuChoose(i, allowed) {
  const p = R.players[i];
  if (p.riichi) return 'drawn';                // リーチ後はツモ切り
  const all = p.hand.concat([p.drawn]);
  const cnt = toCounts(all);
  const doras = R.dora.map(doraFromIndicator);
  let best = Infinity, cands = [];
  for (let k = 0; k < all.length; k++) {
    if (allowed && !allowed.has(all[k])) continue;
    const sc = keepScore(all[k], cnt, doras) + Math.random() * 0.3; // 少し揺らぎを入れる
    if (sc < best - 1e-9) { best = sc; cands = [k]; }
    else if (Math.abs(sc - best) < 1e-9) cands.push(k);
  }
  const k = cands[0];
  return k === all.length - 1 ? 'drawn' : k;   // 末尾がツモ牌
}

/** CPUの手番 */
function cpuTurn() {
  const i = R.turn;
  const p = R.players[i];
  // ツモアガリできるなら必ずアガる
  const res = evaluate(i, p.drawn, true);
  if (res) { win(i, res, true, null, p.drawn); return; }
  // テンパイを取れるなら必ずリーチ（リーチ棒1000点・山4枚以上）
  if (!p.riichi && G.scores[i] >= 1000 && R.wall.length >= 4) {
    const cand = riichiCandidates(i);
    if (cand.size > 0) { discard(i, cpuChoose(i, cand), true); return; }
  }
  discard(i, cpuChoose(i), false);
}
