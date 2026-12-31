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
    if (m.kan) { fu += (isYaochu(m.t) ? 16 : 8) * (m.open ? 1 : 2); return; } // 明槓・暗槓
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

/** 翻・符から点数を計算する（簡易：本場なし）。yakuman は役満の個数（0なら通常の役） */
function calcPoints(han, fu, dealer, isTsumo, yakuman) {
  let basic, limit = '';
  if (yakuman) { basic = 8000 * yakuman; limit = yakuman > 1 ? yakuman + '倍役満' : '役満'; }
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

/** 役リストから結果オブジェクトを作る（役がなければ null）。yakuman は役満の個数 */
function makeResult(i, yaku, fu, bonus, isTsumo, yakuman) {
  if (yaku.length === 0) return null;                    // 役なしはアガれない（ドラのみも不可）
  const list = yakuman ? yaku.slice() : yaku.concat(bonus);
  const han = list.reduce((s, y) => s + y.han, 0);
  const pts = calcPoints(han, fu, G.dealer === i, isTsumo, yakuman);
  return Object.assign({ yaku: list, han, fu, yakuman: yakuman > 0 }, pts);
}

/** 副露を分解結果の面子と同じ形式にする（k:'k'刻子/'s'順子, t:先頭牌, open:明刻か, kan:カンか） */
function openMelds(p) {
  return p.melds.map(m => ({
    k: m.type === 'chi' ? 's' : 'k', t: Math.min.apply(null, m.tiles), open: m.type !== 'ankan', kan: m.tiles.length === 4,
  }));
}

/** ドラ・裏ドラ（リーチ時のみ）の翻。full は副露も含めた全体の数え上げ配列 */
function bonusHan(p, full) {
  const count = inds => inds.map(doraFromIndicator).reduce((s, d) => s + full[d], 0);
  const out = [];
  const dora = count(R.dora), ura = p.riichi ? count(R.ura) : 0;
  if (dora > 0) out.push({ name: 'ドラ', han: dora });
  if (ura > 0) out.push({ name: '裏ドラ', han: ura });
  return out;
}

/** 手の形によらない役（リーチ・一発・門前清自摸和・嶺上開花・槍槓・海底・河底） */
function situationYaku(p, closed, isTsumo) {
  const y = [];
  if (p.riichi) y.push(p.doubleRiichi ? { name: 'ダブルリーチ', han: 2 } : { name: 'リーチ', han: 1 });
  if (p.riichi && p.ippatsu) y.push({ name: '一発', han: 1 });
  if (closed && isTsumo) y.push({ name: '門前清自摸和', han: 1 });
  if (isTsumo && R.rinshan) y.push({ name: '嶺上開花', han: 1 });   // 海底とは複合しない
  else if (!isTsumo && R.chankan) y.push({ name: '槍槓', han: 1 });
  else if (R.wall.length === 0) y.push({ name: isTsumo ? '海底摸月' : '河底撈魚', han: 1 });
  return y;
}

/** 使っている牌の種類だけで決まる役（七対子と4面子1雀頭で共通） */
function tileYaku(full, closed) {
  const used = full.map((n, t) => (n > 0 ? t : -1)).filter(t => t >= 0);
  const suits = new Set(used.filter(t => !isHonor(t)).map(suitOf));
  const honor = used.some(isHonor);
  const y = [];
  if (!used.some(isYaochu)) y.push({ name: 'タンヤオ', han: 1 }); // 食いタンあり
  if (used.every(isYaochu)) y.push({ name: '混老頭', han: 2 });
  if (suits.size === 1) {
    y.push(honor ? { name: '混一色', han: closed ? 3 : 2 } : { name: '清一色', han: closed ? 6 : 5 });
  }
  return y;
}

const GREEN = [19, 20, 21, 23, 25, 32];                  // 緑一色で使える牌（2・3・4・6・8索と發）

/** 使っている牌の種類だけで決まる役満 */
function tileYakuman(full) {
  const only = f => full.every((n, t) => n === 0 || f(t));
  const y = [];
  if (only(isHonor)) y.push('字一色');
  if (only(isTerminal)) y.push('清老頭');
  if (only(t => GREEN.includes(t))) y.push('緑一色');
  return y;
}

/** 九蓮宝燈の形か（門前の14枚。同じ色で 1112345678999＋1枚） */
function isChuuren(cnt) {
  return [0, 9, 18].some(b => [3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, k) => cnt[b + k] >= n));
}

/** 暗刻の数（ロンで完成した刻子は明刻扱い） */
function countAnkou(d, wt, isTsumo) {
  return d.melds.filter((m, idx) => m.k === 'k' && !m.open &&
    (isTsumo || wt.kind !== 'shanpon' || wt.idx !== idx)).length;
}

/** 面子の組み合わせで決まる役満 */
function meldYakuman(d, ankou) {
  const kou = d.melds.filter(m => m.k === 'k').map(m => m.t);
  const winds = kou.filter(t => t >= 27 && t <= 30).length;
  const y = [];
  if (ankou === 4) y.push('四暗刻');
  if (d.melds.filter(m => m.kan).length === 4) y.push('四槓子');
  if (kou.filter(t => t >= 31).length === 3) y.push('大三元');
  if (winds === 4) y.push('大四喜');
  if (winds === 3 && d.pair >= 27 && d.pair <= 30) y.push('小四喜');
  return y;
}

/** 面子の組み合わせで決まる通常の役 */
function meldYaku(d, i, closed, ankou) {
  const y = [];
  const kou = d.melds.filter(m => m.k === 'k').map(m => m.t);
  const shun = d.melds.filter(m => m.k === 's').map(m => m.t);
  const down = han => (closed ? han : han - 1);          // 食い下がり
  kou.forEach(t => {                                     // 役牌（刻子。鳴いても1翻）
    if (t >= 31) y.push({ name: HONOR_NAMES[t - 27], han: 1 });
    if (t === 27 + roundWind()) y.push({ name: '場風 ' + WIND_NAMES[roundWind()], han: 1 });
    if (t === 27 + seatWind(i)) y.push({ name: '自風 ' + WIND_NAMES[seatWind(i)], han: 1 });
  });
  if (closed) {                                          // 同じ順子の組
    const pairs = Array.from(new Set(shun)).reduce((s, t) => s + Math.floor(shun.filter(u => u === t).length / 2), 0);
    if (pairs === 2) y.push({ name: '二盃口', han: 3 });
    else if (pairs === 1) y.push({ name: '一盃口', han: 1 });
  }
  const inAllSuits = list => list.some(t => t < 9 && list.includes(t + 9) && list.includes(t + 18));
  if (inAllSuits(shun)) y.push({ name: '三色同順', han: down(2) });
  if (inAllSuits(kou)) y.push({ name: '三色同刻', han: 2 });
  if ([0, 9, 18].some(b => [0, 3, 6].every(k => shun.includes(b + k)))) y.push({ name: '一気通貫', han: down(2) });
  if (kou.length === 4) y.push({ name: '対々和', han: 2 });
  if (ankou === 3) y.push({ name: '三暗刻', han: 2 });
  if (d.melds.filter(m => m.kan).length === 3) y.push({ name: '三槓子', han: 2 });
  if (kou.filter(t => t >= 31).length === 2 && d.pair >= 31) y.push({ name: '小三元', han: 2 });
  // チャンタ・純チャン：全部の面子と雀頭にヤオチュウ牌（順子なしは混老頭になる）
  const edge = m => (m.k === 'k' ? isYaochu(m.t) : numOf(m.t) === 0 || numOf(m.t) === 6);
  if (shun.length > 0 && isYaochu(d.pair) && d.melds.every(edge)) {
    const honor = isHonor(d.pair) || kou.some(isHonor);
    y.push(honor ? { name: 'チャンタ', han: down(2) } : { name: '純チャン', han: down(3) });
  }
  return y;
}

/** プレイヤー i が winTile でアガった場合の最高点の結果を返す。役がなければ null
 *  （手牌は副露を除いた 3n+1 枚。副露があれば門前役・ピンフ・七対子・国士無双は付かない） */
function evaluate(i, winTile, isTsumo) {
  const p = R.players[i];
  const cnt = toCounts(p.hand);
  cnt[winTile]++;
  const closed = isClosed(p);                            // 門前か
  const full = cnt.slice();                              // 副露の牌も含めた全体（ドラ・タンヤオ用）
  p.melds.forEach(m => m.tiles.forEach(t => { full[t]++; }));
  const bonus = bonusHan(p, full);
  const base = situationYaku(p, closed, isTsumo);
  const first = closed && isTsumo && isFirstGo(i) ? [G.dealer === i ? '天和' : '地和'] : [];
  const cands = [];
  /** 候補を追加する。役満があれば役満だけを数える */
  const add = (yakuman, yaku, fu) => {
    const ym = first.concat(yakuman);
    if (ym.length > 0) cands.push(makeResult(i, ym.map(name => ({ name, han: 13 })), 0, [], isTsumo, ym.length));
    else cands.push(makeResult(i, base.concat(yaku), fu, bonus, isTsumo, 0));
  };
  if (closed && isKokushi(cnt)) add(['国士無双'], [], 0);
  const common = tileYaku(full, closed), commonYm = tileYakuman(full);
  if (closed && isChiitoi(cnt)) add(commonYm, [{ name: '七対子', han: 2 }].concat(common), 25);
  if (closed && isChuuren(cnt)) commonYm.push('九蓮宝燈');
  // 4面子1雀頭（分解と待ちの解釈の全組み合わせから最高点を採用）
  const opens = openMelds(p);
  for (const d0 of decompose(cnt)) {
    const wts = waitTypes(d0, winTile);                  // 待ちの解釈は手の内の面子だけで判断する
    const d = { pair: d0.pair, melds: d0.melds.concat(opens) };
    for (const wt of wts) {
      const { fu, pinfu } = calcFu(d, wt, i, isTsumo);
      const ankou = countAnkou(d, wt, isTsumo);
      const y = common.concat(pinfu ? [{ name: 'ピンフ', han: 1 }] : [], meldYaku(d, i, closed, ankou));
      add(commonYm.concat(meldYakuman(d, ankou)), y, fu);
    }
  }
  let best = null;
  for (const r of cands) {
    if (!r) continue;
    if (!best || r.total > best.total || (r.total === best.total && r.han > best.han)) best = r;
  }
  return best;
}
