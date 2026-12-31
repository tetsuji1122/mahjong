'use strict';
/* 牌の基本ユーティリティ（牌コード・名前・牌のHTML生成）と共通ヘルパ */
/* ================================================================
 * シンプル麻雀（4人打ち・ポン／チー対応・カンなし）
 * 牌のコード： 0-8=萬子1-9, 9-17=筒子1-9, 18-26=索子1-9,
 *             27-30=東南西北, 31=白, 32=發, 33=中   （全34種）
 * ================================================================ */

const $ = id => document.getElementById(id);

/* ---------- 牌の基本ユーティリティ ---------- */
const WIND_NAMES = ['東', '南', '西', '北'];
const HONOR_NAMES = ['東', '南', '西', '北', '白', '發', '中'];
const KANJI_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SUIT_CHAR = ['萬', '筒', '索'];

const isHonor = t => t >= 27;
const suitOf = t => (t < 27 ? Math.floor(t / 9) : 3); // 0萬 1筒 2索 3字
const numOf = t => t % 9;                              // 0〜8（数牌のみ有効）
const isTerminal = t => !isHonor(t) && (numOf(t) === 0 || numOf(t) === 8);
const isYaochu = t => isHonor(t) || isTerminal(t);
const YAOCHU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

/** 牌の名前（例：3萬、東） */
function tileName(t) {
  return isHonor(t) ? HONOR_NAMES[t - 27] : (numOf(t) + 1) + SUIT_CHAR[suitOf(t)];
}

/** 牌のHTML要素をCSSで生成する */
function tileEl(t, extraClass) {
  const d = document.createElement('div');
  d.className = 'tile' + (extraClass ? ' ' + extraClass : '');
  if (t < 0) { d.classList.add('back'); return d; }
  if (isHonor(t)) {
    const cls = ['wind', 'wind', 'wind', 'wind', 'haku', 'hatsu', 'chun'][t - 27];
    d.classList.add(cls);
    d.innerHTML = '<span class="h">' + HONOR_NAMES[t - 27] + '</span>';
  } else {
    d.classList.add(['man', 'pin', 'sou'][suitOf(t)]);
    // 萬子は漢数字＋萬、それ以外は算用数字＋筒/索
    const top = suitOf(t) === 0 ? KANJI_NUM[numOf(t)] : String(numOf(t) + 1);
    d.innerHTML = '<span class="n">' + top + '</span><span class="s">' + SUIT_CHAR[suitOf(t)] + '</span>';
  }
  return d;
}

/** 配列（牌コード）を数え上げ配列(34)にする */
function toCounts(tiles) {
  const c = new Array(34).fill(0);
  for (const t of tiles) c[t]++;
  return c;
}
