// 純數值（不依賴 Three.js）：車輛尺寸、月台、橫向軌位、折返線（袋狀軌／折返器）、限速區。
export const CAR_L=24,GAP=.6,N_CARS=6,BOGIE=8.3,TRAIN_LEN=N_CARS*CAR_L+(N_CARS-1)*GAP,HALF=TRAIN_LEN/2; // 列車全長 148 m
export const DOORS=[-9,-3,3,9],DOOR_W=1.4,GATE_W=1.8;
export const PL=215,BASE_X=2,ISLAND_X=6.25;                       // 月台長 190 m；雙線中心距 ±2 m；島式月台站軌道外擴至 ±6.25 m
export const PK_START=PL/2+10,PK_BLEND=130,PK_STOP=PK_START+PK_BLEND+TRAIN_LEN+15; // 折返線：月台端外 10 m 起岔、90 m 內併入中央折返軌、列車尾部需完全離開岔口
export const PK_X=4;                                               // 有折返線的區段：兩側正線外擴到 ±4 m，中央折返軌與正線間距 4 m（不再擠在一起）
// 折返點：[車站序號, 折返線所在方向, 折返軌橫向位置 px, 車廠股道數]：淡水（轉折軌）、北投（車廠，位於右側 -26 m、另有 3 條股道）、大安（袋狀軌）、R01
// 北投站配置方向：true＝由主線南行視角（面向 +s、往象山）看，左→右依序為 月台1|1號軌|2號軌|月台2/3|3號軌|4號軌|月台4；false＝鏡像（月台1 在西、月台4 在東，並模擬奇岩–復興崗左側通行）
export const BEITOU_MIRROR=true;
export const DEPOT_PX=BEITOU_MIRROR?30:-30;   // 北投機廠股道在主線的哪一側（與支線相反側）
// 折返點 [車站序號, 到站方向, 折返軌橫向位置 px, 車廠股道數, 出廠軌道 lane, 型式]：淡水＝站前橫渡線（xover，列車在月台換端後經橫渡線轉到另一軌）、北投機廠＝復興崗北側的地面車廠（3 條股道，區間車從這裡折返後走 2號軌進月台2）、大安／R01＝尾軌（袋狀軌，模擬）
export const SITE_DEFS=[[0,-1,0,0,undefined,'xover'],[5,-1,DEPOT_PX,3,2],[23,1],[27,1,0,0,undefined,'xover']],SITE_DEFS_B=[];   // 淡水、R01：站前橫渡線；大安：尾軌（袋狀軌）；北投機廠：復興崗北側   // 支線為單線，兩端直接換端折返   // B：新北投支線兩端折返
const sm=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export const sitesFor=(centers,defs=SITE_DEFS)=>defs.map(([idx,dir,px=0,yard=0,outLane,type])=>({idx,dir,c:centers[idx],px,yard,outLane,type,sd:-dir}));   // sd：橫渡線在月台的哪一側（-到站方向）
// 車門開哪一側（+1 左、-1 右，相對列車行進方向）：島式=左；側式=右；北投 [月台3, 月台1, 月台2]；單線支線依方向
export const sideFor=(layout,lane,dir)=>layout==='island'?1:layout==='beitou'?(BEITOU_MIRROR?[1,-1,-1]:[-1,1,1])[lane]:layout==='single'?(BEITOU_MIRROR?(dir>0?1:-1):(dir>0?-1:1)):layout==='singleisland'?(dir>0?1:-1):-1;
export function gateZ(){const z=[];for(let k=0;k<N_CARS;k++){const zc=HALF-(k*(CAR_L+GAP)+CAR_L/2);for(const d of DOORS)z.push(zc+d);}return z.sort((a,b)=>a-b);}
// 軌道中心橫向位置 x（+X = 沿 +s 方向的左側）。lane 0 = A 線（往 +s、靠右行駛 x<0），lane 1 = B 線（往 -s，x>0）
export function laneX(lane,s,stn,sites=[]){let w=BASE_X;
  for(const st of stn)if(st.layout==='beitou'&&s>st.c-BT_H*2-280&&s<st.c+BT_H*2+270){   // 北投：奇岩–復興崗為「左側通行」（維基百科），前後各一處渡線交叉換邊
    const c=st.c,w=-1+2*(sm((s-(c-BT_N-BT_H))/(2*BT_H))-sm((s-(c+BT_S-BT_H))/(2*BT_H))),d=Math.abs(s-c),f=d<PL/2+120?1-sm((d-PL/2)/120):0;   // w：-1 右側通行 → +1 左側通行
    if(BEITOU_MIRROR)return lane===0?-(BASE_X+4.25*f):lane===1?BASE_X+8.25*f:-BASE_X+8.25*f;   // 面向南行：東→西 = 月台1 | 1號軌(往淡水) | 2號軌 | 月台2/3 | 3號軌(往象山)
    const rh=lane===1?BASE_X:-BASE_X,lh=lane===0?BASE_X+4.25*f:lane===1?-(BASE_X+8.25*f):BASE_X-8.25*f;   // 站內（西→東）：月台1 | 1號軌(往淡水) | 2號軌 | 月台2/3 | 3號軌(往象山) | 4號軌(支線)
    return (1+w)/2*lh+(1-w)/2*rh;}
  for(const st of stn)if(st.layout==='island'){const d=Math.abs(s-st.c);if(d<215)w=Math.max(w,BASE_X+(ISLAND_X-BASE_X)*(1-sm((d-95)/120)));}
  for(const k of sites){if(k.yard||k.type==='xover')continue;const e=(s-k.c)*k.dir;if(e>PL/2&&e<PK_STOP+300)w=Math.max(w,BASE_X+(PK_X-BASE_X)*sm((e-PL/2)/60)*(1-sm((e-(PK_STOP+30))/120)));}
  return lane===1?w:-w;}   // lane 2（北投 2 號軌）在遠離車站處與 A 線併軌
export function connX(lane,s,site,stn,sites=[]){const e=(s-site.c)*site.dir,k=sm((e-PK_START)/PK_BLEND);return laneX(lane,s,stn,sites)*(1-k)+(site.px||0)*k;}
export const XO_LEN=120;   // 淡水站前橫渡線長度（月台端外 10 m 起）
export const BT_N=400,BT_S=390,BT_H=120;   // 北投南北兩處交叉換邊的中心（距站中心）與半長
export const FLY_H=7.5,FLY_L=280;   // 北投前後兩處左右換邊為「立體交叉」：南行軌在交叉處抬高 7.5 m 跨過北行軌（縱坡最大約 4%）
export function laneY(lane,s,stn){if(lane===1||BEITOU_MIRROR)return 0;let y=0;for(const st of stn)if(st.layout==='beitou')for(const cc of[st.c-BT_N,st.c+BT_S]){const d=Math.abs(s-cc);if(d<FLY_L)y=Math.max(y,FLY_H*(1-sm(d/FLY_L)));}return y;}
export const xoZone=k=>{const lo=k.sd>0?k.c+PL/2+10:k.c-PL/2-10-XO_LEN;return {lo,hi:lo+XO_LEN};};
export function xoverX(k,from,s,laneFn){const e=k.sd*(s-k.c)-(PL/2+10),t=sm(e/XO_LEN);return laneFn(from,s)+(laneFn(1-from,s)-laneFn(from,s))*t;}
export function crossZones(stn){const z=[];for(const st of stn)if(st.layout==='beitou')for(const cc of[st.c-BT_N,st.c+BT_S])z.push({lo:cc-BT_H,hi:cc+BT_H,cross:true});return z;}
// 單線支線：北投月台4 為單線側式（軌位 0）；新北投為島式 2 股道（lane0 供營運、lane1 備用），僅在月台附近外擴
export function laneXSingle(lane,s,stn){for(const st of stn)if(st.layout==='singleisland'){const d=Math.abs(s-st.c);if(d<PL/2+120){const f=1-sm((d-PL/2)/120);return (lane===0?-1:1)*ISLAND_X*f;}}return 0;}
export function limitFor(s,dir,centers){for(const c of centers){const a=dir>0?c-450:c-150,b=dir>0?c+150:c+450;if(s>=a&&s<=b)return 45/3.6;}return 80/3.6;}
export function zonesU(cu){const z=[[0,80/3.6]];for(const c of cu){z.push([c-450,45/3.6],[c+150,80/3.6]);}return z;}
// 軌道高程（相對高架軌面 y=0；地面 GROUND_Y=-8）：高架 0、平面（地面層）-7.1、地下 -22
export const LEVEL={elevated:0,ground:-7.1,underground:-17};   // 地下軌面（模擬值；離地面 9 m，隧道頂覆土約 2.5 m）
