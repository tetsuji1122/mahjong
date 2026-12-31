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
    p.hand.push(p.drawn); // ツモ牌を手牌に入れる
  }
  p.drawn = null;
  sortHand(p.hand);
  if (!p.riichi) p.passFuriten = false; // 自分の打牌で一時フリテンは解消（リーチ後は永続）
  p.river.push({ t, riichi: !!riichi });
  if (riichi) { p.riichi = true; G.scores[i] -= 1000; G.pot += 1000; }
  R.last = { p: i, t };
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
  nextTurn();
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
  R.riichiCand = (!me.riichi && G.scores[0] >= 1000 && R.wall.length >= 4) ? riichiCandidates(0) : null;
  render();
}

/** 手牌のタップ処理。idx は手牌のindex、'drawn' はツモ牌 */
function onTapTile(idx) {
  if (R.phase !== 'myDiscard') return;
  const me = R.players[0];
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
