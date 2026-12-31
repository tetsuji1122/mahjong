'use strict';
/* 画面サイズへの自動フィット */
/* ================================================================
 * 画面サイズへの自動フィット
 * 論理サイズ（高さ800・幅は画面比率に合わせ1000〜1500）のステージを
 * 画面に収まるよう拡大縮小し、余った分は中央に寄せる
 * ================================================================ */
const STAGE_H = 800, STAGE_MIN_W = 1000, STAGE_MAX_W = 1500;
function fitStage() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const w = Math.min(STAGE_MAX_W, Math.max(STAGE_MIN_W, Math.round(STAGE_H * vw / vh)));
  const scale = Math.min(vw / w, vh / STAGE_H);
  const st = $('stage');
  st.style.width = w + 'px';
  st.style.height = STAGE_H + 'px';
  st.style.left = ((vw - w * scale) / 2) + 'px';
  st.style.top = ((vh - STAGE_H * scale) / 2) + 'px';
  st.style.transform = 'scale(' + scale + ')';
}
