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
    const ws = p.hand.length % 3 === 1 ? waitsOf(p.hand, p.melds) : [];
    if (ws.length > 0 && p.drawn === null) h += '<span class="waits">待ち: ' + ws.map(tileName).join(' ') + '</span>';
    if (ws.length > 0 && isFuriten(0)) h += '<span class="badge furiten">フリテン</span>';
  }
  lab.innerHTML = h;
  renderRiver(i);
  // CPUの手牌（裏向き。ツモ牌は少し離す）
  if (i !== 0) {
    const backs = $('backs' + i);
    backs.innerHTML = '';
    for (let k = 0; k < p.hand.length; k++) backs.appendChild(tileEl(-1));
    if (p.drawn !== null) backs.appendChild(tileEl(-1, 'drawn'));
    if (p.melds.length > 0) backs.appendChild(meldsEl(p.melds, true));
  }
}

/** 河の描画。1段6枚ごとの行にし、向きはCSSで回転する。リーチ宣言牌は横向き。
 *  宣言牌が鳴かれて河から消えた場合は、次の捨て牌を横向きにする */
function renderRiver(i) {
  const p = R.players[i];
  const river = $('river' + i);
  river.innerHTML = '';
  let row = null, shown = 0, sideways = false;
  p.river.forEach((r, k) => {
    if (r.riichi) sideways = true;
    if (r.called) return;                      // 鳴かれた牌は河から消える
    if (shown % 6 === 0 && shown < 18) {          // 19枚目以降は3段目を横に伸ばす
      row = document.createElement('div');
      row.className = 'river-row';
      river.appendChild(row);
    }
    shown++;
    const isLast = R.last && R.last.p === i && k === p.river.length - 1 && !R.over;
    const el = tileEl(r.t, (sideways ? 'riichi ' : '') + (isLast ? 'last' : ''));
    if (sideways) {
      const wrap = document.createElement('div');
      wrap.className = 'side-wrap';
      wrap.appendChild(el);
      row.appendChild(wrap);
      sideways = false;
    } else {
      row.appendChild(el);
    }
  });
}

/** 副露の表示要素。鳴いた牌は横向き（.called）で表向きにする。暗槓は両端を裏向きにする */
function meldsEl(melds, bold) {
  const box = document.createElement('div');
  box.className = 'melds';
  melds.forEach(m => {
    const g = document.createElement('div');
    g.className = 'meld ' + m.type;
    m.tiles.forEach((t, k) => {
      if (k === m.calledIdx) {
        const w = document.createElement('div');
        w.className = 'called-wrap';
        w.appendChild(tileEl(t, bold ? 'called bold' : 'called'));
        g.appendChild(w);
      } else {
        const hidden = m.type === 'ankan' && (k === 0 || k === 3);
        g.appendChild(tileEl(hidden ? -1 : t, bold ? 'bold' : ''));
      }
    });
    box.appendChild(g);
  });
  return box;
}

/** 画面全体の描画 */
function render() {
  $('kyoku').textContent = WIND_NAMES[G.windIdx] + (G.kyokuNum + 1) + '局';
  $('wall').textContent = R.wall.length;
  $('honba').textContent = G.honba;
  $('pot').textContent = G.pot;
  const dora = $('dora');
  dora.innerHTML = '';
  R.dora.forEach(t => dora.appendChild(tileEl(t, 'bold')));
  for (let i = 0; i < 4; i++) renderSeat(i);
  renderHand();
  renderActions();
  saveGame();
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
      if (isKuikae(0, t)) ok = false;                        // 食い替え禁止
      cls += ok ? ' tappable' : ' disabled';
    }
    const el = tileEl(t, cls);
    el.addEventListener('click', () => onTapTile(idx));
    box.appendChild(el);
  };
  me.hand.forEach((t, k) => mk(t, k, false));
  if (me.drawn !== null) mk(me.drawn, 'drawn', true);
  if (me.melds.length > 0) box.appendChild(meldsEl(me.melds));   // 副露は手牌の右側
}

/** ステータス表示と操作ボタンの描画 */
function renderActions() {
  const st = $('status'), ac = $('actions');
  ac.innerHTML = '';
  if (R.over) { st.textContent = ''; return; }
  if (R.phase === 'myDiscard') {
    st.textContent = R.riichiMode ? 'リーチ：切る牌を選んでください' :
      (R.players[0].riichi ? 'リーチ中：ツモ切りしてください' :
        (R.kuikae && R.kuikae.p === 0 ? '鳴きました：切る牌をタップ（食い替え禁止）' : '切る牌をタップしてください'));
  } else if (R.notice) {
    st.textContent = R.notice;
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
      R.ronPassed = true;                          // ロンを見送った捨て牌には鳴きも発生しない
      R.ronCtx = null;
      R.phase = 'busy';
      checkRon(c.from, c.t, c.off);
    });
  } else if (R.phase === 'myCall') {               // 鳴ける場面：ポン・チー・スキップ
    const c = R.callCtx;
    st.textContent = PLAYER_NAMES[c.from] + 'の ' + tileName(c.t) + ' で鳴けます';
    if (c.pon) addBtn('ポン', 'call', () => doCall(0, 'pon', c.from, c.t, null));
    if (c.kan) addBtn('カン', 'call', () => doCall(0, 'minkan', c.from, c.t, null));
    if (c.chi.length > 0) {
      addBtn('チー', 'call', () => {
        if (c.chi.length === 1) doCall(0, 'chi', c.from, c.t, c.chi[0]);
        else { R.phase = 'myChi'; render(); }       // 組み合わせが複数あるときは選ばせる
      });
    }
    addBtn('スキップ', 'call skip', skipCall);
  } else if (R.phase === 'myChi') {                // チーの組み合わせを選ぶ
    const c = R.callCtx;
    st.textContent = 'チーの組み合わせを選択';
    c.chi.forEach(combo => {
      const b = addBtn('', 'call chi-opt', () => doCall(0, 'chi', c.from, c.t, combo));
      // 鳴く牌を含めた順子を小さい順に表示（例：4筒に対して 2-3-4筒）
      combo.concat([c.t]).sort((x, y) => x - y).forEach(t => b.appendChild(tileEl(t, 'bold')));
    });
    addBtn('戻る', 'call skip', () => { R.phase = 'myCall'; render(); });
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
    if (R.riichiMode) return;
    R.kanCand.forEach(t => {                       // 候補が複数なら牌の名前を付けて区別する
      addBtn(R.kanCand.length > 1 ? 'カン ' + tileName(t) : 'カン', 'call', () => doSelfKan(0, t));
    });
    if (canKyushu(0)) addBtn('九種九牌', 'call skip', () => abortRound('九種九牌'));
  }
}

/** ボタン生成の補助 */
function addBtn(text, cls, fn) {
  const b = document.createElement('button');
  b.className = 'btn ' + cls;
  b.textContent = text;
  b.addEventListener('click', fn);
  $('actions').appendChild(b);
  return b;
}
