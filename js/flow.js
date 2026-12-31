'use strict';
/* 局の進行（ツモ・打牌・ロン判定・手番、自分の操作） */
/** 手番のプレイヤーがツモる */
function drawTile() {
  if (R.wall.length === 0) { ryukyoku(); return; } // 山がなくなったら流局
  const i = R.turn, p = R.players[i];
  p.drawn = R.wall.pop();
  if (i === 0) {
    humanTurn();
  } else {
    R.phase = 'busy';
    render();
    later(cpuTurn, 700);
  }
}

/** 打牌処理。which は 'drawn'（ツモ切り）または手牌のindex */
function discard(i, which, riichi) {
  const p = R.players[i];
  let t;
  if (which === 'drawn') {
    t = p.drawn;
  } else {
    t = p.hand.splice(which, 1)[0];
    if (p.drawn !== null) p.hand.push(p.drawn); // ツモ牌を手牌に入れる（鳴いた直後はツモ牌なし）
  }
  p.drawn = null;
  sortHand(p.hand);
  if (!p.riichi) p.passFuriten = false; // 自分の打牌で一時フリテンは解消（リーチ後は永続）
  p.river.push({ t, riichi: !!riichi });
  if (riichi) { p.riichi = true; G.scores[i] -= 1000; G.pot += 1000; }
  R.last = { p: i, t };
  R.kuikae = null;        // 食い替え禁止は鳴いた直後の打牌だけ
  R.ronPassed = false;    // ロン見送りの記録は打牌ごとにリセット
  R.riichiMode = null;
  R.canTsumo = false;
  R.phase = 'busy';
  afterDiscard(i, t);
}

/** 打牌後の処理：他家のロン判定をしてから次の手番へ */
function afterDiscard(i, t) {
  render();
  checkRon(i, t, 1);
}

/** 打牌者 from の捨て牌 t に対するロンを、下家から順に（頭ハネ）判定する。
 *  off は判定を始める位置（from の何人目か） */
function checkRon(from, t, off) {
  for (let k = off; k <= 3; k++) {
    const j = (from + k) % 4;
    const res = evaluate(j, t, false);        // 役がなければ null（形が違っても null）
    if (!res || isFuriten(j)) continue;       // フリテンはロン不可
    if (j === 0) {                            // 自分：ロンするか選ばせる
      R.phase = 'myRon';
      R.ronCtx = { from, t, off: k + 1, res };
      render();
      return;
    }
    win(j, res, false, from, t);              // CPUは必ずロン
    return;
  }
  checkCall(from, t);                         // ロンが無ければ鳴きを判定
}

/* ================================================================
 * 鳴き（ポン・チー。カンなし）。優先順位：ロン＞ポン＞チー
 * ================================================================ */

/** 鳴いた直後に切れない牌（食い替え禁止）。combo=null ならポン。
 *  鳴いた牌と同じ牌、および順子の反対側の筋の牌（例：4筒を5-6筒でチー → 4筒と7筒）。
 *  嵌張（3-5筒で4筒）・辺張の外側など、筋が存在しない形は同じ牌だけ */
function kuikaeTiles(t, combo) {
  const s = new Set([t]);
  if (combo) {
    const n = numOf(t);
    if (combo[0] === t + 1 && combo[1] === t + 2 && n + 3 <= 8) s.add(t + 3); // t,t+1,t+2 でtが下端
    if (combo[0] === t - 2 && combo[1] === t - 1 && n - 3 >= 0) s.add(t - 3); // t-2,t-1,t でtが上端
  }
  return s;
}

/** 鳴いたあとに切れる牌が残るか（手牌から used の2枚を抜いた残りが全部禁止牌だと鳴けない） */
function hasDiscardAfterCall(p, used, forbidden) {
  const cnt = toCounts(p.hand);
  used.forEach(u => { cnt[u]--; });
  return cnt.some((n, u) => n > 0 && !forbidden.has(u));
}

/** プレイヤー j が t をポンできるか */
function canPon(j, t) {
  const p = R.players[j];
  if (p.riichi || toCounts(p.hand)[t] < 2) return false;
  return hasDiscardAfterCall(p, [t, t], kuikaeTiles(t, null));
}

/** プレイヤー j が（from の捨て牌）t をチーできる組み合わせ。手牌から使う2枚を小さい順に返す。
 *  上家（from の次の手番が j）の捨て牌だけ */
function chiCombos(from, j, t) {
  const p = R.players[j];
  if (p.riichi || isHonor(t) || (from + 1) % 4 !== j) return [];
  const n = numOf(t), cnt = toCounts(p.hand), res = [];
  if (n >= 2 && cnt[t - 2] > 0 && cnt[t - 1] > 0) res.push([t - 2, t - 1]);
  if (n >= 1 && n <= 7 && cnt[t - 1] > 0 && cnt[t + 1] > 0) res.push([t - 1, t + 1]);
  if (n <= 6 && cnt[t + 1] > 0 && cnt[t + 2] > 0) res.push([t + 1, t + 2]);
  return res.filter(c => hasDiscardAfterCall(p, c, kuikaeTiles(t, c)));
}

/** 捨て牌 t（from が捨てた）に対する鳴きを判定して進める。
 *  ロンを見送った場合・河底（山が空）では鳴きは発生しない */
function checkCall(from, t) {
  if (R.ronPassed || R.wall.length === 0) { nextTurn(); return; }
  let ponner = -1;                             // ポンできる人（同じ牌は4枚なので最大1人）
  for (let k = 1; k <= 3; k++) {
    const j = (from + k) % 4;
    if (canPon(j, t)) { ponner = j; break; }
  }
  // ポンはチーより優先。CPUがポンするなら自分のチーは発生しない
  if (ponner > 0 && cpuWantsPon(ponner, t)) { cpuCall(ponner, 'pon', from, t, null); return; }
  const myChi = chiCombos(from, 0, t);
  if (ponner === 0 || myChi.length > 0) {      // 自分が鳴ける：ポン・チー・スキップを選ばせる
    R.phase = 'myCall';
    R.callCtx = { from, t, pon: ponner === 0, chi: myChi };
    render();
    return;
  }
  cpuChiStep(from, t);
}

/** 自分が鳴けない／スキップした後：上家がCPUならチーを判定、そうでなければ次の手番 */
function cpuChiStep(from, t) {
  const j = (from + 1) % 4;
  if (j !== 0) {
    const combo = cpuChiChoice(j, t, from);
    if (combo) { cpuCall(j, 'chi', from, t, combo); return; }
  }
  nextTurn();
}

/** 自分が鳴きをスキップ（フリテンにはならない） */
function skipCall() {
  const c = R.callCtx;
  R.callCtx = null;
  R.phase = 'busy';
  cpuChiStep(c.from, c.t);
}

/** CPUの鳴き。少し間を置いてから実行する */
function cpuCall(j, type, from, t, combo) {
  R.phase = 'busy';
  R.notice = PLAYER_NAMES[j] + 'が' + (type === 'pon' ? 'ポン' : 'チー');
  render();
  later(() => doCall(j, type, from, t, combo), 500);
}

/** 鳴きの実行：副露を作り、鳴いた人の手番にして（ツモらずに）1枚切らせる。
 *  combo はチーで手牌から使う [a, b]（ポンは null） */
function doCall(j, type, from, t, combo) {
  const p = R.players[j];
  const used = type === 'pon' ? [t, t] : combo;
  used.forEach(u => { p.hand.splice(p.hand.indexOf(u), 1); });
  const src = R.players[from];
  src.river[src.river.length - 1].called = true;   // 河からは消す（フリテン判定では捨て牌として残す）
  let tiles, calledIdx;
  if (type === 'pon') {
    tiles = [t, t, t];
    calledIdx = ({ 3: 0, 2: 1, 1: 2 })[(from - j + 4) % 4]; // 上家=左・対面=真ん中・下家=右
  } else {
    tiles = [t, combo[0], combo[1]];               // 鳴いた牌を左（上家側）に横向きで置く
    calledIdx = 0;
  }
  p.melds.push({ type, tiles, calledIdx, from, called: t });
  p.drawn = null;
  R.turn = j;
  R.kuikae = { p: j, tiles: kuikaeTiles(t, type === 'pon' ? null : combo) };
  R.notice = null;
  R.callCtx = null;
  R.ronCtx = null;
  R.riichiMode = null;
  R.riichiCand = null;
  R.canTsumo = false;
  if (j === 0) {
    R.phase = 'myDiscard';
    render();
  } else {
    R.phase = 'busy';
    render();
    later(cpuTurn, 700);
  }
}

/** i がこの牌を食い替え禁止で切れないか */
function isKuikae(i, t) {
  return !!(R.kuikae && R.kuikae.p === i && R.kuikae.tiles.has(t));
}

/** 次のプレイヤーへ */
function nextTurn() {
  R.turn = (R.turn + 1) % 4;
  R.phase = 'busy';
  render();
  later(drawTile, 450);
}

/* ================================================================
 * 自分の手番
 * ================================================================ */
function humanTurn() {
  R.phase = 'myDiscard';
  R.riichiMode = null;
  const me = R.players[0];
  R.ronCtx = null;
  R.canTsumo = !!evaluate(0, me.drawn, true);   // ツモアガリできるか
  // リーチ可能な打牌（テンパイを維持できる牌）。リーチ棒1000点が必要で、山が4枚以上
  R.riichiCand = (!me.riichi && me.melds.length === 0 && G.scores[0] >= 1000 && R.wall.length >= 4) ? riichiCandidates(0) : null; // 鳴いた手はリーチ不可
  render();
}

/** 手牌のタップ処理。idx は手牌のindex、'drawn' はツモ牌 */
function onTapTile(idx) {
  if (R.phase !== 'myDiscard') return;
  const me = R.players[0];
  if (isKuikae(0, idx === 'drawn' ? me.drawn : me.hand[idx])) return; // 食い替え禁止
  // リーチ宣言中は、テンパイを維持できる牌しか切れない
  if (R.riichiMode) {
    const t = idx === 'drawn' ? me.drawn : me.hand[idx];
    if (!R.riichiMode.has(t)) return;
    discard(0, idx, true);
    return;
  }
  // リーチ中はツモ切りのみ
  if (me.riichi && idx !== 'drawn') return;
  discard(0, idx, false);
}
