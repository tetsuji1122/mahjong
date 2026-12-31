'use strict';
/* 設定と対局の保存・再開（localStorage。使えない環境では保存せずに動く） */
const SAVE_KEY = 'mahjong.save.v1', SETTINGS_KEY = 'mahjong.settings.v1';
const store = (() => { try { return window.localStorage || null; } catch (e) { return null; } })();

function storeGet(key) { try { return store ? store.getItem(key) : null; } catch (e) { return null; } }
function storeSet(key, value) { try { if (store) store.setItem(key, value); } catch (e) { /* 容量不足などは無視 */ } }
function storeRemove(key) { try { if (store) store.removeItem(key); } catch (e) { /* 無視 */ } }

/* ---------- 設定 ---------- */
const SPEEDS = { slow: 1.6, normal: 1, fast: 0.45 };     // CPUの待ち時間の倍率
const settings = { speed: 'normal', sound: 'on' };
(function loadSettings() {
  try {
    const s = JSON.parse(storeGet(SETTINGS_KEY)) || {};
    if (Object.keys(SPEEDS).includes(s.speed)) settings.speed = s.speed;
    if (s.sound === 'on' || s.sound === 'off') settings.sound = s.sound;
  } catch (e) { /* 壊れた設定は既定値のまま */ }
})();
const saveSettings = () => storeSet(SETTINGS_KEY, JSON.stringify(settings));

/* ---------- 対局 ---------- */
/** 自分の操作待ちか局の終了時に、対局をまるごと保存する（CPUの手番の途中は保存しない） */
function saveGame() {
  if (R.phase === 'busy') return;
  storeSet(SAVE_KEY, JSON.stringify({ G, R }, (k, v) => (v instanceof Set ? { set: Array.from(v) } : v)));
}
const clearSave = () => storeRemove(SAVE_KEY);

/** 保存した対局を読む。無いか壊れていれば null */
function readSave() {
  try {
    const s = JSON.parse(storeGet(SAVE_KEY), (k, v) => (v && Array.isArray(v.set) ? new Set(v.set) : v));
    return s && s.G && s.R && s.R.players.length === 4 ? s : null;
  } catch (e) { return null; }
}

/** 保存した場面から再開する。局の終了後なら結果画面を出す */
function resumeGame() {
  const s = readSave();
  if (!s) return false;
  G = s.G;
  R = s.R;
  render();
  if (R.over) showResult(G.log[G.log.length - 1]);
  return true;
}
