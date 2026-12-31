'use strict';
/* PWAのアイコンを牌のSVG（js/tile-svg.js の「中」）から生成して icons/ に保存する。
 * 使い方: node tools/make-icons.js （Chromium は CHROMIUM_PATH、未指定なら playwright-core の既定） */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'icons');
const GREEN = '#0b5d3b';                       // 卓の緑（css/base.css の #stage）
const CHUN = 33;                               // 牌コード：中

/** ページ内でアイコンのSVGを作る。maskable は全面を塗り、牌を安全領域（中央の直径80%の円）に収める */
function iconSvg({ size, maskable, green, tile }) {
  const w = size * (maskable ? 0.42 : 0.56), h = w * 1.4, edge = w * 0.09;
  const x = (size - w) / 2, y = (size - h - edge) / 2, r = w * 0.12;
  const rect = (top, fill) => `<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" style="display:block">` +
    `<rect width="${size}" height="${size}" rx="${maskable ? 0 : size * 0.18}" fill="${green}"/>` +
    rect(y + edge, '#c9b77c') + rect(y, '#fffdf4') +
    `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 100 140">${TileSVG.face(tile)}</svg></svg>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage();
  await page.setContent('<!DOCTYPE html><meta charset="UTF-8"><body style="margin:0"></body>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'js/tile-svg.js'), 'utf8') + '\nwindow.TileSVG = TileSVG;' });
  for (const size of [192, 512]) {
    for (const maskable of [false, true]) {
      const file = `${maskable ? 'maskable' : 'icon'}-${size}.png`;
      await page.setViewportSize({ width: size, height: size });
      const svg = await page.evaluate(iconSvg, { size, maskable, green: GREEN, tile: CHUN });
      await page.evaluate(s => { document.body.innerHTML = s; }, svg);
      await page.screenshot({ path: path.join(OUT, file), omitBackground: true });
      console.log('icons/' + file);
    }
  }
  await browser.close();
})();
