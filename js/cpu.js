'use strict';
/* CPUの思考 */
/* ================================================================
 * CPUの思考
 * 手の進み具合（シャンテン数・受け入れ枚数）で打牌を選び、他家のリーチにはオリも考える
 * ================================================================ */

/** 牌 t をどれだけ「手牌に必要か」点数化する（低いほど切りたい牌）。受け入れ枚数が近いときの判断に使う */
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

/** i から見えている牌の数（自分の手牌・全員の副露と河・ドラ表示牌） */
function visibleCounts(i) {
  const me = R.players[i];
  const c = toCounts(me.hand.concat(R.dora));
  if (me.drawn !== null) c[me.drawn]++;
  R.players.forEach(p => {
    p.melds.forEach(m => m.tiles.forEach(t => { c[t]++; }));
    p.river.forEach(r => { if (!r.called) c[r.t]++; });
  });
  return c;
}

/** sets（[[牌,牌,牌],..]）を必ず面子として使うときのシャンテン数。足りない牌は1枚につき1つ増える */
function shantenWith(cnt, nMelds, sets) {
  if (nMelds + sets.length > 4) return Infinity;
  const c = cnt.slice();
  let missing = 0;
  sets.forEach(s => s.forEach(t => { if (c[t] > 0) c[t]--; else missing++; }));
  return shantenRegular(c, nMelds + sets.length) + missing;
}

/** 鳴いた手のシャンテン数。役（役牌・タンヤオ・混一色・対々和・一気通貫・三色同順）が付く形だけを数える */
function openShanten(j, cnt, melds) {
  const n = melds.length;
  const used = meldCounts(melds);
  const only = f => (used.every((k, t) => k === 0 || f(t)) ? shantenRegular(cnt.map((k, t) => (f(t) ? k : 0)), n) : Infinity);
  const plain = shantenRegular(cnt, n);
  let best = plain + 10;                       // 役の見込みがない形
  for (let t = 27; t < 34; t++) {              // 役牌
    if (!isYakuhai(j, t)) continue;
    if (used[t] >= 3) return plain;
    if (cnt[t] >= 2) best = Math.min(best, shantenWith(cnt, n, [[t, t, t]]));
  }
  best = Math.min(best, only(t => !isYaochu(t)));
  for (let s = 0; s < 3; s++) best = Math.min(best, only(t => isHonor(t) || suitOf(t) === s));
  if (melds.every(m => m.type !== 'chi')) {    // 対々和
    const kou = Math.min(4, n + cnt.filter(k => k >= 3).length), pairs = cnt.filter(k => k === 2).length;
    const t = Math.min(pairs, 4 - kou);
    best = Math.min(best, 8 - 2 * kou - t - (pairs > t ? 1 : 0));
  }
  const chis = melds.filter(m => m.type === 'chi').map(m => Math.min.apply(null, m.tiles));
  const routes = [0, 9, 18].map(b => [b, b + 3, b + 6]);
  for (let k = 0; k <= 6; k++) routes.push([k, k + 9, k + 18]);
  routes.forEach(r => {                        // 一気通貫・三色同順
    const need = r.filter(t => !chis.includes(t)).map(t => [t, t + 1, t + 2]);
    best = Math.min(best, shantenWith(cnt, n, need));
  });
  return best;
}

/** CPU j の手のシャンテン数（門前なら普通に、鳴いていれば役が付く形で数える） */
function handShanten(j, cnt, melds) {
  return isClosed({ melds }) ? shanten(cnt, melds.length) : openShanten(j, cnt, melds);
}

/** 受け入れ枚数：シャンテン数が sh より減る牌の、見えていない枚数の合計 */
function ukeire(j, cnt, melds, sh, seen) {
  let n = 0;
  for (let t = 0; t < 34; t++) {
    if (seen[t] >= 4) continue;
    cnt[t]++;
    if (handShanten(j, cnt, melds) < sh) n += 4 - seen[t];
    cnt[t]--;
  }
  return n;
}

/** リーチ者 q に対する牌 t の危険度（0=現物。スジ・字牌は低く、無スジの真ん中ほど高い） */
function dangerOf(t, q, seen) {
  const safe = u => q.passed.includes(u) || q.river.some(r => r.t === u);
  if (safe(t)) return 0;
  if (isHonor(t)) return Math.max(1, 5 - seen[t]);
  const n = numOf(t);
  const open = (n >= 3 && !safe(t - 3) ? 1 : 0) + (n <= 5 && !safe(t + 3) ? 1 : 0); // 両面で当たる筋の数
  return [2, 6, 10][open] + (n === 0 || n === 8 ? 0 : 1);
}

const FOLD_DANGER = 7;                         // 一向聴でも、これ以上危険な牌なら切らずにオリる

/** CPUが切る牌を決める。戻り値は 'drawn' または手牌index。
 *  シャンテン数→受け入れ枚数の順で選ぶ。他家のリーチには、二向聴以上か危険牌を切る一向聴ならオリる。
 *  allowed を渡すと、その牌の中からだけ選ぶ（リーチ時用） */
function cpuChoose(i, allowed) {
  const p = R.players[i];
  if (p.riichi) return 'drawn';                // リーチ後はツモ切り
  const cnt = toCounts(p.drawn === null ? p.hand : p.hand.concat([p.drawn])); // 鳴いた直後はツモ牌なし
  const doras = R.dora.map(doraFromIndicator), seen = visibleCounts(i);
  const threats = R.players.filter((q, j) => j !== i && q.riichi);
  const cands = [];
  for (let t = 0; t < 34; t++) {
    if (cnt[t] === 0 || (allowed && !allowed.has(t)) || isKuikae(i, t)) continue;
    const keep = keepScore(t, cnt, doras);
    cnt[t]--;
    cands.push({ t, keep, sh: handShanten(i, cnt, p.melds), danger: threats.reduce((s, q) => s + dangerOf(t, q, seen), 0) });
    cnt[t]++;
  }
  const sh = Math.min.apply(null, cands.map(c => c.sh));
  let best = null;
  cands.filter(c => c.sh === sh).forEach(c => {
    cnt[c.t]--;
    c.score = ukeire(i, cnt, p.melds, sh, seen) - c.keep * 0.2 - c.danger * 0.3;
    cnt[c.t]++;
    if (!best || c.score > best.score) best = c;
  });
  if (threats.length > 0 && (sh >= 2 || (sh === 1 && best.danger >= FOLD_DANGER))) {
    best = cands.reduce((a, c) => (c.danger - a.danger || c.sh - a.sh || c.keep - a.keep) < 0 ? c : a); // オリ：最も安全な牌
  }
  return best.t === p.drawn ? 'drawn' : p.hand.indexOf(best.t);
}

/** which を切ったあとの待ちが、フリテンでなく山に残っている可能性があるか */
function hasLiveWait(i, which) {
  const p = R.players[i], hand = p.hand.concat([p.drawn]);
  const cut = hand.splice(which === 'drawn' ? hand.length - 1 : which, 1)[0];
  const waits = waitsOf(hand, p.melds), seen = visibleCounts(i);
  return waits.some(t => seen[t] < 4) && !waits.some(t => t === cut || p.river.some(r => r.t === t));
}

/** CPUの手番（鳴いた直後はツモらずに切るだけ） */
function cpuTurn() {
  const i = R.turn;
  const p = R.players[i];
  if (p.drawn === null) { discard(i, cpuChoose(i), false); return; }
  // ツモアガリできるなら必ずアガる
  const res = evaluate(i, p.drawn, true);
  if (res) { win(i, res, true, null, p.drawn); return; }
  if (canKyushu(i) && shantenKokushi(toCounts(p.hand.concat([p.drawn]))) > 2) { abortRound('九種九牌'); return; }
  const kan = selfKans(i).find(t => cpuWantsKan(i, t));
  if (kan !== undefined) {
    R.notice = PLAYER_NAMES[i] + 'がカン';
    render();
    later(() => doSelfKan(i, kan), 500);
    return;
  }
  // テンパイを取れて、待ちが生きていればリーチ（門前のみ・リーチ棒1000点・山4枚以上）
  if (!p.riichi && isClosed(p) && G.scores[i] >= 1000 && R.wall.length >= 4) {
    const cand = riichiCandidates(i);
    const which = cand.size > 0 ? cpuChoose(i, cand) : null;
    if (which !== null && hasLiveWait(i, which)) { discard(i, which, true); return; }
  }
  discard(i, cpuChoose(i), false);
}

/* ================================================================
 * CPUの鳴き（基準は簡単）
 *  ・役牌（白・發・中・場風・自風）はポンする
 *  ・それ以外は、鳴くことでシャンテン数が減る（テンパイになるを含む）ときだけ。
 *    鳴いた後のシャンテン数は役が付く形で数えるので、役の見込みがない鳴きはしない
 *  ・他家がリーチしているときは、鳴いてテンパイになる場合だけ
 *  ・大明槓はしない。暗槓・加槓はシャンテン数が増えず、他家のリーチがないときだけ
 *  ・リーチ中のプレイヤーは鳴かない（canPon / chiCombos で弾かれる）
 * ================================================================ */

/** 鳴いた後に1枚切って得られる最小のシャンテン数（食い替え禁止の牌は切らない） */
function shantenAfterCall(j, used, t, combo) {
  const p = R.players[j];
  const melds = p.melds.concat([{ type: combo ? 'chi' : 'pon', tiles: [t].concat(used) }]);
  const cnt = toCounts(p.hand);
  used.forEach(u => { cnt[u]--; });
  const forbidden = kuikaeTiles(t, combo);
  let best = Infinity;
  for (let u = 0; u < 34; u++) {
    if (cnt[u] === 0 || forbidden.has(u)) continue;
    cnt[u]--;
    best = Math.min(best, handShanten(j, cnt, melds));
    cnt[u]++;
  }
  return best;
}

/** CPU i が t を暗槓・加槓するか（できることは selfKans で確認済み） */
function cpuWantsKan(i, t) {
  const p = R.players[i];
  if (p.riichi) return true;                   // リーチ後にできるのは待ちが変わらない暗槓だけ
  if (R.players.some(q => q.riichi)) return false;
  const cnt = toCounts(p.hand.concat([p.drawn]));
  const before = handShanten(i, cnt, p.melds);
  const ankan = cnt[t] === 4;
  cnt[t] = 0;
  const melds = ankan ? p.melds.concat([{ type: 'ankan', tiles: [t, t, t, t] }]) : p.melds;
  return handShanten(i, cnt, melds) <= before;
}

/** t が j にとって役牌（白・發・中・場風・自風）か */
function isYakuhai(j, t) {
  return t >= 31 || t === 27 + roundWind() || t === 27 + seatWind(j);
}

/** CPU j が t をポンするか（ポンできることは canPon で確認済み） */
function cpuWantsPon(j, t) {
  const p = R.players[j];
  const after = shantenAfterCall(j, [t, t], t, null);
  if (R.players.some(q => q.riichi)) return after === 0 && handShanten(j, toCounts(p.hand), p.melds) > 0;
  return isYakuhai(j, t) || after < handShanten(j, toCounts(p.hand), p.melds);
}

/** CPU j がチーする組み合わせ（しないなら null）。シャンテン数が最も減る組み合わせを選ぶ */
function cpuChiChoice(j, t, from) {
  const combos = chiCombos(from, j, t);
  if (combos.length === 0) return null;
  const p = R.players[j];
  let best = handShanten(j, toCounts(p.hand), p.melds), pick = null;
  if (R.players.some(q => q.riichi)) best = Math.min(best, 1);  // リーチ者がいればテンパイになる鳴きだけ
  combos.forEach(c => {
    const s = shantenAfterCall(j, c, t, c);
    if (s < best) { best = s; pick = c; }
  });
  return pick;
}
