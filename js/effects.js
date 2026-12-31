'use strict';
/* 演出：発声の文字（ポン・リーチ・ロンなど）と効果音（音声ファイルを使わずその場で合成） */

/** プレイヤー i の席の前に発声を大きく表示する。消えるのはCSSアニメーション */
function announce(i, text) {
  const el = $('callout');
  el.className = '';
  void el.offsetWidth;                         // 同じアニメーションを最初から再生させる
  el.textContent = text;
  el.className = 'show p' + i + (text === 'ロン' || text === 'ツモ' ? ' win' : '');
}

let audio = null;
/** ブラウザの制限で、音は画面に触れた後でないと鳴らせない */
function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || settings.sound !== 'on') return;
  if (!audio) audio = new Ctx();
  if (audio.state === 'suspended') audio.resume();
}

// 音の並び：[周波数Hz, 開始秒, 長さ秒, 音量]
const SOUNDS = {
  discard: [[1100, 0, 0.04, 0.12], [420, 0, 0.06, 0.16]],
  call: [[520, 0, 0.1, 0.14], [700, 0.08, 0.14, 0.14]],
  riichi: [[660, 0, 0.12, 0.14], [880, 0.12, 0.25, 0.14]],
  win: [[523, 0, 0.18, 0.14], [659, 0.13, 0.18, 0.14], [784, 0.26, 0.2, 0.14], [1047, 0.4, 0.5, 0.14]],
  draw: [[440, 0, 0.2, 0.12], [330, 0.2, 0.35, 0.12]],
};

function playSound(name) {
  if (settings.sound !== 'on' || !audio || audio.state !== 'running') return;
  SOUNDS[name].forEach(([freq, at, len, vol]) => {
    const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + at;
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + len);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + len);
  });
}
