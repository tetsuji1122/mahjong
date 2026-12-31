'use strict';
/* 画面描画（席・手牌・状態表示・操作ボタン） */
/* ================================================================
 * 画面描画
 * ================================================================ */

/** 席（名前・風・持ち点・河・CPUの手牌）の描画 */
function renderSeat(i) {
  const p = R.players[i];
  const isTurn = R.turn === i && !R.over;
  // 名前・風・持ち点（河の近くに表示）
  const lab = $('lab' + i);
  lab.className = 'lab' + (isTurn ? ' turn' : '');
  let h = '<b>' + PLAYER_NAMES[i] + '</b>';
  h += '<span class="badge' + (G.dealer === i ? ' dealer' : '') + '">' + WIND_NAMES[seatWind(i)] + '</span>';
  h += '<span class="score">' + G.scores[i] + '</span>';
  if (p.riichi) h += '<span class="badge riichi">リーチ</span>';
  if (i === 0 && !R.over) {                    // 自分のみ：待ち牌とフリテンを表示
    const ws = waitsOf(p.hand);
    if (ws.length > 0 && p.drawn === null) h += '<span class="waits">待ち: ' + ws.map(tileName).join(' ') + '</span>';
    if (ws.length > 0 && isFuriten(0)) h += '<span class="badge furiten">フリテン</span>';
  }
  lab.innerHTML = h;
  // 河（1段6枚で折り返し。向きはCSSで回転）
  const river = $('river' + i);
  river.innerHTML = '';
  p.river.forEach((r, k) => {
    const isLast = R.last && R.last.p === i && k === p.river.length - 1 && !R.over;
    river.appendChild(tileEl(r.t, (r.riichi ? 'riichi ' : '') + (isLast ? 'last' : '')));
  });
  // CPUの手牌（裏向き。ツモ牌は少し離す）
  if (i !== 0) {
    const backs = $('backs' + i);
    backs.innerHTML = '';
    for (let k = 0; k < p.hand.length; k++) backs.appendChild(tileEl(-1));
    if (p.drawn !== null) backs.appendChild(tileEl(-1, 'drawn'));
  }
}

/** 画面全体の描画 */
function render() {
  $('kyoku').textContent = WIND_NAMES[G.windIdx] + (G.kyokuNum + 1) + '局';
  $('wall').textContent = R.wall.length;
  $('pot').textContent = G.pot;
  const dora = $('dora');
  dora.innerHTML = '';
  R.dora.forEach(t => dora.appendChild(tileEl(t)));
  for (let i = 0; i < 4; i++) renderSeat(i);
  renderHand();
  renderActions();
}

/** 自分の手牌の描画（ツモ牌は少し離して表示） */
function renderHand() {
  const me = R.players[0];
  const box = $('hand');
  box.innerHTML = '';
  const can = R.phase === 'myDiscard';
  const mk = (t, idx, isDrawn) => {
    let cls = isDrawn ? 'drawn' : '';
    if (can) {
      let ok = true;
      if (R.riichiMode) ok = R.riichiMode.has(t);           // リーチ宣言中は候補だけ
      else if (me.riichi) ok = isDrawn;                      // リーチ中はツモ切りのみ
      cls += ok ? ' tappable' : ' disabled';
    }
    const el = tileEl(t, cls);
    el.addEventListener('click', () => onTapTile(idx));
    box.appendChild(el);
  };
  me.hand.forEach((t, k) => mk(t, k, false));
  if (me.drawn !== null) mk(me.drawn, 'drawn', true);
}

/** ステータス表示と操作ボタンの描画 */
function renderActions() {
  const st = $('status'), ac = $('actions');
  ac.innerHTML = '';
  if (R.over) { st.textContent = ''; return; }
  if (R.phase === 'myDiscard') {
    st.textContent = R.riichiMode ? 'リーチ：切る牌を選んでください' :
      (R.players[0].riichi ? 'リーチ中：ツモ切りしてください' : '切る牌をタップしてください');
  } else {
    st.textContent = R.turn === 0 ? '' : PLAYER_NAMES[R.turn] + 'の手番…';
  }
  const me = R.players[0];
  if (R.phase === 'myRon') {                       // 他家の捨て牌にロンできる場合
    st.textContent = PLAYER_NAMES[R.ronCtx.from] + 'の ' + tileName(R.ronCtx.t) + ' でロンできます';
    addBtn('ロン', 'win', () => {
      const c = R.ronCtx;
      win(0, c.res, false, c.from, c.t);
    });
    addBtn('見送る', '', () => {                    // 見逃し：以後フリテン
      const c = R.ronCtx;
      me.passFuriten = true;
      R.ronCtx = null;
      R.phase = 'busy';
      checkRon(c.from, c.t, c.off);
    });
  } else if (R.phase === 'myDiscard') {
    if (R.canTsumo) {
      addBtn('ツモ', 'win', () => win(0, evaluate(0, me.drawn, true), true, null, me.drawn));
    }
    if (R.riichiCand && R.riichiCand.size > 0) {
      addBtn(R.riichiMode ? 'リーチ取消' : 'リーチ', 'riichi', () => {
        R.riichiMode = R.riichiMode ? null : R.riichiCand;
        render();
      });
    }
  }
}

/** ボタン生成の補助 */
function addBtn(text, cls, fn) {
  const b = document.createElement('button');
  b.className = 'btn ' + cls;
  b.textContent = text;
  b.addEventListener('click', fn);
  $('actions').appendChild(b);
}
