'use strict';
/* PWA（manifest・アイコン・Service Worker のキャッシュ一覧とバージョン）のテスト */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./helper');

const read = f => fs.readFileSync(path.join(ROOT, f));
const sw = read('sw.js').toString();
const assets = Array.from(sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g), m => m[1]);
const manifest = JSON.parse(read('manifest.webmanifest'));

test('manifest の内容とアイコンの大きさ', () => {
  const { name, short_name, display, orientation, theme_color } = manifest;
  assert.deepStrictEqual([name, short_name, display, orientation, theme_color], ['麻雀', '麻雀', 'standalone', 'landscape', '#0b5d3b']);
  assert.deepStrictEqual(manifest.icons.map(i => i.purpose + ' ' + i.sizes).sort(),
    ['any 192x192', 'any 512x512', 'maskable 192x192', 'maskable 512x512']);
  manifest.icons.forEach(i => {
    const png = read(i.src);
    assert.strictEqual(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), i.sizes, i.src);
  });
});

test('キャッシュ一覧は index.html・css/・js/ の全ファイルを含み、確認ページとテストは含まない', () => {
  const need = ['./', 'index.html', 'manifest.webmanifest']
    .concat(['css', 'js', 'icons'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).map(f => d + '/' + f)));
  assert.deepStrictEqual(assets.slice().sort(), need.sort());
});

test('キャッシュするファイルを変えたら VERSION も更新されている', () => {
  const hash = crypto.createHash('sha256');
  assets.filter(a => a !== './').forEach(a => hash.update(a).update(read(a)));
  const want = hash.digest('hex').slice(0, 8);
  assert.strictEqual(sw.match(/const VERSION = '([^']*)'/)[1], want, `sw.js の VERSION を '${want}' にしてください`);
});
