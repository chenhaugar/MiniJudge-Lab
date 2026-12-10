// metro-data.js — 淡水信義線全部車站／路線／營運資料（集中在此；每站仍有獨立設定物件）。
// 欄位：verified＝已由來源確認；unverified＝尚未確認或為模擬值；source＝來源代號；confidence＝資料可信程度（high 官方／medium 維基百科等二手整理／low 推估）。
// 規則：沒有可靠來源的工程細節一律列入 unverified，並標示為「模擬值」，不當成真實工程數據。
import {BEITOU_MIRROR} from './track/layout.js';
export const SOURCES={
  wikiLine:'https://zh.wikipedia.org/zh-tw/淡水信義線（站體型式、月台型式、站間距離；各版本數值偶有出入）',
  wikiBeitou:'https://zh.wikipedia.org/wiki/北投站（月台分配、左側通行、北投機廠連絡）',
  wikiXinbeitou:'https://zh.wikipedia.org/zh-tw/新北投站（高架二層、一島式月台、2 股道、單線往返）',
  wikiTamsui:'https://zh.wikipedia.org/wiki/捷運淡水站（高架二層、一島式月台、半高式月台門）',
  dortsBeitou:'https://ebook.dorts.gov.taipei/ebook/no7/files/basic-html/page105.html（捷運工程叢書：北投站為淡水線唯一四軌車站，一島式＋二側式月台，全長 168 m、寬 40 m）',
  dortsLine:'https://www.dorts.gov.taipei/cp.aspx?n=0ac527d5fc9e596a（捷運工程局：北投至新北投約 1.2 km；台大醫院–中正紀念堂約 1 km）',
  navitime:'https://transit.navitime.com/zh-tw/tw/line/00000120（站間距離，與維基數值不一致，僅在缺資料時採用）',
  udnHeadway:'https://udn.com/news/story/7323/9524901（北捷：淡水站平日上午尖峰班距平均約 5 分 30 秒）',
  uptogo:'https://uptogo.com.tw/旅遊/交通運輸/捷運北投站是什麼線？/（二手：月台1往淡水、2/3 島式往象山／大安、3月台為北投區間車起站、4月台為新北投支線）',
  user:'使用者提供（淡水為島式月台；北投月台配置；民權西路起為地下；北投–大安區間車；大安袋狀軌；淡水轉折軌；北投車廠）',
};
export const START_HEADING=.8; // 起始方向（約朝東南），x=東、z=南（線形為模擬值）
const SIM=['月台長度（模擬 215 m）','路線平面線形與轉角（模擬，非真實地理座標）','周邊環境與建築（模擬）'];
// g：與北側前一站的距離 (km)；gs：距離來源（wiki／dorts／navitime／derived／scaled）；type：elevated 高架／ground 平面／underground 地下；l：月台配置
const D=[
 {c:'R28',n:'淡水',g:null,type:'elevated',l:'island',th:'river',pre:480,pt:'島式（高架二層）',src:['wikiTamsui','user'],feat:['終點站','站前橫渡線折返（使用者提供）'],unv:['橫渡線實際位置與長度（本模擬：月台南端外 10–130 m，為模擬配置）']},
 {c:'R27',n:'紅樹林',g:1.69,gs:'navitime',gc:'low',type:'ground',l:'side',th:'mangrove',turn:-.05,pt:'側式'},
 {c:'R26',n:'竹圍',g:1.58,gs:'navitime',gc:'low',type:'ground',l:'side',turn:-.1,pt:'側式'},
 {c:'R25',n:'關渡',g:2.14,gs:'wiki',type:'ground',l:'side',th:'wetland',turn:0,pt:'側式'},
 {c:'R24',n:'忠義',g:.87,gs:'wiki',type:'ground',l:'side',turn:-.1,pt:'側式'},
 {c:'R23',n:'復興崗',g:1.45,gs:'wiki',type:'ground',l:'side',turn:-.1,pre:600,pt:'側式',feat:['北投機廠（地面，位於忠義–復興崗之間，鄰近本站）'],verifiedExtra:['北投機廠位於忠義與復興崗之間（路線圖／使用者提供）'],unv:['機廠範圍、方向與出入線實際位置（本模擬：本站北側 120–540 m，西側 3 條股道，為模擬配置）']},
 {c:'R22',n:'北投',g:1.61,gs:'wiki',type:'elevated',l:'beitou',turn:-.1,pre:560,post:450,pt:'混合式：一島式（月台2/3）＋二側式（月台1、4）',platformCount:'3 座月台體、4 個月台面',trackCount:4,len:168,src:['dortsBeitou','wikiBeitou','uptogo','user'],
   verifiedExtra:['4 股軌道（官方）','一島式＋二側式月台（官方）','車站全長 168 m、寬 40 m（官方）','月台1往淡水、月台4往新北投（單線往返）、2/3 月台為島式往象山'],
   feat:['高架混合式月台（台北捷運唯一）','奇岩–復興崗間為左側通行（維基）：本模擬目前依「面向南行左→右為月台1…月台4」配置，未還原左側通行（layout.js 的 BEITOU_MIRROR 可切換）','進入北投機廠的列車以月台1為終點、不載客（維基）'],
   unv:['渡線／道岔實際位置','區間車實際折返方式','區間車在北投終點後經正線北行至北投機廠折返（模擬）','月台實際長度']},
 {c:'R21',n:'奇岩',g:1.1,gs:'derived',gc:'low',realG:.76,type:'elevated',l:'island',turn:-.1,pt:'島式',unv:['與北投站距：實際約 0.76 km，本模擬放寬為 1.10 km，避免與北投站的交叉換邊區重疊（模擬調整）']},
 {c:'R20',n:'唭哩岸',g:.83,gs:'wiki',type:'elevated',l:'island',turn:-.1,pt:'島式'},
 {c:'R19',n:'石牌',g:1.26,gs:'wiki',type:'elevated',l:'island',turn:-.05,pt:'島式'},
 {c:'R18',n:'明德',g:.60,gs:'wiki',type:'elevated',l:'island',pt:'島式'},
 {c:'R17',n:'芝山',g:.88,gs:'wiki',type:'elevated',l:'island',pt:'島式'},
 {c:'R16',n:'士林',g:1.10,gs:'wiki',type:'elevated',l:'island',turn:-.1,pt:'島式'},
 {c:'R15',n:'劍潭',g:1.09,gs:'wiki',type:'elevated',l:'island',pt:'島式',unv:['特殊懸吊式屋頂建築尚未建模']},
 {c:'R14',n:'圓山',g:1.52,gs:'wiki',type:'elevated',l:'island',pt:'島式'},
 {c:'R13',n:'民權西路',g:1.03,gs:'wiki',type:'underground',l:'island',pt:'島式',feat:['轉乘中和新蘆線'],unv:['隧道入口位置與坡度（模擬）','轉乘結構尚未建模']},
 {c:'R12',n:'雙連',g:.51,gs:'scaled',gc:'low',type:'underground',l:'island',pt:'島式'},
 {c:'R11',n:'中山',g:.58,gs:'scaled',gc:'low',type:'underground',l:'island',pt:'島式',feat:['轉乘松山新店線']},
 {c:'R10',n:'台北車站',g:.65,gs:'scaled',gc:'low',type:'underground',l:'island',turn:.1,pt:'島式',feat:['轉乘板南線、台鐵、高鐵、機場捷運'],unv:['大型地下站體尚未建模']},
 {c:'R09',n:'台大醫院',g:.63,gs:'wiki',type:'underground',l:'island',turn:.2,pt:'島式'},
 {c:'R08',n:'中正紀念堂',g:1.0,gs:'dorts',gc:'high',type:'underground',l:'island',turn:.25,pt:'島式',feat:['轉乘松山新店線']},
 {c:'R07',n:'東門',g:1.55,gs:'derived',gc:'low',type:'underground',l:'island',turn:.3,pt:'島式疊層',unv:['疊層月台尚未建模（目前為一般島式）']},
 {c:'R06',n:'大安森林公園',g:.67,gs:'wiki',type:'underground',l:'island',th:'park',turn:.3,pt:'島式',unv:['特殊採光建築尚未建模']},
 {c:'R05',n:'大安',g:.79,gs:'wiki',type:'underground',l:'island',turn:.2,post:480,pt:'島式',feat:['轉乘文湖線','北投–大安區間車折返站（使用者提供）'],unv:['區間車折返設施（袋狀軌）的實際位置與形式（本模擬為示意）','文湖線轉乘結構尚未建模']},
 {c:'R04',n:'信義安和',g:.99,gs:'wiki',type:'underground',l:'island',turn:.1,pt:'島式'},
 {c:'R03',n:'台北101/世貿',g:.99,gs:'wiki',type:'underground',l:'island',th:'highrise',turn:.05,pt:'島式'},
 {c:'R02',n:'象山',g:.74,gs:'wiki',type:'underground',l:'island',th:'mountain',pt:'島式'},
 {c:'R01',n:'廣慈／奉天宮',g:1.36,gs:'wiki',type:'underground',l:'island',post:480,pt:'島式',feat:['終點站：站前橫渡線折返（使用者提供）'],unv:['橫渡線實際位置與長度（模擬配置，無可靠資料）','資料版本標示 2026-08-30 啟用，細節以官方為準']},
];
export const STATIONS=Object.fromEntries(D.map(d=>{const ver=['站體型式（'+(d.type==='underground'?'地下':d.type==='ground'?'平面':'高架')+'）','月台型式（'+d.pt+'）'];
  if(d.g!=null)ver.push('與北側前一站距離 '+(d.realG??d.g)+' km（來源：'+d.gs+(d.gc==='low'?'，推估':'')+'）');
  return [d.c,{stationId:d.c,stationName:d.n,structureType:d.type,platformType:d.pt,platformCount:d.platformCount??(d.l==='island'?1:2),trackCount:d.trackCount??2,
    stationLength:d.len??null,gapFromPreviousKm:d.g,layout:d.l,specialFeatures:d.feat||[],verifiedData:[...ver,...(d.verifiedExtra||[])],unverifiedData:[...SIM,...(d.unv||[])],
    source:d.src||['wikiLine'],confidence:d.type&&d.src&&d.src.includes('dortsBeitou')?'high（北投：官方）':(d.gc||'medium')}];}));
export const ROUTE=D.map(d=>({code:d.c,name:d.n,gap:d.g==null?undefined:Math.round(d.g*1000),turn:d.turn??0,theme:d.th||'town',type:d.type,layout:d.l,pre:d.pre,post:d.post}));
// 新北投支線（單線，北投月台4 ↔ 新北投）：北投–新北投約 1.2 km（捷運工程局）。新北投實為高架島式月台（2 股道、其一備用），本模擬簡化為單線側式。
export const STATIONS_B={
  R22:{stationId:'R22',stationName:'北投（月台4）',structureType:'elevated',platformType:'側式（月台4）',trackCount:1,verifiedData:['4 號月台為新北投支線單線往返（維基）'],unverifiedData:['支線與正線的道岔位置（模擬）'],source:['wikiBeitou','dortsLine'],confidence:'medium'},
  R22A:{stationId:'R22A',stationName:'新北投',structureType:'elevated',platformType:'島式（高架二層，2 股道、其一備用）',trackCount:2,platformCount:'1 座島式（2 個月台面）',verifiedData:['高架二層、一島式月台、半高式月台門（維基）','北投–新北投約 1.2 km（捷運工程局）'],unverifiedData:['支線線形與轉角（模擬）','實際使用的股道（模擬使用 1 股，另 1 股備用）'],source:['wikiXinbeitou','dortsLine'],confidence:'medium'},
};
export const ROUTE_B=[
  {code:'R22',name:'北投',theme:'town',layout:'single',pre:150,post:250,type:'elevated'},   // 月台4：單線，由北投往 R23 方向（北）出站
  {code:'R22A',name:'新北投',gap:1200,turn:BEITOU_MIRROR?.6:-.6,theme:'town',layout:'singleisland',post:480,type:'elevated'},   // 出站後右轉；新北投為島式 2 股道
];
// 營運（模擬班表）：全線車班距取自北捷公布的「淡水站平日上午尖峰平均約 5 分 30 秒」；區間車、支線班次為模擬值。
export const OPERATIONS={fullHeadwaySec:330,shortOffsetSec:165,fullTrains:16,shortTrains:8,source:'udnHeadway',simulated:['區間車班距與停靠站（北投–大安，模擬）','新北投支線接駁班距（模擬）','各站停靠時間 20 秒（模擬）']};
