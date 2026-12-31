'use strict';
/* 局の進行（ツモ・打牌・ロン判定・手番、自分の操作） */
/** 手番のプレイヤーがツモる */
function drawTile() {
  if (R.wall.length === 0) { ryukyoku(); return; } // 山がなくなったら流局
  R.players[R.turn].drawn = R.wall.pop();
  startTurn(R.turn);
}

/** ツモった後の手番を始める（嶺上牌も共通） */
function startTurn(i) {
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
  p.ippatsu = false;                    // 一発は自分の次の打牌まで
  if (riichi) p.doubleRiichi = isFirstGo(i);
  p.river.push({ t, riichi: !!riichi });
  if (riichi) { p.riichi = true; R.riichiPending = true; } // 供託はロンされないと決まってから（payRiichi）
  R.last = { p: i, t };
  R.kuikae = null;        // 食い替え禁止は鳴いた直後の打牌だけ
  R.ronPassed = false;    // ロン見送りの記録は打牌ごとにリセット
  R.riichiMode = null;
  R.canTsumo = false;
  R.kanCand = [];
  R.rinshan = false;
  R.phase = 'busy';
  playSound(riichi ? 'riichi' : 'discard');
  if (riichi) announce(i, 'リーチ');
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
    if (!res || isFuriten(j)) {               // 役なし・フリテンはロン不可
      const p = R.players[j];
      if (waitsOf(p.hand, p.melds).includes(t)) p.passFuriten = true; // 待ち牌を逃したのでフリテン
      continue;
    }
    if (j === 0) {                            // 自分：ロンするか選ばせる
      R.phase = 'myRon';
      R.ronCtx = { from, t, off: k + 1, res };
      render();
      return;
    }
    win(j, res, false, from, t);              // CPUは必ずロン
    return;
  }
  R.players.forEach(q => { if (q.riichi) q.passed.push(t); });     // リーチ者に通った牌
  if (R.chankan) { R.chankan = false; drawRinshan(from); return; } // 槍槓が無ければ嶺上牌へ
  payRiichi(from);                            // ロンが無ければリーチ成立
  const reason = abortReason();
  if (reason) { abortRound(reason); return; }
  checkCall(from, t);                         // 続けて鳴きを判定
}

/** リーチ成立：宣言牌がロンされなかったときに1000点を供託する */
function payRiichi(i) {
  if (!R.riichiPending) return;
  R.riichiPending = false;
  R.players[i].ippatsu = true;
  G.scores[i] -= 1000;
  G.pot += 1000;
}

/* ================================================================
 * 鳴き（ポン・大明槓・チー）。優先順位：ロン＞ポン・カン＞チー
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

/** プレイヤー j が捨て牌 t を大明槓できるか（同じ牌が3枚。このときは必ずポンもできる） */
function canMinkan(j, t) {
  const p = R.players[j];
  return !p.riichi && R.kans < 4 && toCounts(p.hand)[t] === 3;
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
    R.callCtx = { from, t, pon: ponner === 0, kan: canMinkan(0, t), chi: myChi };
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

/** 鳴きの実行：副露を作り、鳴いた人の手番にして1枚切らせる（ツモらない。大明槓だけは嶺上牌をツモる）。
 *  combo はチーで手牌から使う [a, b]（ポン・カンは null） */
function doCall(j, type, from, t, combo) {
  const p = R.players[j];
  announce(j, { pon: 'ポン', chi: 'チー', minkan: 'カン' }[type]);
  playSound('call');
  const used = type === 'pon' ? [t, t] : type === 'minkan' ? [t, t, t] : combo;
  used.forEach(u => { p.hand.splice(p.hand.indexOf(u), 1); });
  const src = R.players[from];
  src.river[src.river.length - 1].called = true;   // 河からは消す（フリテン判定では捨て牌として残す）
  let tiles, calledIdx;
  if (type !== 'chi') {
    tiles = [t].concat(used);
    calledIdx = ({ 3: 0, 2: 1, 1: tiles.length - 1 })[(from - j + 4) % 4]; // 上家=左・対面=真ん中・下家=右
  } else {
    tiles = [t, combo[0], combo[1]];               // 鳴いた牌を左（上家側）に横向きで置く
    calledIdx = 0;
  }
  breakFirstGo();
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
  R.kanCand = [];
  if (type === 'minkan') { R.kuikae = null; drawRinshan(j); return; }
  if (j === 0) {
    R.phase = 'myDiscard';
    render();
  } else {
    R.phase = 'busy';
    render();
    later(cpuTurn, 700);
  }
}

/** 鳴き・カンで第一巡と一発は消える */
function breakFirstGo() {
  R.firstGo = false;
  R.players.forEach(q => { q.ippatsu = false; });
}

/* ================================================================
 * カン（暗槓・加槓）と嶺上牌
 * ================================================================ */

/** 手番の i が暗槓・加槓できる牌。鳴いた直後・山が無いとき・5回目は不可 */
function selfKans(i) {
  const p = R.players[i];
  if (p.drawn === null || R.wall.length === 0 || R.kans >= 4) return [];
  if (p.riichi) return canRiichiKan(p) ? [p.drawn] : [];
  const cnt = toCounts(p.hand.concat([p.drawn]));
  const pons = p.melds.filter(m => m.type === 'pon').map(m => m.called);
  return cnt.map((n, t) => t).filter(t => cnt[t] === 4 || (cnt[t] === 1 && pons.includes(t)));
}

/** リーチ後の暗槓：ツモった牌に限り、どの待ち・どの分け方でもその牌が刻子のとき（待ちも手の形も変わらない）だけ */
function canRiichiKan(p) {
  const cnt = toCounts(p.hand), t = p.drawn;
  if (cnt[t] !== 3) return false;
  return waitsOf(p.hand, p.melds).every(w => {
    const c = cnt.slice();
    c[w]++;
    return decompose(c).every(d => d.melds.some(m => m.k === 'k' && m.t === t));
  });
}

/** 暗槓・加槓の実行。加槓は他家の槍槓を判定してから嶺上牌をツモる */
function doSelfKan(i, t) {
  announce(i, 'カン');
  playSound('call');
  const p = R.players[i];
  p.hand.push(p.drawn);
  p.drawn = null;
  const ankan = toCounts(p.hand)[t] === 4;
  p.hand = sortHand(p.hand.filter(u => u !== t));
  R.phase = 'busy';
  R.riichiMode = null;
  R.riichiCand = null;
  R.canTsumo = false;
  R.kanCand = [];
  R.notice = null;
  if (ankan) {
    p.melds.push({ type: 'ankan', tiles: [t, t, t, t], calledIdx: -1, from: null, called: null });
    drawRinshan(i);
    return;
  }
  const m = p.melds.find(x => x.type === 'pon' && x.called === t);
  m.type = 'kakan';
  m.tiles = [t, t, t, t];
  if (m.calledIdx === 2) m.calledIdx = 3;        // 下家から鳴いた牌は右端
  R.ronPassed = false;
  R.chankan = true;
  render();
  checkRon(i, t, 1);
}

/** 嶺上牌をツモる。王牌は山の反対側から1枚補充して14枚を保ち、カンドラをすぐめくる */
function drawRinshan(i) {
  breakFirstGo();
  R.players[i].drawn = R.dead[R.kans];
  R.dead[R.kans] = R.wall.shift();
  R.kans++;
  R.dora.push(R.dead[4 + R.kans]);
  R.ura.push(R.dead[9 + R.kans]);
  R.rinshan = true;
  R.notice = null;
  R.turn = i;
  startTurn(i);
}

/* ================================================================
 * 途中流局
 * ================================================================ */

/** 九種九牌を宣言できるか（第一巡のツモ番で、ヤオチュウ牌が9種類以上） */
function canKyushu(i) {
  const p = R.players[i];
  if (p.drawn === null || !isFirstGo(i)) return false;
  const cnt = toCounts(p.hand.concat([p.drawn]));
  return YAOCHU.filter(t => cnt[t] > 0).length >= 9;
}

/** 打牌がロンされなかったときの途中流局の理由（なければ null） */
function abortReason() {
  const first = R.players.map(p => p.river.length === 1 ? p.river[0].t : -1);
  if (R.firstGo && first[0] >= 27 && first[0] <= 30 && first.every(t => t === first[0])) return '四風連打';
  if (R.players.every(p => p.riichi)) return '四家立直';
  const oneOwner = R.players.some(p => p.melds.filter(m => m.tiles.length === 4).length === 4);
  if (R.kans === 4 && !oneOwner) return '四槓散了';  // 1人で4回なら四槓子の権利があるので続行
  return null;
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
  R.riichiCand = (!me.riichi && isClosed(me) && G.scores[0] >= 1000 && R.wall.length >= 4) ? riichiCandidates(0) : null; // 鳴いた手はリーチ不可
  R.kanCand = selfKans(0);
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
