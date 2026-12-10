import * as THREE from 'three';
import {World} from './world/World.js';
import {Track} from './track/Track.js';
import {Train} from './train/Train.js';
import {TrainPhysics} from './train/TrainPhysics.js';
import {ROUTE,ROUTE_B,OPERATIONS} from './metro-data.js';
import {HALF,PL,GATE_W,DOORS,DOOR_W,CAR_L,N_CARS,PK_STOP,SITE_DEFS_B,gateZ,zonesU,sideFor,laneXSingle,BEITOU_MIRROR} from './track/layout.js';
import {StationManager} from './station/StationManager.js';
import {Scenery} from './world/Scenery.js';
import {DoorController} from './simulation/DoorController.js';
import {AutoPilot} from './simulation/AutoPilot.js';
import {Operations} from './simulation/Operations.js';
import {platStep,carStep,canBoard,WALL_U,BOARD_V} from './simulation/WalkRules.js';
import {CameraManager} from './camera/CameraManager.js';
import {HUD} from './ui/HUD.js';
import {bindControls} from './ui/Controls.js';
import {bindSettings} from './ui/Settings.js';

const UP=new THREE.Vector3(0,1,0);
const world=new World(document.getElementById('c'));
const track=new Track();world.scene.add(track.group);world.setCuts(track.cutSegs);const L=track.length;
// 新北投支線（單線）：4號軌在正線 3號軌東側 4 m（x=+10.25），月台4 在其外側；由北投往 R23（北）方向出站，再右轉往新北投
const bi=6,sb0=track.centers[bi]+ROUTE_B[0].pre,p0=track.pos(sb0),t0=track.tan(sb0),x0=new THREE.Vector3().crossVectors(UP,t0).normalize();p0.addScaledVector(x0,BEITOU_MIRROR?-10.25:10.25);
const trackB=new Track(ROUTE_B,{h0:Math.atan2(-t0.x,-t0.z),origin:p0,siteDefs:SITE_DEFS_B,single:true});world.scene.add(trackB.group);
// 禁建區（沿線建築不得蓋到支線／車廠／另一條線）
const avoidA=[],avoidB=[],tp=new THREE.Vector3(),ks=track.sites.find(s=>s.yard),sgn=Math.sign(ks.px)||1;   // ks：北投機廠（復興崗北側）
for(let s=0;s<trackB.length;s+=30){trackB.pos(s,tp);avoidA.push({x:tp.x,z:tp.z,r:60});}
for(let s=ks.c-100;s>ks.c-PK_STOP-200;s-=30){track.pose(s,0,tp,ks.px+sgn*6);avoidA.push({x:tp.x,z:tp.z,r:70});}
for(let s=ks.c-1100;s<ks.c+800;s+=30){track.pos(s,tp);avoidB.push({x:tp.x,z:tp.z,r:55});}
const sm=new StationManager(world,track,ROUTE),scenery=new Scenery(world,track,ROUTE,avoidA);
const smB=new StationManager(world,trackB,ROUTE_B,{shuttle:[0,1]}),sceneryB=new Scenery(world,trackB,ROUTE_B,avoidB);
const P={dir:1,lane:0,svc:'full'},toS=u=>P.dir>0?u:L-u;                    // 玩家方向：u=沿行進方向距離 → 路線座標 s
let view=sm.view(1,'full'),MODE='driver';
const train=new Train({cab:true});world.scene.add(train.group);
const physics=new TrainPhysics({s0:view[0].sStop,maxS:L-5});
const S={timeScale:1,speedCap:80};
let ac;const beep=(f,d)=>{try{ac??=new AudioContext();const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.value=.08;o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d);}catch{}};
const doors=new DoorController({physics,train,stations:view,beep});
const auto=new AutoPilot({physics,doors,stations:view,limits:()=>zonesU(view.map(v=>v.sStop-HALF)).map(([f,l])=>[f,l*S.speedCap/80])});
// 營運：全線車每 8 分鐘一班（11 班）、區間車（北投↔大安）錯開 4 分鐘（6 班）、新北投支線接駁每 6 分鐘一班；啟動前預跑 60 分鐘
const ops=new Operations({centers:track.centers,layouts:ROUTE.map(r=>r.layout||'side'),sites:track.sites,names:ROUTE.map(r=>r.name)});
const opsB=new Operations({centers:trackB.centers,layouts:['single','singleisland'],sites:[],names:ROUTE_B.map(r=>r.name),services:{shuttle:[0,1]},single:true,laneFn:(l,s)=>laneXSingle(l,s,trackB.stn)});
{const q=[],H=OPERATIONS.fullHeadwaySec,O=OPERATIONS.shortOffsetSec;for(let i=0;i<OPERATIONS.fullTrains;i++)q.push({t:i*H,svc:'full'});for(let i=0;i<OPERATIONS.shortTrains;i++)q.push({t:O+i*H,svc:'short'});ops.schedule(q);   // 全線車班距 5 分 30 秒（北捷公布的平日尖峰值）；區間車錯開半個班距（模擬）
 opsB.schedule([{t:0,svc:'shuttle'}]);}   // 預跑 2 小時：16 班全線車與 8 班區間車都已上線，南北兩個方向都有車
// 北投機廠（復興崗北側、地面層）：3 條股道各停一列備用車（靜態）
{const k=ks;for(let j=1;j<=k.yard;j++){const t=new Train({cab:false});t.setDestination('回送','回送　北投機廠');world.scene.add(t.group);
  t.update(k.c-(PK_STOP+110),-1,(s,o)=>track.pose(s,0,o,k.px+Math.sign(k.px)*4*j));}}
let warm=14400;   // 預跑 2 小時（非阻塞：分散在最初的幾十個畫格內完成）
const Pctl={agent:null,resumeAuto:false};   // 玩家列車折返時交給營運層
const QUAL={low:{pr:1,sh:0,rad:900,load:1100,ai:3,aid:1200,mq:4},mid:{pr:1,sh:1024,rad:1300,load:1500,ai:5,aid:1800,mq:8},high:{pr:1.5,sh:2048,rad:1700,load:1800,ai:8,aid:2200,mq:12},ultra:{pr:2,sh:2048,rad:2200,load:1800,ai:10,aid:2500,mq:12}};
let Q=QUAL.low;
function setQuality(k){Q=QUAL[k]||QUAL.low;world.renderer.setPixelRatio(Math.min(devicePixelRatio,Q.pr));world.resize();world.setShadows(Q.sh);scenery.RAD=sceneryB.RAD=Q.rad;sm.LOAD=smB.LOAD=Q.load;}
const pool=[];const aiTrain=k=>pool[k]??=(()=>{const t=new Train({cab:false});world.scene.add(t.group);return t;})();
const cm=new CameraManager(world.camera,world.renderer.domElement,train,track,()=>physics.s,sm.items);
const hud=new HUD();const ctl=bindControls({physics,cm,hud,doors,auto});
const svcName=()=>P.svc==='short'?'區間車（北投↔大安）':'全線（淡水↔R01）';
const destLabel=()=>(P.svc==='short'?'區間車 ':'')+'往 '+view[view.length-1].name;
function setDir(d,svc=P.svc){P.dir=d;P.svc=svc;P.lane=d>0?0:1;view=sm.view(d,svc);doors.stations=auto.stations=view;train.setDestination(destLabel());}
function jump(idx,dir,svc=P.svc){if(dir!==P.dir||svc!==P.svc)setDir(dir,svc);const [i0,i1]=sm.services[P.svc];idx=Math.max(i0,Math.min(i1,idx));
  const st=view.find(v=>v.idx===idx);physics.s=st.sStop;physics.v=0;physics.cmdA=-.5;physics.eb=false;physics.notch=-4;
  for(const it of sm.items){it.pOpen[0]=it.pOpen[1]=0;}doors.reset();auto.reset();sViewJump();cm.snap();return idx;}
let sView=0,sViewB=0;
function sViewJump(){const s=toS(physics.s);sView=s;sm.update(s,s);scenery.update(s,s);}
const ui=bindSettings({S,auto,stations:sm.items,jump,setQuality,turnback});setQuality('low');
// ---- 乘客模式：在月台走動、經月台門與車門上下車、在車廂內行走、穿過貫通道 ----
const W={ride:null,pos:new THREE.Vector3()};
const headingOf=c=>new THREE.Euler().setFromQuaternion(c.quaternion,'YXZ').y;
const platInfo=it=>{const pf=it.obj.platform[P.lane];   // 由站體提供該軌道的月台資訊（北投 4 個月台、島式、側式都適用）
  return {out:pf.out,xt:pf.xt,uMax:pf.uMax,ctx:{zHalf:PL/2-1,gates:gateZ(),gateHalf:GATE_W/2,uMax:pf.uMax,open:(doors.st&&doors.st.ref===it)?doors.open:0}};};
function nearestStation(p){let b=null,bd=1e9;for(const it of sm.items)if(it.obj){const d=it.obj.group.position.distanceTo(p);if(d<bd){bd=d;b=it;}}return b;}
function faceTrack(it){const {out}=platInfo(it),d=new THREE.Vector3(-out,0,0).applyQuaternion(it.obj.group.quaternion);cm.yaw=Math.atan2(-d.x,-d.z);cm.pitch=0;}
function spawnOnPlatform(idx,spectator){const it=sm.items[idx];if(!it.obj)return;const {out,xt,uMax}=platInfo(it);
  W.ride=null;W.pos.copy(it.obj.point(it.c-(spectator?45:12),xt+out*Math.min(5.5,uMax-1),spectator?4:1.0));faceTrack(it);}
function walk(dt){
  const k=cm.keys,fw=+k.has('KeyW')-+k.has('KeyS'),sd=+k.has('KeyD')-+k.has('KeyA'),sp=(k.has('ShiftLeft')?5.5:2.8)*dt;
  const car=W.ride!=null?train.cars[W.ride]:null,yw=car?cm.yaw+headingOf(car)+Math.PI:cm.yaw;
  const dx=-Math.sin(yw)*fw+Math.cos(yw)*sd,dz=-Math.cos(yw)*fw-Math.sin(yw)*sd,ln=Math.hypot(dx,dz),mv=ln>0?sp/ln:0,side=doors.side??1;
  if(car){                                                              // 車廂內（以車廂座標移動，隨列車前進）
    const inv=car.quaternion.clone().invert(),dl=new THREE.Vector3(dx*mv,0,dz*mv).applyQuaternion(inv),loc=car.worldToLocal(W.pos.clone());
    const [nv,nz,exit,cross]=carStep(side*loc.x+side*dl.x,loc.z+dl.z,{half:CAR_L/2-.4,doors:DOORS,doorHalf:DOOR_W/2,open:doors.open,hasNext:W.ride<N_CARS-1,hasPrev:W.ride>0});
    if(exit){W.pos.copy(car.localToWorld(new THREE.Vector3(side*(WALL_U+.05),1,nz)));cm.yaw=yw;W.ride=null;}
    else if(cross){const ni=W.ride+(cross<0?1:-1);W.ride=ni;W.pos.copy(train.cars[ni].localToWorld(new THREE.Vector3(side*nv,1,cross<0?CAR_L/2-.7:-(CAR_L/2-.7))));}   // 穿過貫通道
    else W.pos.copy(car.localToWorld(new THREE.Vector3(side*nv,1,nz)));
  }else{                                                                // 月台上
    const it=nearestStation(W.pos);if(!it)return;const g=it.obj.group,{out,xt,ctx}=platInfo(it);
    const l=g.worldToLocal(W.pos.clone().add(new THREE.Vector3(dx*mv,0,dz*mv)));
    const [nu,nz]=platStep(out*(l.x-xt),l.z,ctx);W.pos.copy(g.localToWorld(new THREE.Vector3(xt+out*nu,1,nz)));
    train.cars.forEach((c,i)=>{if(W.ride!==null)return;const lc=c.worldToLocal(W.pos.clone()),u=side*lc.x;
      if(Math.abs(lc.z)<CAR_L/2-.3&&Math.abs(lc.x)<1.9&&canBoard(u,lc.z,DOORS,doors.open,DOOR_W/2)){
        W.ride=i;cm.yaw=yw-headingOf(c)-Math.PI;W.pos.copy(c.localToWorld(new THREE.Vector3(side*BOARD_V,1,lc.z)));}});}   // 上車後站進車內（修正：先前卡在門口反覆下車）
  const cam=world.camera,rc=W.ride!=null?train.cars[W.ride]:null;
  cam.position.copy(W.pos).y+=1.6;cam.quaternion.setFromEuler(new THREE.Euler(cm.pitch,rc?cm.yaw+headingOf(rc)+Math.PI:cm.yaw,0,'YXZ'));
}
// ---- 開始選單：選擇駕駛員／乘客／旁觀者、班次（全線／區間車） ----
function setMode(m,idx){MODE=m;document.body.dataset.mode=m;
  cm.noDrive=(m==='spectator');   // 旁觀者：不顯示車速、不能操控列車
  if(m==='driver'){auto.set(false);cm.allow(['cab','front','chase','platform','free']);cm.setMode('cab');}
  else if(m==='passenger'){auto.dwell=25;auto.set(true,true);cm.allow(['walk','chase','platform','free']);cm.setMode('walk');spawnOnPlatform(idx,false);}
  else{auto.dwell=15;auto.set(true,true);cm.allow(['free','chase','platform','cab','front']);cm.setMode('free');spawnOnPlatform(idx,true);world.camera.position.copy(W.pos);
    world.camera.quaternion.setFromEuler(new THREE.Euler(cm.pitch,cm.yaw,0,'YXZ'));}}
const menu=document.getElementById('menu'),mSt=document.getElementById('m_st'),mDir=document.getElementById('m_dir'),mSvc=document.getElementById('m_svc');
sm.items.forEach((s,i)=>mSt.add(new Option(`${s.code} ${s.name}`,i)));
document.getElementById('m_go').onclick=()=>{const dir=+mDir.value,mode=document.querySelector('input[name=mode]:checked').value;
  const idx=jump(+mSt.value,dir,mSvc.value);setMode(mode,idx);menu.style.display='none';};
const help=document.getElementById('help'),hb=document.getElementById('helpbtn'),tt=document.getElementById('tt'),tb=document.getElementById('ttbtn');
hb.onclick=()=>{help.classList.toggle('hide');tt.classList.add('hide');};hb.onmousedown=e=>e.preventDefault();
tb.onclick=()=>{tt.classList.toggle('hide');help.classList.add('hide');};tb.onmousedown=e=>e.preventDefault();
addEventListener('keydown',e=>{if(e.code==='Slash')help.classList.toggle('hide');if(e.code==='Escape'&&!document.pointerLockElement)menu.style.display='flex';});
function timetable(){if(tt.classList.contains('hide'))return;let b=0,bd=1e9;sm.items.forEach((it,i)=>{const d=Math.abs(it.c-sView);if(d<bd){bd=d;b=i;}});
  const it=sm.items[b],f=s=>s<25?'進站中':s<75?'即將進站':Math.round(s/60)+' 分鐘後',row=l=>{const a=ops.arrivals(it.idx,l,4);return a.length?a.map(x=>`${x.dest}　${f(x.sec)}`).join('<br>'):'—';};
  tt.innerHTML=`<b>${it.code} ${it.name}　進站預報</b><br><u>往 ${ROUTE[ROUTE.length-1].name} 方向（A 線）</u><br>${row(0)}<br><u>往 ${ROUTE[0].name} 方向（B 線）</u><br>${row(1)}<br><small>班次（模擬班表）：全線車約 5 分 30 秒一班（北捷公布淡水站平日尖峰平均班距）；區間車（北投↔大安）與全線車錯開約 2 分 45 秒；新北投支線單線往返</small>`;}
setDir(1,'full');jump(0,1,'full');setMode('driver',0);menu.style.display='flex';
const DS={closed:'關閉',opening:'開啟中',open:'已開啟',warning:'即將關門',closing:'關閉中'};
function info(){
  if(Pctl.agent)return {nx:'折返中',dst:'—',eta:'—',door:'關閉',msg:'折返中：'+Pctl.agent.status,svc:svcName()};
  const cur=doors.stationHere(),nxt=cur||view.find(s=>physics.s<s.sStop-2)||view[view.length-1];
  const d=nxt.sStop-physics.s,v=physics.v,err=-d;let m=doors.msg;
  if(cur&&v<.05&&!m)m=`停車誤差 ${err>=0?'+':''}${err.toFixed(2)} m（${err>=0?'過標':'未到標'}）${Math.abs(err)<=.5?' ✓ 精準停靠':''}`;
  else if(!cur&&d>0&&d<300&&!m)m=`即將進站：${nxt.name}`;
  if(cur&&v<.05&&!m&&cur===view[view.length-1])m=`本列車終點站為${cur.name}，請全部旅客下車`;                                   // 終點站廣播（文字）
  else if(cur&&v<.05&&!m&&cur===view[0]&&doors.state==='closed')m=`本列車開往${view[view.length-1].name}`;
  return {nx:`${nxt.code} ${nxt.name}`,dst:cur?`${err.toFixed(2)} m`:`${Math.round(d)} m`,eta:cur?'停靠中':(v>1?Math.round(d/v)+' 秒':'—'),door:DS[doors.state],msg:m,svc:svcName()};
}
// ---- 玩家列車折返：交給營運層（站前橫渡線／尾軌／北投機廠），完成後方向反轉、回到正線繼續營運 ----
const canTurn=()=>!Pctl.agent&&doors.state==='closed'&&physics.v<.1&&doors.stationHere()===view[view.length-1];
function turnback(){const term=view[view.length-1];if(Pctl.agent)return;
  if(!canTurn()){doors.say('請在終點站停妥、關妥車門後再按「折返」');return;}
  const a=ops.adopt({svc:P.svc,dir:P.dir,lane:P.lane,s:toS(physics.s),tgt:term.idx});
  if(!a){doors.say('此站折返設施已被行控停用');return;}
  Pctl.agent=a;Pctl.resumeAuto=auto.enabled;auto.set(false);}
function release(){const a=Pctl.agent;ops.agents.splice(ops.agents.indexOf(a),1);Pctl.agent=null;
  setDir(a.dir,P.svc);physics.s=a.dir>0?a.s:L-a.s;physics.v=a.v;physics.notch=0;physics.cmdA=0;physics.eb=false;
  for(const it of sm.items)it.pOpen[0]=it.pOpen[1]=it.pOpen[2]=0;doors.reset();auto.reset();if(Pctl.resumeAuto)auto.set(true,true);}
auto.onEnd=()=>{turnback();Pctl.resumeAuto=true;};   // 自動駕駛到終點：自動折返並持續營運
// ---- 行控中心：列車位置、指令（折返／暫停）、折返設施（橫渡線／尾軌／機廠）控制 ----
const cc=document.getElementById('cc'),ccb=document.getElementById('ccbtn'),ccl=document.getElementById('cclist'),ccf=document.getElementById('ccfac'),ccm=document.getElementById('ccmsg');
const STAT={IN_SERVICE:'營運中',APPROACHING_TERMINUS:'接近終點',AT_TERMINUS:'終點站',PASSENGERS_ALIGHTING:'乘客下車',REVERSING_ROUTE:'折返中',RETURNING_TO_DEPOT:'回廠中',PARKED_IN_DEPOT:'機廠整備',RETURNING_TO_MAINLINE:'回正線',READY_FOR_NEXT_TRIP:'準備發車',HELD:'已暫停',WAITING_FACILITY:'等待折返設施'};
const lines={main:{o:ops,t:track,tag:'正線'},br:{o:opsB,t:trackB,tag:'支線'}};
function renderCC(){if(cc.classList.contains('hide'))return;
  const rows=[];for(const [k,l] of Object.entries(lines))for(const a of l.o.agents)if(!a.pilot)rows.push([k,l,a]);
  const pa=Pctl.agent,pl=`<tr class="pl"><td>玩家</td><td>${svcName()}</td><td>${destLabel()}</td><td>${pa?ops.where(pa):'—'}</td><td>${pa?STAT[pa.status]||pa.status:'手動／自動'}</td><td><button data-act="pturn" ${canTurn()?'':'disabled'}>折返</button></td></tr>`;
  ccl.innerHTML=`<table><tr><th>車號</th><th>車型*</th><th>班次</th><th>位置</th><th>目的地</th><th>狀態</th><th>操作</th></tr>${pl}`+rows.map(([k,l,a])=>`<tr><td>${l.tag==='支線'?'B':''}${a.no}</td><td>${a.model}</td><td>${{full:'全線',short:'區間車',shuttle:'支線接駁'}[a.svc]}</td><td>${l.o.where(a)}</td><td>${l.o.dest(a)}</td><td>${STAT[a.status]||a.status||'—'}</td>`
    +`<td><button data-act="focus" data-l="${k}" data-id="${a.id}">聚焦</button>${k==='main'?`<button data-act="turn" data-l="${k}" data-id="${a.id}">${a.force?'取消折返':'折返'}</button>`:''}<button data-act="hold" data-l="${k}" data-id="${a.id}">${a.hold?'放行':'暫停'}</button></td></tr>`).join('')+'</table><small>* 車型為模擬指派（C301／C381 輪流）</small>';
  ccf.innerHTML='<b>折返設施（橫渡線／尾軌／機廠）</b><br>'+ops.facilities().map((f,i)=>`${f.name}　${f.owner?'使用中：'+f.owner.no:'空閒'}　<button data-act="fac" data-i="${i}">${f.site.disabled?'啟用':'停用'}</button>`).join('<br>');}
ccb.onclick=()=>{cc.classList.toggle('hide');renderCC();};ccb.onmousedown=e=>e.preventDefault();
cc.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const act=b.dataset.act,l=lines[b.dataset.l];
  if(act==='pturn')turnback();
  else if(act==='fac'){const f=ops.facilities()[+b.dataset.i];f.site.disabled=!f.site.disabled;ccm.textContent=f.name+(f.site.disabled?' 已停用':' 已啟用');}
  else if(act==='turn'||act==='hold')ccm.textContent=l.o.command(+b.dataset.id,act);
  else if(act==='focus'){const a=l.o.agents.find(o=>o.id===+b.dataset.id);if(a){const tp2=new THREE.Vector3(),tg=l.t.tan(a.s);l.t.pose(a.s,a.lane,tp2,(a.xover||a.site)?l.o.latX(a,a.s):undefined,(a.xover||a.site)?0:undefined);
    cm.setMode('free');world.camera.position.copy(tp2).addScaledVector(tg,-a.dir*70).add(new THREE.Vector3(0,30,0));world.camera.lookAt(tp2);
    const eu=new THREE.Euler().setFromQuaternion(world.camera.quaternion,'YXZ');cm.yaw=eu.y;cm.pitch=eu.x;cc.classList.add('hide');}}
  renderCC();});
const clock=new THREE.Clock(),tmp=new THREE.Vector3();let acc=0,lastNx='',acc1=0;
function frame(){
  requestAnimationFrame(frame);
  const dt=Math.min(clock.getDelta(),.05),sdt=dt*S.timeScale,n=Math.max(1,Math.ceil(sdt/.05)),h=sdt/n;
  if(warm>0){const k=Math.min(warm,500);for(let i=0;i<k;i++){ops.step(.5);opsB.step(.5);}warm-=k;}
  for(let i=0;i<n;i++){
    if(!Pctl.agent){const s=toS(physics.s);physics.limit=track.limitAt(s,P.dir)*S.speedCap/80;physics.slope=track.tan(s).y*P.dir;
      doors.update(h);auto.update(h);physics.update(h);ops.player={s:toS(physics.s),dir:P.dir,lane:P.lane,v:physics.v};}
    else ops.player=null;
    ops.step(h);opsB.step(h);}
  if(Pctl.agent&&Pctl.agent.turned&&Pctl.agent.phase==='run'&&!Pctl.agent.xover&&!Pctl.agent.site)release();
  const pa=Pctl.agent,sHead=pa?pa.s:toS(physics.s),cp=world.camera.position;
  sView=track.nearestS(cp,sView);sViewB=trackB.nearestS(cp,sViewB);   // 以「觀看者」位置載入：列車開走後，月台與場景仍留在你身邊
  sm.update(sHead,sView);scenery.update(sHead,sView);smB.update(sViewB,sViewB);sceneryB.update(sViewB,sViewB);
  track.cull(sView,Q.rad);trackB.cull(sViewB,Q.rad);   // 效能：只繪製視點附近的軌道
  if(pa){const sp=pa.xover||pa.site;train.update(pa.s,pa.dir,(s,o)=>track.pose(s,pa.lane,o,sp?ops.latX(pa,s):undefined,sp?0:undefined));train.setDoors(sideFor(sm.items[pa.tgt].layout,pa.lane,pa.dir),pa.door);}
  else train.update(sHead,P.dir,(s,o)=>track.pose(s,P.lane,o));
  const inf=info();if(inf.nx!==lastNx){lastNx=inf.nx;train.setDestination(destLabel(),`${destLabel()}　下一站 ${inf.nx}　請勿倚靠車門　Please stand clear of the doors`);}
  for(const m of[sm,smB])for(const it of m.items)for(let l=0;l<3;l++)it.o[l]=it.pOpen[l];
  const near=[];
  for(const [o,t,m] of[[ops,track,sm],[opsB,trackB,smB]])for(const a of o.agents){
    if(a.door>0){const it=m.items[a.tgt],ln=(a.lane===2&&it.layout!=='beitou')?0:a.lane;it.o[ln]=Math.max(it.o[ln],a.door);}   // 2號軌只在北投有獨立月台
    if(a.pilot)continue;t.pos(a.s,tmp);const d=tmp.distanceTo(cp);if(d<Q.aid)near.push([d,a,o,t,m]);}
  near.sort((x,y)=>x[0]-y[0]);pool.forEach(t=>t.group.visible=false);
  near.slice(0,Q.ai).forEach(([d,a,o,t,m],k)=>{const tr=aiTrain(k);tr.group.visible=true;tr.near=d<250;tr.setDestination(o.dest(a),`${o.dest(a)}　下一站 ${o.names[a.tgt]}　請勿倚靠車門`);
    tr.setDoors(sideFor(m.items[a.tgt].layout,a.lane,a.dir),a.door);
    tr.update(a.s,a.dir,(s,out)=>{const sp=a.xover||a.site;t.pose(s,a.lane,out,sp?o.latX(a,s):undefined,sp?0:undefined);});});   // 一般行駛的橫向位置直接取自軌道本身（與鋼軌一致，不會偏離軌道）
  sm.apply();smB.apply();
  acc+=dt;if(acc>1/Q.mq){const k=acc;acc=0;train.tick(k);for(const t of pool)if(t.group.visible&&t.near)t.tick(k);sm.tick(k,cp);smB.tick(k,cp);}   // 跑馬燈：降頻、只更新附近
  acc1+=dt;if(acc1>1){acc1=0;sm.updateBoards(ops);smB.updateBoards(opsB);timetable();renderCC();ui.turnBtn.disabled=!canTurn();}
  world.ground.position.x=Math.round(cp.x/20)*20;world.ground.position.z=Math.round(cp.z/20)*20;
  if(cm.mode==='walk')walk(dt);else cm.update(dt);
  world.setUnderground(THREE.MathUtils.clamp((-8.5-cp.y)/5.5,0,1));   // 鏡頭在地面以下 → 隧道照明（無天光）
  world.followSun(cp);hud.update(physics,track,cm.label,inf);
  train.updateCab(physics.v,physics.limit,physics.notch,physics.eb);ctl.refresh();ui.sync();world.render();
}
frame();
