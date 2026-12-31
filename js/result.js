'use strict';
/* アガリ・流局の処理、結果・最終結果・記録のモーダル */
/* ================================================================
 * アガリ・流局の処理と結果表示
 * ================================================================ */
const fmt = n => (n > 0 ? '+' : '') + n;

/** アガリ処理。i=和了者, from=放銃者（ツモ時はnull）, t=和了牌 */
function win(i, res, isTsumo, from, t) {
  const gain = [0, 0, 0, 0];
  if (isTsumo) {
    for (let j = 0; j < 4; j++) {
      if (j === i) continue;
      const pay = G.dealer === i ? res.each : (G.dealer === j ? res.fromDealer : res.fromChild);
      gain[j] -= pay; gain[i] += pay;
    }
  } else {
    gain[from] -= res.ron; gain[i] += res.ron;
  }
  gain[i] += G.pot;                    // 供託を総取り
  const potGot = G.pot;
  G.pot = 0;
  for (let j = 0; j < 4; j++) G.scores[j] += gain[j];
  const p = R.players[i];
  // 結果画面に出す手牌（ツモ・ロン牌を末尾に分けて表示）
  finishRound({
    type: isTsumo ? 'ツモ' : 'ロン', winner: i, from, res, gain, potGot,
    hand: p.hand.slice(), winTile: t, melds: p.melds.map(m => Object.assign({}, m)),
    dealerWin: G.dealer === i,
  });
}

/** 流局：「流局」と表示して次の局へ（親は連荘せず簡易的に毎回流れる） */
function ryukyoku() {
  finishRound({ type: '流局', winner: null, gain: [0, 0, 0, 0], dealerWin: false });
}

/** 局の終了処理：記録の保存と結果モーダルの表示 */
function finishRound(info) {
  R.over = true;
  R.phase = 'over';
  info.kyoku = WIND_NAMES[G.windIdx] + (G.kyokuNum + 1) + '局';
  info.scoresAfter = G.scores.slice();
  info.doraInd = R.dora.slice();
  G.log.push(info);
  render();
  showResult(info);
}

/** 次の局へ進める。ゲーム終了なら null を返す */
function advanceKyoku(info) {
  // アガったのが親、または流局時は親番を流す（簡易ルール：連荘は行わない）
  G.dealer = (G.dealer + 1) % 4;
  G.kyokuNum++;
  if (G.kyokuNum >= 4) { G.kyokuNum = 0; G.windIdx++; }
  return G.windIdx < GAME_WINDS;
}

/** 結果モーダルを描画 */
function showResult(info) {
  const card = $('modalCard');
  let h = '';
  if (info.type === '流局') {
    h += '<h2>流局</h2><p style="text-align:center;margin:6px 0">山牌がなくなりました</p>';
  } else {
    const who = PLAYER_NAMES[info.winner];
    h += '<h2>' + who + ' ' + info.type + '！</h2>';
    if (info.type === 'ロン') h += '<p style="text-align:center;margin:0 0 6px">放銃：' + PLAYER_NAMES[info.from] + '</p>';
    h += '<h3>和了牌姿</h3><div class="tiles" id="resHand"></div>';
    h += '<h3>ドラ表示牌</h3><div class="tiles" id="resDora"></div>';
    h += '<h3>役</h3>';
    info.res.yaku.forEach(y => {
      h += '<div class="yaku-row"><span>' + y.name + '</span><span>' + (info.res.yakuman ? '役満' : y.han + '翻') + '</span></div>';
    });
    const r = info.res;
    h += '<div class="total">' + (r.limit ? '<span class="limit">' + r.limit + '</span>' : '') +
      (r.yakuman ? '' : r.han + '翻 ' + r.fu + '符　') + r.total + '点</div>';
    if (info.potGot) h += '<p style="text-align:center;margin:0">供託 +' + info.potGot + '点</p>';
  }
  h += '<h3>持ち点</h3><table class="scores"><tr><th></th><th>今局</th><th>持ち点</th></tr>';
  for (let j = 0; j < 4; j++) {
    const g = info.gain[j];
    h += '<tr><td>' + PLAYER_NAMES[j] + '</td><td class="' + (g > 0 ? 'plus' : g < 0 ? 'minus' : '') + '">' +
      (g === 0 ? '±0' : fmt(g)) + '</td><td>' + info.scoresAfter[j] + '</td></tr>';
  }
  h += '</table>';
  const hasNext = G.windIdx + (G.kyokuNum >= 3 ? 1 : 0) < GAME_WINDS;
  h += '<button class="btn" id="btnNext">' + (hasNext ? '次の局へ' : '結果を見る') + '</button>';
  card.innerHTML = h;
  if (info.type !== '流局') {
    const hb = $('resHand');
    info.hand.forEach(t => hb.appendChild(tileEl(t, 'bold')));
    const w = tileEl(info.winTile, 'win-tile gap bold');
    hb.appendChild(w);
    if (info.melds && info.melds.length > 0) {
      const mb = meldsEl(info.melds, true);
      mb.classList.add('gap');
      hb.appendChild(mb);
    }
    info.doraInd.forEach(t => $('resDora').appendChild(tileEl(t, 'bold')));
  }
  $('btnNext').addEventListener('click', () => {
    if (advanceKyoku(info)) { startRound(); }
    else { showFinal(); }
  });
  $('modal').classList.add('show');
}

/** ゲーム終了時の最終結果 */
function showFinal() {
  const order = [0, 1, 2, 3].sort((a, b) => G.scores[b] - G.scores[a]);
  let h = '<h2>ゲーム終了</h2><table class="scores"><tr><th>順位</th><th></th><th>最終持ち点</th></tr>';
  order.forEach((j, k) => {
    h += '<tr><td>' + (k + 1) + '位</td><td style="text-align:left">' + PLAYER_NAMES[j] + '</td><td>' + G.scores[j] + '</td></tr>';
  });
  h += '</table><button class="btn" id="btnAgain">もう一度遊ぶ</button>';
  $('modalCard').innerHTML = h;
  $('btnAgain').addEventListener('click', newGame);
}

/** 記録モーダル（局ごとの点数増減） */
function showLog() {
  let h = '<h2>記録</h2>';
  if (G.log.length === 0) h += '<p style="text-align:center">まだ記録がありません</p>';
  G.log.forEach(e => {
    const title = e.type === '流局' ? '流局' : PLAYER_NAMES[e.winner] + ' ' + e.type + ' ' + e.res.total + '点（' +
      e.res.yaku.map(y => y.name).join('・') + '）';
    h += '<div class="log-item"><b>' + e.kyoku + '</b> ' + title + '<div class="d">' +
      e.gain.map((g, j) => '<span>' + PLAYER_NAMES[j] + ' <span class="' + (g > 0 ? 'plus' : g < 0 ? 'minus' : '') + '">' +
        (g === 0 ? '±0' : fmt(g)) + '</span></span>').join('') + '</div></div>';
  });
  h += '<button class="btn gray" id="btnLogClose">閉じる</button>';
  $('logCard').innerHTML = h;
  $('logModal').classList.add('show');
  $('btnLogClose').addEventListener('click', () => $('logModal').classList.remove('show'));
}
