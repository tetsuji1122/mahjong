'use strict';
/* 牌の絵柄をSVGで描く（外部ライブラリ・画像なし）。牌コードは tiles.js と同じ 0〜33、-1 は裏牌。
 * 絵柄の座標系は 100×140。牌の本体（白地・角丸・厚み）はCSS側（.mj）で描く。
 * ゲーム本体（tiles.js の tileEl）と tiles-preview.html が使う。bold は小さく表示する牌向け（筒子・索子を太くする） */
const TileSVG = (() => {
  const R = '#c4202b', B = '#17489c', G = '#137a3a', K = '#181818', W = '#fffdf4';
  const FONT = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", serif';

  const circle = (cx, cy, r, fill, extra) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${extra || ''}/>`;
  const text = (ch, y, size, color, extra) =>
    `<text x="50" y="${y}" font-family='${FONT}' font-size="${size}" font-weight="900" fill="${color}"` +
    ` text-anchor="middle" dominant-baseline="central"${extra || ''}>${ch}</text>`;

  /* ---------- 筒子 ---------- */
  /** 丸1個：濃い輪郭 → 色の輪 → 白い輪 → 中心の点 */
  const pin = (cx, cy, r, color, bold) => bold
    ? circle(cx, cy, r, color) + circle(cx, cy, r * 0.5, W) + circle(cx, cy, r * 0.27, color)
    : circle(cx, cy, r - 0.8, color, ` stroke="${K}" stroke-width="1.6"`) +
    circle(cx, cy, r * 0.64, W) + circle(cx, cy, r * 0.34, color);

  /** 1筒：大きな飾り丸 */
  function bigPin() {
    let s = circle(50, 70, 44, G, ` stroke="${K}" stroke-width="2"`) + circle(50, 70, 35, W);
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6;
      s += circle((50 + 29 * Math.cos(a)).toFixed(1), (70 + 29 * Math.sin(a)).toFixed(1), 4.2, B);
    }
    return s + circle(50, 70, 20, R, ` stroke="${K}" stroke-width="1.6"`) +
      circle(50, 70, 12, W) + circle(50, 70, 6, R);
  }

  // 数字ごとの [丸の半径, [[x, y, 色], ...]]
  const PINS = {
    2: [23, [[50, 36, G], [50, 104, B]]],
    3: [20, [[23, 28, B], [50, 70, R], [77, 112, G]]],
    4: [21, [[27, 35, B], [73, 35, G], [27, 105, G], [73, 105, B]]],
    5: [19, [[23, 30, B], [77, 30, G], [50, 70, R], [23, 110, G], [77, 110, B]]],
    6: [19, [[28, 27, G], [72, 27, G], [28, 76, R], [72, 76, R], [28, 116, R], [72, 116, R]]],
    7: [15, [[19, 18, G], [50, 33, G], [81, 48, G], [29, 85, R], [71, 85, R], [29, 119, R], [71, 119, R]]],
    8: [16, [[28, 20, B], [72, 20, B], [28, 53, B], [72, 53, B], [28, 87, B], [72, 87, B], [28, 120, B], [72, 120, B]]],
    9: [15.5, [[18, 28, B], [50, 28, B], [82, 28, B], [18, 70, R], [50, 70, R], [82, 70, R],
      [18, 112, G], [50, 112, G], [82, 112, G]]],
  };

  // bold のときの丸の半径（隣と重ならない範囲で大きくする）
  const BOLD_R = { 2: 25, 3: 22, 4: 23, 5: 21, 6: 20.5, 7: 16.5, 8: 16.5, 9: 16 };

  /* ---------- 索子 ---------- */
  /** 竹1本：両端と中央の節、縦のつや。deg は傾き（時計回り）、wide は太さの倍率 */
  function stick(cx, cy, h, color, deg, wide, line) {
    const top = cy - h / 2;
    const node = y => `<rect x="${cx - 8.5}" y="${y}" width="17" height="7" rx="3.5" fill="${color}"/>`;
    return `<g transform="translate(${cx} ${cy}) rotate(${deg || 0}) scale(${wide} 1) translate(${-cx} ${-cy})">` +
      `<rect x="${cx - 6}" y="${top + 2}" width="12" height="${h - 4}" fill="${color}"/>` +
      node(top) + node(cy - 3.5) + node(top + h - 7) +
      `<path d="M${cx} ${top + 8}V${cy - 5}M${cx} ${cy + 5}V${top + h - 8}" stroke="${W}" stroke-width="${line}"/></g>`;
  }

  // 数字ごとの [竹の長さ, [[x, y, 色, 傾き], ...], 太さの倍率]。本数が少ない牌ほど太くして小さい牌でも読めるようにする
  const SOUS = {
    2: [56, [[50, 37, B], [50, 103, G]], 1.8],
    3: [56, [[50, 37, B], [28, 103, G], [72, 103, G]], 1.7],
    4: [56, [[28, 37, B], [72, 37, G], [28, 103, G], [72, 103, B]], 1.7],
    5: [54, [[21, 37, G], [79, 37, B], [50, 70, R], [21, 103, B], [79, 103, G]], 1.4],
    6: [54, [[21, 37, G], [50, 37, G], [79, 37, G], [21, 103, B], [50, 103, B], [79, 103, B]], 1.4],
    7: [37, [[50, 24, R], [21, 70, G], [50, 70, B], [79, 70, G], [21, 115, G], [50, 115, B], [79, 115, G]], 1.4],
    8: [52, [[16, 37, G], [38, 37, G, -28], [62, 37, G, 28], [84, 37, G],
      [16, 103, B], [38, 103, B, 28], [62, 103, B, -28], [84, 103, B]], 1.1],
    9: [37, [[21, 27, G], [50, 27, R], [79, 27, G], [21, 70, G], [50, 70, R], [79, 70, G],
      [21, 113, G], [50, 113, R], [79, 113, G]], 1.4],
  };

  // bold のときの竹の太さの倍率
  const BOLD_W = { 2: 2.2, 3: 2.1, 4: 2.1, 5: 1.65, 6: 1.65, 7: 1.6, 8: 1.25, 9: 1.6 };

  /** 1索：鳥（簡略化） */
  function bird() {
    const feather = (deg, color) => `<g transform="rotate(${deg} 50 82)">` +
      `<ellipse cx="50" cy="111" rx="8" ry="23" fill="${color}"/>` + circle(50, 122, 4, W) + '</g>';
    return feather(42, G) + feather(-42, G) + feather(21, B) + feather(-21, B) + feather(0, R) +
      `<ellipse cx="50" cy="70" rx="24" ry="30" fill="${G}"/>` +
      `<path d="M34 62Q50 104 66 62Q50 76 34 62Z" fill="${B}"/>` +
      circle(50, 37, 18, G) +
      `<path d="M38 22L34 6L46 17L50 3L54 17L66 6L62 22Z" fill="${R}"/>` +
      circle(43, 35, 5, W) + circle(57, 35, 5, W) +
      circle(43, 35, 2.4, K) + circle(57, 35, 2.4, K) +
      `<path d="M44 44L56 44L50 57Z" fill="#e69a17" stroke="${K}" stroke-width="1"/>`;
  }

  /* ---------- 萬子・字牌・裏 ---------- */
  // 漢数字は明朝体の横線が細いので、同じ色の縁取りで太らせて「萬」と太さを揃える
  const man = n => text('一二三四五六七八九'[n - 1], 36, 70, R, ` stroke="${R}" stroke-width="3" stroke-linejoin="round"`) +
    text('萬', 104, 64, K);
  // 東南西北・白（二重の枠）・發・中
  const HONORS = [['東', K], ['南', K], ['西', K], ['北', K], null, ['發', G], ['中', R]];
  const frame = (x, y, rx) =>
    `<rect x="${x}" y="${y}" width="${100 - x * 2}" height="${140 - y * 2}" rx="${rx}" fill="none" stroke="${B}" stroke-width="8.5"/>`;
  const haku = frame(13, 15, 12) + frame(30, 32, 7);

  /** 裏牌：緑の斜め格子と枠 */
  function back() {
    let d = '';
    for (let k = -140; k <= 240; k += 20) d += `M${k} 0l140 140M${k} 0l-140 140`;
    return `<path d="${d}" stroke="#7fd1a4" stroke-width="2.2" opacity=".55" fill="none"/>` +
      '<rect x="10" y="10" width="80" height="120" rx="9" fill="none" stroke="#bfe8d0" stroke-width="3.5"/>';
  }

  /** 絵柄の中身（SVG要素の文字列） */
  function face(t, bold) {
    if (t < 0) return back();
    if (t >= 27) return t === 31 ? haku : text(HONORS[t - 27][0], 72, 88, HONORS[t - 27][1]);
    const n = t % 9 + 1, suit = Math.floor(t / 9);
    if (suit === 0) return man(n);
    if (n === 1) return suit === 1 ? bigPin() : bird();
    const [size, list, wide] = (suit === 1 ? PINS : SOUS)[n];
    return list.map(([x, y, c, deg]) => suit === 1 ? pin(x, y, bold ? BOLD_R[n] : size, c, bold)
      : stick(x, y, size, c, deg, bold ? BOLD_W[n] : wide, bold ? 1.6 : 2.4)).join('');
  }

  /** 牌1枚分の<svg>（文字列） */
  function svg(t, label, bold) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid ${t < 0 ? 'slice' : 'meet'}"` +
      ` role="img" aria-label="${label || ''}">${face(t, bold)}</svg>`;
  }

  /** 確認ページ用の牌1枚。大きさはCSS変数 --w / --h で指定する */
  function element(t, label, bold) {
    const el = document.createElement('div');
    el.className = t < 0 ? 'mj back' : 'mj';
    el.title = label || '';
    el.innerHTML = svg(t, label, bold);
    return el;
  }

  return { face, svg, element };
})();
