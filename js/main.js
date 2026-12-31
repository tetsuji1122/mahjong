'use strict';
/* 起動処理：イベント登録と開始画面の表示。このファイルは最後に読み込む */
$('btnLog').addEventListener('click', showLog);

window.addEventListener('resize', fitStage);
window.addEventListener('orientationchange', fitStage);
document.addEventListener('pointerup', unlockAudio);
fitStage();

// 起動
showMenu();
