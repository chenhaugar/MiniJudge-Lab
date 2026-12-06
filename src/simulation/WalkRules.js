// 乘客模式的行走規則（不依賴 Three.js，可單獨測試）。座標：u = 離軌道中心線朝月台側的距離（月台與車廂共用）、z = 沿軌道方向。
export const WALL_U=1.7,PSD_U=1.95,AISLE=1.35,BOARD_V=1.1;   // 上車後站位 BOARD_V（在車內，避免剛上車又被判定走出）
// 月台上：月台門關閉或不在門洞範圍時，無法穿越月台門；通過開啟的門洞後，停在「月台門與車門之間」(u<PSD_U)
export function platStep(nu,nz,c){
  nz=Math.max(-c.zHalf,Math.min(c.zHalf,nz));
  const inGate=c.open>.6&&c.gates.some(g=>Math.abs(nz-g)<c.gateHalf-.15);
  if(nu<PSD_U+.15){if(!inGate)nu=PSD_U+.15;else nu=Math.max(nu,WALL_U+.1);}   // 門洞外 → 被擋回月台側；門洞內 → 不可穿過車體側牆
  return [Math.min(nu,c.uMax),nz];
}
// 車廂內：v = 朝車門側的橫向位置（對側牆為負）、z = 沿車廂。車門開啟時才可從門洞走出；回傳 exit=true 表示走出車廂
export function carStep(nv,nz,c){
  let cross=0;if(Math.abs(nv)<.55&&nz<-c.half&&c.hasNext)cross=-1;else if(Math.abs(nv)<.55&&nz>c.half&&c.hasPrev)cross=1;   // 貫通道：-1 往後一節車廂、+1 往前一節
  nz=Math.max(-c.half,Math.min(c.half,nz));let exit=false;
  if(nv>AISLE){if(c.open>.6&&c.doors.some(d=>Math.abs(nz-d)<c.doorHalf-.1)){if(nv>WALL_U+.06)exit=true;}else nv=AISLE;}
  return [Math.max(nv,-AISLE),nz,exit,cross];
}
// 在月台門與車門之間（threshold）想進車廂：車門開啟且對準車門才可上車
export function canBoard(u,z,doors,open,doorHalf){return open>.6&&u<=WALL_U+.3&&doors.some(d=>Math.abs(z-d)<doorHalf-.1);}
