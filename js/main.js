'use strict';
/* 起動処理：イベント登録と最初の対局開始。このファイルは最後に読み込む */
$('btnLog').addEventListener('click', showLog);

window.addEventListener('resize', fitStage);
window.addEventListener('orientationchange', fitStage);
fitStage();

// 起動
newGame();
