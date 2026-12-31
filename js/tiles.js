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

/** 牌のHTML要素を生成する（絵柄は tile-svg.js のSVG）。t<0 は裏牌。
 *  extraClass に bold を含めると、小さい牌向けの太い絵柄になる */
const SVG_URL = {};                   // 絵柄ごとのデータURI。SVGを直接並べるより描画がずっと軽い
function tileEl(t, extraClass) {
  const d = document.createElement('div');
  d.className = 'tile' + (extraClass ? ' ' + extraClass : '');
  if (t < 0) d.classList.add('back');
  else if (isHonor(t)) d.classList.add(['wind', 'wind', 'wind', 'wind', 'haku', 'hatsu', 'chun'][t - 27]);
  else d.classList.add(['man', 'pin', 'sou'][suitOf(t)]);
  const bold = /\bbold\b/.test(extraClass || '');
  const key = t + (bold ? 'b' : '');
  const label = t < 0 ? '裏' : tileName(t);
  if (!SVG_URL[key]) SVG_URL[key] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TileSVG.svg(t, label, bold));
  const img = document.createElement('img');
  img.src = SVG_URL[key];
  img.alt = label;
  img.draggable = false;
  d.appendChild(img);
  return d;
}

/** 配列（牌コード）を数え上げ配列(34)にする */
function toCounts(tiles) {
  const c = new Array(34).fill(0);
  for (const t of tiles) c[t]++;
  return c;
}
