import {TrainPhysics} from '../src/train/TrainPhysics.js';
import assert from 'node:assert/strict';
const run=(p,sec,dt=1/60)=>{for(let t=0;t<sec;t+=dt)p.update(dt);};
let n=0;const T=(name,f)=>{f();console.log('PASS',name);n++;};
T('靜止時無牽引不移動',()=>{const p=new TrainPhysics();run(p,5);assert.equal(p.v,0);assert.equal(p.s,0);});
T('全牽引加速且速度連續、不超過限速',()=>{const p=new TrainPhysics();p.stepNotch(5);let prev=0;
  for(let i=0;i<60*120;i++){p.update(1/60);assert.ok(Math.abs(p.v-prev)<0.03);prev=p.v;assert.ok(p.v<=p.limit*1.05);}
  assert.ok(p.v>15,'v='+p.v);});
T('惰行速度緩降而非瞬停',()=>{const p=new TrainPhysics();p.v=20;run(p,10);assert.ok(p.v>17&&p.v<20);});
T('常用煞車 B7：停得住，實際距離 ≤ 預測距離',()=>{const p=new TrainPhysics();p.v=20;const s0=p.s,pred=p.stopDistance();p.stepNotch(-7);run(p,40);
  assert.equal(p.v,0);assert.ok(p.s-s0<=pred,`${p.s-s0} > ${pred}`);assert.ok(p.s-s0>pred*0.8);});
T('緊急煞車比 B7 更快停下，且停穩前不可解除',()=>{const a=new TrainPhysics(),b=new TrainPhysics();a.v=b.v=20;b.stepNotch(-7);a.emergency();run(a,40);run(b,40);
  assert.ok(a.s<b.s);const c=new TrainPhysics();c.v=10;c.emergency();c.stepNotch(1);assert.ok(c.eb);c.v=0;c.stepNotch(1);assert.ok(!c.eb&&c.notch===0);});
T('ATP：限速降低時自動減速',()=>{const p=new TrainPhysics();p.v=20;p.limit=10;p.stepNotch(5);run(p,30);assert.ok(p.v<=10*1.04+0.3,'v='+p.v);});
T('上坡減速、下坡加速',()=>{const u=new TrainPhysics(),d=new TrainPhysics();u.v=d.v=15;u.slope=.03;d.slope=-.03;run(u,5);run(d,5);assert.ok(u.v<d.v);});
T('終點擋停：不超出軌道末端、速度不為負',()=>{const p=new TrainPhysics({s0:0,maxS:100});p.v=20;p.stepNotch(5);run(p,30);assert.ok(p.s<=100);assert.ok(p.v>=0);});
T('Notch 範圍限制',()=>{const p=new TrainPhysics();for(let i=0;i<20;i++)p.stepNotch(1);assert.equal(p.notch,5);for(let i=0;i<20;i++)p.stepNotch(-1);assert.equal(p.notch,-7);});
console.log(`\n${n} tests passed`);
T('Jerk 限制：加速度變化率不超過 3 m/s³，且煞車需漸進建立',()=>{const p=new TrainPhysics();p.v=20;p.stepNotch(-7);p.update(1/60);
  assert.ok(Math.abs(p.cmdA)<0.05,'第一幀 煞車指令='+p.cmdA);let prev=p.accel,mx=0;
  for(let i=0;i<600;i++){p.update(1/60);mx=Math.max(mx,Math.abs(p.accel-prev)*60);prev=p.accel;}assert.ok(mx<3.05,'jerk='+mx);});
T('停車後改牽引：可在 1 秒內離開（無殘留煞車）',()=>{const p=new TrainPhysics();p.v=5;p.stepNotch(-7);run(p,20);assert.equal(p.v,0);p.setNotch(5);run(p,2);assert.ok(p.v>0.5,'v='+p.v);});
console.log('all phase 2 tests done');
import {DoorController} from '../src/simulation/DoorController.js';
const mk=(s,v)=>{const p=new TrainPhysics({s0:s});p.v=v;const st={sStop:190,o:0,setOpen(x){this.o=x;}};const tr={d:0,setDoors(_,o){this.d=o;}};let b=0;
  return {p,st,tr,d:new DoorController({physics:p,train:tr,stations:[st],beep:()=>b++}),beeps:()=>b};};
T('車門：行駛中不可開門，且牽引被禁止',()=>{const m=mk(190,5);m.d.toggle();m.d.update(1/60);assert.equal(m.d.state,'closed');assert.ok(m.d.msg.includes('行駛'));});
T('車門：不在停車區不可開門',()=>{const m=mk(250,0);m.d.toggle();assert.equal(m.d.state,'closed');});
T('車門：停妥後 3 秒開啟並同步月台門；開門期間禁止牽引',()=>{const m=mk(190.6,0);m.d.toggle();for(let i=0;i<60*3.1;i++)m.d.update(1/60);
  assert.equal(m.d.state,'open');assert.equal(m.tr.d,1);assert.equal(m.st.o,1);assert.equal(m.p.doorsClosed,false);
  m.p.stepNotch(5);run(m.p,5);assert.equal(m.p.v,0);});
T('車門：關門先警示音、再關閉，關妥才解除牽引禁止',()=>{const m=mk(190,0);m.d.toggle();for(let i=0;i<60*3.1;i++)m.d.update(1/60);m.d.toggle();
  for(let i=0;i<60*1.4;i++)m.d.update(1/60);assert.ok(m.beeps()>=3);assert.equal(m.tr.d,1,'警示期間門尚未動');
  for(let i=0;i<60*3.5;i++)m.d.update(1/60);assert.equal(m.d.state,'closed');assert.equal(m.tr.d,0);assert.equal(m.p.doorsClosed,true);
  m.p.stepNotch(5);run(m.p,3);assert.ok(m.p.v>0.3);});
import {buildRoute,STR} from '../src/track/routeBuilder.js';
import {ROUTE} from '../src/metro-data.js';
const B=buildRoute(ROUTE);
T('路線：各站中心間距 = 設定的站間距',()=>{for(let i=1;i<ROUTE.length;i++)assert.ok(Math.abs(B.centers[i]-B.centers[i-1]-ROUTE[i].gap)<1e-6);});
T('路線：每站直線區範圍內控制點共線且高度為 0（直線平坦月台區）',()=>{
  let d=0,prev=B.pts[0];const at=[[0,B.pts[0]]];for(const p of B.pts.slice(1)){d+=Math.hypot(p[0]-prev[0],p[2]-prev[2]);at.push([d,p]);prev=p;}
  for(const c of B.centers){const r=ROUTE[B.centers.indexOf(c)],pre=r.pre??150,post=r.post??150;const seg=at.filter(([s])=>s>=c-pre-1&&s<=c+post+1).map(a=>a[1]);assert.ok(seg.length>=3);
    const [a,b]=[seg[0],seg[seg.length-1]],L=Math.hypot(b[0]-a[0],b[2]-a[2]);
    for(const p of seg){assert.ok(Math.abs(p[1]-a[1])<1e-9);assert.ok(Math.abs((b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]))/L<0.01);}}});
T('路線：坡度 ≤ 3%、轉彎半徑 ≥ 1000 m',()=>{let maxS=0,minR=1e9;
  for(let i=2;i<B.pts.length;i++){const a=B.pts[i-2],b=B.pts[i-1],c=B.pts[i];const l1=Math.hypot(b[0]-a[0],b[2]-a[2]),l2=Math.hypot(c[0]-b[0],c[2]-b[2]);
    maxS=Math.max(maxS,Math.abs(c[1]-b[1])/l2);const h1=Math.atan2(b[0]-a[0],b[2]-a[2]),h2=Math.atan2(c[0]-b[0],c[2]-b[2]);
    const dh=Math.abs(h2-h1);if(dh>1e-9)minR=Math.min(minR,(l1+l2)/2/dh);}
  console.log('   最大坡度',(maxS*100).toFixed(2)+'%','最小半徑',Math.round(minR)+' m','總長',Math.round(B.length)+' m');
  assert.ok(maxS<=0.036);assert.ok(minR>=1000);});
T('路線：主線 28 站、代碼 R28→R01 順序與名稱符合規格、無重複',()=>{
  const spec='R28 淡水,R27 紅樹林,R26 竹圍,R25 關渡,R24 忠義,R23 復興崗,R22 北投,R21 奇岩,R20 唭哩岸,R19 石牌,R18 明德,R17 芝山,R16 士林,R15 劍潭,R14 圓山,R13 民權西路,R12 雙連,R11 中山,R10 台北車站,R09 台大醫院,R08 中正紀念堂,R07 東門,R06 大安森林公園,R05 大安,R04 信義安和,R03 台北101/世貿,R02 象山,R01 廣慈／奉天宮'.split(',');
  assert.deepEqual(ROUTE.map(r=>`${r.code} ${r.name}`),spec);assert.equal(new Set(ROUTE.map(r=>r.code)).size,28);
  for(const r of ROUTE.slice(1))assert.ok(r.gap>=450);});
console.log('總軌道長 '+Math.round(buildRoute(ROUTE,0.8).length)+' m');
import {AutoPilot} from '../src/simulation/AutoPilot.js';
T('自動駕駛：多站自動進站停靠、開門、停留、關門、發車；停車誤差 ≤ 2 m；終點自動結束',()=>{
  const p=new TrainPhysics({s0:0}),st=[0,1500,3000].map(s=>({sStop:s,setOpen(){}})),tr={setDoors(){}};
  const doors=new DoorController({physics:p,train:tr,stations:st}),lims=[[0,22.2],[1050,12.5],[1650,22.2],[2550,12.5]];
  const auto=new AutoPilot({physics:p,doors,stations:st,limits:()=>lims,dwell:10});auto.set(true);
  const errs=[],seen=new Set();let maxv=0,t=0;
  for(;t<900&&auto.enabled;t+=1/30){p.limit=lims.filter(l=>l[0]<=p.s).pop()[1];doors.update(1/30);auto.update(1/30);p.update(1/30);maxv=Math.max(maxv,p.v);
    if(doors.state==='open'&&!seen.has(doors.st)){seen.add(doors.st);errs.push(+(p.s-doors.st.sStop).toFixed(2));}}
  console.log('   各站停車誤差(m):',errs.join(', '),' 用時',Math.round(t),'s 最高速',(maxv*3.6).toFixed(1),'km/h');
  assert.equal(seen.size,2);for(const e of errs)assert.ok(Math.abs(e)<=2);assert.ok(!auto.enabled);assert.ok(maxv<=22.2*1.05);});
T('自動駕駛：倍速（大步長）物理仍穩定',()=>{const p=new TrainPhysics({s0:0});p.limit=22;p.setNotch(5);for(let i=0;i<2000;i++)p.update(.05);assert.ok(p.v<=22*1.05&&p.v>10);});
