'use strict';
/* 開始画面と設定（設定は対局中のメニューにも出す） */

/** 設定の選択ボタン */
function settingsHtml() {
  const row = (label, key, opts) => '<div class="setting"><span>' + label + '</span><span>' + opts.map(([value, text]) =>
    '<button class="seg-btn' + (settings[key] === value ? ' on' : '') + '" data-key="' + key + '" data-value="' + value + '">' + text + '</button>').join('') +
    '</span></div>';
  return '<h3>設定</h3>' +
    row('CPUの速さ', 'speed', [['slow', 'ゆっくり'], ['normal', 'ふつう'], ['fast', '速い']]) +
    row('効果音', 'sound', [['on', 'あり'], ['off', 'なし']]);
}

function bindSettings(card) {
  card.querySelectorAll('.seg-btn').forEach(b => b.addEventListener('click', () => {
    settings[b.dataset.key] = b.dataset.value;
    saveSettings();
    b.parentNode.querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('on', x === b));
    if (b.dataset.key === 'sound') { unlockAudio(); playSound('call'); }
  }));
}

/** 開始画面。中断した対局があれば続きから始められる */
function showMenu() {
  const saved = readSave();
  let h = '<h2>シンプル麻雀</h2>';
  if (saved) {
    const g = saved.G;
    h += '<button class="btn" id="btnResume">続きから（' + WIND_NAMES[g.windIdx] + (g.kyokuNum + 1) + '局・' + g.scores[0] + '点）</button>' +
      '<h3>新しく始める（中断した対局は消えます）</h3>';
  }
  $('menuCard').innerHTML = h + newGameButtons() + settingsHtml();
  bindNewGameButtons();
  bindSettings($('menuCard'));
  if (saved) $('btnResume').addEventListener('click', () => { closeMenu(); resumeGame(); });
  $('menuModal').classList.add('show');
}

function closeMenu() {
  $('menuModal').classList.remove('show');
  $('menuCard').innerHTML = '';
}
