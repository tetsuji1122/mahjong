'use strict';
/* 役の判定・符計算・点数計算（副露あり：食いタンあり・役牌は鳴いても1翻） */
/* ================================================================
 * 役の判定と点数計算
 * ================================================================ */

/** 雀頭が役牌（符がつく牌）か */
function isValuePair(t, i) {
  return t >= 31 || t === 27 + roundWind() || t === 27 + seatWind(i);
}

/** 和了牌 w の待ちの種類を列挙（分解ごとに複数の解釈があり得る） */
function waitTypes(d, w) {
  const out = [];
  if (d.pair === w) out.push({ kind: 'tanki' });
  d.melds.forEach((m, idx) => {
    if (m.k === 'k') {
      if (m.t === w) out.push({ kind: 'shanpon', idx });
    } else {
      const n = numOf(m.t);
      if (w === m.t + 1) out.push({ kind: 'kanchan' });
      else if (w === m.t) out.push({ kind: n === 6 ? 'penchan' : 'ryanmen' });     // 789の7待ちは辺張
      else if (w === m.t + 2) out.push({ kind: n === 0 ? 'penchan' : 'ryanmen' }); // 123の3待ちは辺張
    }
  });
  return out;
}

/** 符計算。d.melds の open:true は副露（鳴いた面子）。戻り値 {fu, pinfu}
 *  ・門前ロンの10符は鳴いた手には付かない
 *  ・ピンフは門前のみ。鳴いたピンフ形（全順子・役牌でない雀頭・両面待ち）は30符 */
function calcFu(d, wt, i, isTsumo) {
  const open = d.melds.some(m => m.open);
  const allShun = d.melds.every(m => m.k === 's');
  if (!open && allShun && !isValuePair(d.pair, i) && wt.kind === 'ryanmen') {
    return { fu: isTsumo ? 20 : 30, pinfu: true };       // 平和（ツモ20符・ロン30符）
  }
  let fu = 20 + (isTsumo ? 2 : (open ? 0 : 10));         // 副底＋ツモ符／門前ロン符
  d.melds.forEach((m, idx) => {
    if (m.k !== 'k') return;
    if (m.open) { fu += isYaochu(m.t) ? 4 : 2; return; } // 明刻（ポン）
    let f = isYaochu(m.t) ? 8 : 4;                       // 暗刻
    if (!isTsumo && wt.kind === 'shanpon' && wt.idx === idx) f /= 2; // ロンで完成した刻子は明刻扱い
    fu += f;
  });
  if (d.pair >= 31) fu += 2;                             // 雀頭の役牌（連風牌は両方加算）
  if (d.pair === 27 + roundWind()) fu += 2;
  if (d.pair === 27 + seatWind(i)) fu += 2;
  if (wt.kind === 'kanchan' || wt.kind === 'penchan' || wt.kind === 'tanki') fu += 2; // 待ち符
  fu = Math.ceil(fu / 10) * 10;
  if (open && fu < 30) fu = 30;                          // 鳴いたピンフ形は30符
  return { fu, pinfu: false };
}

/** 翻・符から点数を計算する（簡易：本場なし） */
function calcPoints(han, fu, dealer, isTsumo, yakuman) {
  let basic, limit = '';
  if (yakuman) { basic = 8000; limit = '役満'; }
  else if (han >= 13) { basic = 8000; limit = '数え役満'; }
  else if (han >= 11) { basic = 6000; limit = '三倍満'; }
  else if (han >= 8) { basic = 4000; limit = '倍満'; }
  else if (han >= 6) { basic = 3000; limit = '跳満'; }
  else {
    basic = fu * Math.pow(2, han + 2);
    if (han >= 5 || basic >= 2000) { basic = 2000; limit = '満貫'; }
  }
  const c100 = x => Math.ceil(x / 100) * 100;
  if (!isTsumo) {
    const ron = c100(basic * (dealer ? 6 : 4));
    return { basic, limit, ron, total: ron };
  }
  if (dealer) {                                          // 親のツモ：子3人が各2倍
    const each = c100(basic * 2);
    return { basic, limit, each, total: each * 3 };
  }
  const fromDealer = c100(basic * 2), fromChild = c100(basic); // 子のツモ：親2倍・子1倍
  return { basic, limit, fromDealer, fromChild, total: fromDealer + fromChild * 2 };
}

/** 役リストから結果オブジェクトを作る（役がなければ null） */
function makeResult(i, yaku, fu, doraN, isTsumo, yakuman) {
  if (yaku.length === 0) return null;                    // 役なしはアガれない（ドラのみも不可）
  const list = yaku.slice();
  if (doraN > 0 && !yakuman) list.push({ name: 'ドラ', han: doraN });
  const han = list.reduce((s, y) => s + y.han, 0);
  const pts = calcPoints(han, fu, G.dealer === i, isTsumo, yakuman);
  return Object.assign({ yaku: list, han, fu, yakuman }, pts);
}

/** 副露を分解結果の面子と同じ形式にする（k:'k'刻子/'s'順子, t:先頭牌, open:true） */
function openMelds(p) {
  return p.melds.map(m => ({
    k: m.type === 'pon' ? 'k' : 's', t: Math.min.apply(null, m.tiles), open: true,
  }));
}

/** プレイヤー i が winTile でアガった場合の最高点の結果を返す。役がなければ null
 *  （手牌は副露を除いた 3n+1 枚。副露があれば門前役・ピンフ・七対子・国士無双は付かない） */
function evaluate(i, winTile, isTsumo) {
  const p = R.players[i];
  const cnt = toCounts(p.hand);
  cnt[winTile]++;
  const closed = p.melds.length === 0;                    // 門前か
  if (closed && isKokushi(cnt)) {                        // 国士無双（役満・門前のみ）
    return makeResult(i, [{ name: '国士無双', han: 13 }], 0, 0, isTsumo, true);
  }
  const full = cnt.slice();                              // 副露の牌も含めた全体（ドラ・タンヤオ用）
  p.melds.forEach(m => m.tiles.forEach(t => { full[t]++; }));
  let doraN = 0;
  R.dora.map(doraFromIndicator).forEach(d => { doraN += full[d]; });
  const base = [];
  if (p.riichi) base.push({ name: 'リーチ', han: 1 });
  const noYaochu = !full.some((n, t) => n > 0 && isYaochu(t));
  const cands = [];
  // 七対子（門前のみ）
  if (closed && isChiitoi(cnt)) {
    const y = base.concat([{ name: '七対子', han: 2 }]);
    if (noYaochu) y.push({ name: 'タンヤオ', han: 1 });
    cands.push(makeResult(i, y, 25, doraN, isTsumo, false));
  }
  // 4面子1雀頭（分解と待ちの解釈の全組み合わせから最高点を採用）
  const opens = openMelds(p);
  for (const d0 of decompose(cnt)) {
    const wts = waitTypes(d0, winTile);                  // 待ちの解釈は手の内の面子だけで判断する
    const d = { pair: d0.pair, melds: d0.melds.concat(opens) };
    for (const wt of wts) {
      const { fu, pinfu } = calcFu(d, wt, i, isTsumo);
      const y = base.slice();
      if (noYaochu) y.push({ name: 'タンヤオ', han: 1 }); // 食いタンあり
      if (pinfu) y.push({ name: 'ピンフ', han: 1 });
      d.melds.forEach(m => {                             // 役牌（刻子。鳴いても1翻）
        if (m.k !== 'k') return;
        if (m.t >= 31) y.push({ name: HONOR_NAMES[m.t - 27], han: 1 });
        if (m.t === 27 + roundWind()) y.push({ name: '場風 ' + WIND_NAMES[roundWind()], han: 1 });
        if (m.t === 27 + seatWind(i)) y.push({ name: '自風 ' + WIND_NAMES[seatWind(i)], han: 1 });
      });
      cands.push(makeResult(i, y, fu, doraN, isTsumo, false));
    }
  }
  let best = null;
  for (const r of cands) {
    if (!r) continue;
    if (!best || r.total > best.total || (r.total === best.total && r.han > best.han)) best = r;
  }
  return best;
}
