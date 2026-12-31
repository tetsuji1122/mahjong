'use strict';
/* アガリ・流局の処理、結果・最終結果・記録のモーダル */
/* ================================================================
 * アガリ・流局の処理と結果表示
 * ================================================================ */
const fmt = n => (n > 0 ? '+' : '') + n;

/** アガリ処理。i=和了者, from=放銃者（ツモ時はnull）, t=和了牌 */
function win(i, res, isTsumo, from, t) {
  const gain = [0, 0, 0, 0];
  const honbaGot = G.honba * 300;      // 本場：ロンは300点、ツモは100点ずつ
  if (isTsumo) {
    for (let j = 0; j < 4; j++) {
      if (j === i) continue;
      const pay = (G.dealer === i ? res.each : (G.dealer === j ? res.fromDealer : res.fromChild)) + honbaGot / 3;
      gain[j] -= pay; gain[i] += pay;
    }
  } else {
    gain[from] -= res.ron + honbaGot; gain[i] += res.ron + honbaGot;
  }
  gain[i] += G.pot;                    // 供託を総取り
  const potGot = G.pot;
  G.pot = 0;
  for (let j = 0; j < 4; j++) G.scores[j] += gain[j];
  announce(i, isTsumo ? 'ツモ' : 'ロン');
  const p = R.players[i];
  // 結果画面に出す手牌（ツモ・ロン牌を末尾に分けて表示）
  finishRound({
    type: isTsumo ? 'ツモ' : 'ロン', winner: i, from, res, gain, potGot, honbaGot,
    hand: p.hand.slice(), winTile: t, melds: p.melds.map(m => Object.assign({}, m)),
    renchan: G.dealer === i,
  });
}

/** 流局：テンパイ料（計3000点）をやり取りする。親がテンパイなら連荘 */
function ryukyoku() {
  const tenpai = R.players.map(p => waitsOf(p.hand, p.melds).length > 0);
  const n = tenpai.filter(x => x).length;
  const gain = tenpai.map(x => (n === 0 || n === 4 ? 0 : x ? 3000 / n : -3000 / (4 - n)));
  gain.forEach((g, j) => { G.scores[j] += g; });
  finishRound({
    type: '流局', winner: null, gain, tenpai, renchan: tenpai[G.dealer],
    hands: R.players.map(p => ({ hand: p.hand.slice(), melds: p.melds.map(m => Object.assign({}, m)) })),
  });
}

/** 途中流局：点数は動かず、親はそのまま本場が増える */
function abortRound(reason) {
  finishRound({ type: '流局', reason, winner: null, gain: [0, 0, 0, 0], renchan: true });
}

/** 局の終了処理：記録の保存と結果モーダルの表示 */
function finishRound(info) {
  R.over = true;
  R.phase = 'over';
  info.kyoku = WIND_NAMES[G.windIdx] + (G.kyokuNum + 1) + '局' + (G.honba > 0 ? ' ' + G.honba + '本場' : '');
  info.scoresAfter = G.scores.slice();
  info.doraInd = R.dora.slice();
  info.uraInd = info.winner !== null && R.players[info.winner].riichi ? R.ura.slice() : []; // 裏ドラはリーチ者のアガリだけ公開
  G.log.push(info);
  playSound(info.winner !== null ? 'win' : 'draw');
  render();
  showResult(info);
}

/** 点数の高い順のプレイヤー番号（同点は起家（0）に近い順） */
const ranking = () => [0, 1, 2, 3].sort((a, b) => G.scores[b] - G.scores[a]);

/** この局でゲームが終わるか。トビ（0点未満）、最終局の終了、
 *  または最終局で親が1位のまま連荘するとき（アガリやめ・テンパイやめ） */
function isGameOver(info) {
  if (G.scores.some(s => s < 0)) return true;
  if (info.reason) return false;       // 途中流局は同じ局をやり直す
  const lastKyoku = G.windIdx === G.winds - 1 && G.kyokuNum === 3;
  return lastKyoku && (!info.renchan || ranking()[0] === G.dealer);
}

/** 次の局へ進める。連荘なら親はそのまま。本場は連荘か流局で増え、子のアガリで0に戻る */
function advanceKyoku(info) {
  G.honba = info.renchan || info.type === '流局' ? G.honba + 1 : 0;
  if (info.renchan) return;
  G.dealer = (G.dealer + 1) % 4;
  G.kyokuNum++;
  if (G.kyokuNum >= 4) { G.kyokuNum = 0; G.windIdx++; }
}

/** 結果モーダルを描画 */
function showResult(info) {
  const card = $('modalCard');
  let h = '';
  if (info.type === '流局') {
    h += '<h2>流局</h2><p style="text-align:center;margin:6px 0">' + (info.reason || '山牌がなくなりました') + '</p>';
    (info.tenpai || []).forEach((x, j) => {
      h += '<h3>' + PLAYER_NAMES[j] + '：' + (x ? 'テンパイ' : 'ノーテン') + '</h3>';
      if (x) h += '<div class="tiles" id="resTenpai' + j + '"></div>';
    });
  } else {
    const who = PLAYER_NAMES[info.winner];
    h += '<h2>' + who + ' ' + info.type + '！</h2>';
    if (info.type === 'ロン') h += '<p style="text-align:center;margin:0 0 6px">放銃：' + PLAYER_NAMES[info.from] + '</p>';
    h += '<h3>和了牌姿</h3><div class="tiles" id="resHand"></div>';
    h += '<h3>ドラ表示牌</h3><div class="tiles" id="resDora"></div>';
    if (info.uraInd.length > 0) h += '<h3>裏ドラ表示牌</h3><div class="tiles" id="resUra"></div>';
    h += '<h3>役</h3>';
    info.res.yaku.forEach(y => {
      h += '<div class="yaku-row"><span>' + y.name + '</span><span>' + (info.res.yakuman ? '役満' : y.han + '翻') + '</span></div>';
    });
    const r = info.res;
    h += '<div class="total">' + (r.limit ? '<span class="limit">' + r.limit + '</span>' : '') +
      (r.yakuman ? '' : r.han + '翻 ' + r.fu + '符　') + r.total + '点</div>';
    if (info.honbaGot) h += '<p style="text-align:center;margin:0">本場 +' + info.honbaGot + '点</p>';
    if (info.potGot) h += '<p style="text-align:center;margin:0">供託 +' + info.potGot + '点</p>';
  }
  h += '<h3>持ち点</h3><table class="scores"><tr><th></th><th>今局</th><th>持ち点</th></tr>';
  for (let j = 0; j < 4; j++) {
    const g = info.gain[j];
    h += '<tr><td>' + PLAYER_NAMES[j] + '</td><td class="' + (g > 0 ? 'plus' : g < 0 ? 'minus' : '') + '">' +
      (g === 0 ? '±0' : fmt(g)) + '</td><td>' + info.scoresAfter[j] + '</td></tr>';
  }
  h += '</table>';
  const over = isGameOver(info);
  h += '<button class="btn" id="btnNext">' + (over ? '結果を見る' : '次の局へ') + '</button>';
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
    info.uraInd.forEach(t => $('resUra').appendChild(tileEl(t, 'bold')));
  } else {
    (info.hands || []).forEach((x, j) => {
      if (!info.tenpai[j]) return;
      const box = $('resTenpai' + j);
      x.hand.forEach(t => box.appendChild(tileEl(t, 'bold')));
      if (x.melds.length > 0) box.appendChild(meldsEl(x.melds, true));
    });
  }
  $('btnNext').addEventListener('click', () => {
    if (over) { showFinal(); return; }
    advanceKyoku(info);
    startRound();
  });
  $('modal').classList.add('show');
}

/** 順位点込みの最終ポイント（order は順位順のプレイヤー番号）。合計は0になる */
function finalPoints(order) {
  const oka = (RETURN_SCORE - START_SCORE) * 4 / 1000;
  const pts = [0, 0, 0, 0];
  order.forEach((j, k) => {
    pts[j] = (G.scores[j] - RETURN_SCORE) / 1000 + UMA[k] + (k === 0 ? oka : 0);
  });
  return pts;
}

/** 対局の長さを選んで新しく始めるボタン */
const newGameButtons = () => '<div class="btn-row"><button class="btn" id="btnEast">東風戦を始める</button>' +
  '<button class="btn" id="btnSouth">東南戦を始める</button></div>';
function bindNewGameButtons() {
  [['btnEast', 1], ['btnSouth', 2]].forEach(([id, winds]) => {
    $(id).addEventListener('click', () => { $('logModal').classList.remove('show'); closeMenu(); newGame(winds); });
  });
}

/** ゲーム終了時の最終結果 */
function showFinal() {
  const order = ranking();
  G.scores[order[0]] += G.pot;         // 残った供託は1位が受け取る
  G.pot = 0;
  clearSave();
  const pts = finalPoints(order);
  let h = '<h2>ゲーム終了</h2><table class="scores"><tr><th>順位</th><th></th><th>最終持ち点</th><th>ポイント</th></tr>';
  order.forEach((j, k) => {
    h += '<tr><td>' + (k + 1) + '位</td><td style="text-align:left">' + PLAYER_NAMES[j] + '</td><td>' + G.scores[j] +
      '</td><td class="' + (pts[j] > 0 ? 'plus' : pts[j] < 0 ? 'minus' : '') + '">' + (pts[j] > 0 ? '+' : '') + pts[j].toFixed(1) + '</td></tr>';
  });
  $('modalCard').innerHTML = h + '</table>' + newGameButtons();
  bindNewGameButtons();
}

/** 記録モーダル（局ごとの点数増減） */
function showLog() {
  let h = '<h2>記録</h2>';
  if (G.log.length === 0) h += '<p style="text-align:center">まだ記録がありません</p>';
  G.log.forEach(e => {
    const title = e.type === '流局' ? '流局' + (e.reason ? '（' + e.reason + '）' : '') : PLAYER_NAMES[e.winner] + ' ' + e.type + ' ' + e.res.total + '点（' +
      e.res.yaku.map(y => y.name).join('・') + '）';
    h += '<div class="log-item"><b>' + e.kyoku + '</b> ' + title + '<div class="d">' +
      e.gain.map((g, j) => '<span>' + PLAYER_NAMES[j] + ' <span class="' + (g > 0 ? 'plus' : g < 0 ? 'minus' : '') + '">' +
        (g === 0 ? '±0' : fmt(g)) + '</span></span>').join('') + '</div></div>';
  });
  h += '<button class="btn gray" id="btnLogClose">閉じる</button>';
  h += settingsHtml();
  if (!R.over) h += '<h3>最初からやり直す（今の対局は終了します）</h3>' + newGameButtons();
  $('logCard').innerHTML = h;
  $('logModal').classList.add('show');
  bindSettings($('logCard'));
  if (!R.over) bindNewGameButtons();
  $('btnLogClose').addEventListener('click', () => $('logModal').classList.remove('show'));
}
