// 營運層（不依賴 Three.js）：列車依班表連續營運——進站、乘客下車／上車、換端折返（站前橫渡線／尾軌／機廠）、再發車；同一列車全程不消失、不重生。
// 並推算各站「幾分鐘後進站」。折返設施的實際位置多數無可靠資料，皆為模擬配置（見 metro-data.js 的 unverifiedData）。
import {HALF,TRAIN_LEN,PL,PK_START,PK_BLEND,PK_STOP,XO_LEN,laneX,laneY,connX,limitFor,xoZone,xoverX} from '../track/layout.js';
const AB=.8,AA=.9,LBL={short:'區間車 ',shuttle:'新北投支線 '};
const sm=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export class Operations{
  // services：{服務名:[起站序號,終站序號]}；turnVia：{服務名:{終點站序號:實際折返點的車站序號}}（區間車在北投終點後經正線北行到北投機廠折返）
  constructor({centers,layouts,sites,names=[],services,single=false,laneFn,turnVia}){Object.assign(this,{single,c:centers,n:centers.length,sites,names,t:0,id:1,agents:[],q:[],player:null,turns:{}});
    this.services=services||{full:[0,centers.length-1],short:[6,23]};this.turnVia=turnVia||(services?{}:{short:{6:5}});this.facilityVia={6:5};   // 北投站的折返一律經北投機廠（復興崗北側）
    this.stn=centers.map((c,i)=>({c,layout:layouts[i]}));this.laneFn=laneFn||((l,s)=>laneX(l,s,this.stn,this.sites));
    // 互斥區：① 尾軌／車廠岔口（折返列車 vs 正線通過列車）② 淡水站前橫渡線 ③ 北投兩處交叉換邊（南行 vs 北行）
    this.zones=sites.map(k=>{if(k.type==='xover')return {...xoZone(k),xo:k};
      const a=k.c+k.dir*PK_START,b=k.c+k.dir*(PK_START+PK_BLEND+TRAIN_LEN);return {lo:Math.min(a,b),hi:Math.max(a,b),site:k};});}   // 北投左右換邊為立體交叉（跨線橋），不需互斥
  range(svc){return this.services[svc];}
  siteOf(i,d){return this.sites.find(k=>k.idx===i&&k.dir===d);}
  busy(site){return this.agents.some(a=>a.site===site);}
  schedule(l){this.q=l.slice().sort((a,b)=>a.t-b.t);}
  _in(o,z){const t=o.s-o.dir*TRAIN_LEN;return Math.max(o.s,t)>z.lo&&Math.min(o.s,t)<z.hi;}
  _clash(a,o,z){if(z.xo)return (a.xover===z.xo)!==(o.xover===z.xo);if(z.site)return (a.site===z.site)!==(o.site===z.site);return (a.lane===1)!==(o.lane===1);}
  zoneClear(site,a){const z=this.zones.find(q=>q.site===site||q.xo===site);return !this.agents.some(o=>o!==a&&o.site!==site&&o.xover!==site&&this._in(o,z));}
  platformFree(idx,lane){const c=this.c[idx];return !this.agents.some(o=>(o.lane===lane||o.xover)&&Math.max(o.s,o.s-o.dir*TRAIN_LEN)>c-PL/2&&Math.min(o.s,o.s-o.dir*TRAIN_LEN)<c+PL/2);}
  mk(svc,extra){const id=this.id++;return {id,no:'T'+String(id).padStart(3,'0'),model:id%2?'C301':'C381',svc,v:0,wait:0,door:0,dwellT:20,site:null,xover:null,...extra};}   // 車型輪流指派為模擬值
  spawn(svc){const [i0]=this.range(svc);
    if(this.single){if(this.agents.length)return false;this.agents.push(this.mk(svc,{dir:1,lane:0,s:this.c[i0]+HALF,phase:'dwell',tgt:i0,turnTgt:i0}));return true;}   // 單線支線：由起點月台直接發車
    const via=this.turnVia[svc]?.[i0]??i0,site=this.siteOf(via,-1);
    if(site.disabled)return false;   // 折返設施被行控停用
    if(site.type==='xover'){const ln=site.dir<0?1:0;if(!this.platformFree(i0,ln)||!this.zoneClear(site,null))return false;   // 站前橫渡線端：在月台換端後出發
      this.agents.push(this.mk(svc,{dir:site.dir,lane:ln,s:site.c+site.dir*HALF,phase:'reverse',tgt:i0,turnTgt:i0,xsite:site}));return true;}
    if(this.busy(site))return false;                                                                  // 由車廠出車
    this.agents.push(this.mk(svc,{dir:-1,lane:1,s:site.c+site.dir*PK_STOP,phase:'pocket',wait:30,tgt:i0,turnTgt:i0,site}));return true;}
  // ---- 行控中心：玩家列車交給營運層折返、指令、折返設施、位置 ----
  adopt({svc,dir,lane,s,tgt}){const via=this.turnVia[svc]?.[tgt]??this.facilityVia[tgt]??tgt,site=this.single?null:this.siteOf(via,dir);
    if(!this.single&&(!site||site.disabled))return null;                                              // 無折返設施或被停用
    const a=this.mk(svc,{dir,lane,s,phase:'dwell',tgt,turnTgt:tgt,pilot:true,wait:20,dwellT:20});this.agents.push(a);return a;}
  command(id,cmd){const a=this.agents.find(o=>o.id===id);if(!a)return '找不到這列車';
    if(cmd==='hold'){a.hold=!a.hold;return a.hold?`${a.no} 已暫停`:`${a.no} 已放行`;}
    if(cmd==='turn'){if(a.pilot)return '玩家列車請按「折返」';a.force=!a.force;return a.force?`${a.no} 將在下一個有折返設施的停靠站（淡水／北投／大安／R01）折返`:`${a.no} 取消折返`;}
    return '未知指令';}
  facilities(){return this.sites.map(k=>({site:k,name:`${this.names[k.idx]} ${k.type==='xover'?'站前橫渡線':k.yard?'北投機廠聯絡線':'尾軌（袋狀軌）'}`,owner:this.agents.find(o=>o.site===k||o.xover===k)}));}
  where(a){let b=0,bd=1e9;this.c.forEach((c,i)=>{const d=Math.abs(c-a.s);if(d<bd){bd=d;b=i;}});return bd<60?`${this.names[b]}站`:`離${this.names[b]}站 ${Math.round(bd)} m`;}
  latY(a,s=a.s){return a.xover||a.site||this.single?0:laneY(a.lane,s,this.stn);}   // 立體交叉的高程
  latX(a,s=a.s){return a.xover?xoverX(a.xover,a.xfrom,s,this.laneFn):a.site?connX(a.lane,s,a.site,this.stn,this.sites):this.laneFn(a.lane,s);}
  dest(a){const [i0,i1]=this.range(a.svc);return (LBL[a.svc]||'')+'往 '+(this.names[a.dir>0?i1:i0]||'');}
  // 列車狀態（對應規格的 IN_SERVICE…PARKED_IN_DEPOT）
  status(a){const [i0,i1]=this.range(a.svc),term=(a.dir>0&&a.tgt===i1)||(a.dir<0&&a.tgt===i0);
    if(a.phase==='reverse')return 'REVERSING_ROUTE';
    if(a.phase==='toPocket')return a.site.yard?'RETURNING_TO_DEPOT':'REVERSING_ROUTE';
    if(a.phase==='pocket')return a.site.yard?'PARKED_IN_DEPOT':'REVERSING_ROUTE';
    if(a.phase==='dwell')return term?(a.wait<10?'PASSENGERS_ALIGHTING':'AT_TERMINUS'):(a.turned?'READY_FOR_NEXT_TRIP':'IN_SERVICE');
    return a.site||a.xover?'RETURNING_TO_MAINLINE':(term&&Math.abs(this.c[a.tgt]-a.s)<700?'APPROACHING_TERMINUS':'IN_SERVICE');}
  // 某站某軌道（lane 0=往 +s 方向、1=往 -s）接下來 n 班車的預估進站秒數（以平均 50 km/h + 每站停 20 s 粗估）
  arrivals(idx,lane,n=3){const out=[],D=14,DW=20,c=this.c;
    const fold=l=>l===2&&this.stn[idx].layout!=='beitou'?0:l;   // 2號軌只在北投才算獨立月台，其他站與 A 線同一月台
    for(const a of this.agents){const [i0,i1]=this.range(a.svc);if(idx<i0||idx>i1)continue;let t=null,label=null;
      if(a.phase==='reverse'){if(idx===a.tgt&&lane===fold(a.lane))out.push({svc:a.svc,dest:this.dest({...a,dir:-a.dir}),sec:Math.max(0,40-a.wait)});continue;}
      if(a.phase==='run'||a.phase==='dwell'){
        if(fold(a.lane)!==lane||(a.dir>0?idx<a.tgt:idx>a.tgt))continue;
        const dist=a.dir*(c[idx]+a.dir*HALF-a.s);if(dist<-1)continue;
        t=idx===a.tgt&&a.phase==='dwell'?0:(a.phase==='dwell'?Math.max(0,a.dwellT-a.wait):0)+Math.max(0,dist)/D+Math.abs(idx-a.tgt)*DW;label=this.dest(a);
      }else{                                          // toPocket / pocket：折返後在另一條軌道的終點站月台出發
        const nl=fold(a.site.outLane??(1-(a.lane===2?0:a.lane)));if(nl!==lane)continue;const nd=-a.dir,term=a.turnTgt??a.site.idx;
        const t0=(a.phase==='toPocket'?Math.abs(a.site.c+a.site.dir*PK_STOP-a.s)/6:0)+(a.phase==='pocket'?Math.max(0,30-a.wait):30)+(PK_STOP+HALF)/7+Math.abs(c[a.site.idx]-c[term])/D;
        if(idx===term)t=t0;else if(nd>0?idx>term:idx<term)t=t0+25+Math.abs(c[idx]-c[term])/D+(Math.abs(idx-term)-1)*DW;
        label=this.dest({...a,dir:nd});}
      if(t!==null)out.push({svc:a.svc,dest:label,sec:t});}
    return out.sort((x,y)=>x.sec-y.sec).slice(0,n);}
  leader(a,limitS){let best=null;const all=this.player?[...this.agents,this.player]:this.agents;
    for(const b of all){
      if(b===a||b.dir!==a.dir||(b.lane===2?0:b.lane)!==(a.lane===2?0:a.lane)||b.phase==='pocket'||(b.phase==='toPocket'&&(b.s-b.site.c)*b.site.dir-TRAIN_LEN>=PK_START))continue;   // 折返列車的車尾完全離開正線後，才不再算前車
      if(limitS!==undefined&&a.dir*(b.s-limitS)>0)continue;                       // 超過折返目標的前車不算
      const g=a.dir*(b.s-a.s)-TRAIN_LEN;if(g>-TRAIN_LEN&&(best===null||g<best))best=g;}
    for(const z of this.zones){const mine=(a.site&&z.site===a.site)||(a.xover&&z.xo===a.xover);if(this._in(a,z))continue;   // 互斥區：衝突列車在區內（或折返列車即將抵達）時，在區前停等
      const dist=a.dir*((a.dir>0?z.lo:z.hi)-a.s);if(dist<0)continue;
      const near=o=>{if(o.phase!=='toPocket')return true;const d=o.dir*((o.dir>0?z.lo:z.hi)-o.s);return d<=900;};   // 折返列車離岔口 900 m 內才保留岔口
      const first=o=>{const od=o.dir*((o.dir>0?z.lo:z.hi)-o.s);return od>=0&&od<250&&(od<dist||(od===dist&&(o.id??0)<(a.id??0)));};   // 兩列同時接近：較近（或編號較小）者先通過
      const block=mine?all.some(o=>o!==a&&this._in(o,z)):(all.some(o=>o!==a&&this._in(o,z)&&this._clash(a,o,z))||all.some(o=>o!==a&&!this._in(o,z)&&this._clash(a,o,z)&&first(o))||(z.site&&this.agents.some(o=>o!==a&&o.site===z.site&&near(o))));
      if(block&&(best===null||dist<best))best=dist;}
    return best;}
  move(a,target,dt,lim,lead){
    const dist=a.dir*(target-a.s);let vmax=Math.min(lim,Math.sqrt(2*AB*Math.max(dist-.3-a.v*.4,0)));
    if(lead!==null)vmax=Math.min(vmax,Math.sqrt(2*AB*Math.max(lead-60,0)));
    if(a.hold)vmax=0;
    a.v=Math.max(0,a.v+Math.max(-AB*1.2*dt,Math.min(AA*dt,vmax-a.v)));a.s+=a.dir*a.v*dt;
    if(dist<=.3||dist-a.v*dt<=.05){a.s=target;a.v=0;return true;}return false;}
  stepAgent(a,dt){
    const [i0,i1]=this.range(a.svc);
    if(a.hold&&a.phase!=='run'&&a.phase!=='toPocket'){a.status='HELD';return;}   // 行控暫停
    if(a.phase==='run'||a.phase==='toPocket'){
      const run=a.phase==='run',tgt=run?this.c[a.tgt]+a.dir*HALF:a.site.c+a.site.dir*PK_STOP;
      let lim=limitFor(a.s,a.dir,this.c);if(a.site)lim=Math.min(lim,run?9:7);
      if(this.move(a,tgt,dt,lim,this.leader(a,run?undefined:tgt))){a.phase=run?'dwell':'pocket';a.wait=0;a.dwellT=(a.tgt===i0||a.tgt===i1)?25:20;if(run&&a.turned&&a.tgt===a.turnTgt)a.turned=true;}
      if(a.site&&a.phase==='run'&&(a.s-a.site.c)*a.site.dir+TRAIN_LEN<PK_START)a.site=null;        // 車尾也離開岔口，才釋放折返線
      if(a.xover){const z=xoZone(a.xover);if(a.xover.sd>0?a.s-TRAIN_LEN>z.hi:a.s+TRAIN_LEN<z.lo){a.lane=1-a.xfrom;a.xover=null;}}   // 橫渡線走完（車尾也通過）→ 併入另一軌
      if(a.phase!=='dwell')a.door=0;
    }else if(a.phase==='dwell'){
      a.wait+=dt;a.v=0;a.door=Math.max(0,Math.min(1,a.wait/3,(a.dwellT-a.wait)/3));
      if(a.wait>=a.dwellT){let term=(a.dir>0&&a.tgt===i1)||(a.dir<0&&a.tgt===i0);
        const via0=this.turnVia[a.svc]?.[a.tgt]??this.facilityVia[a.tgt]??a.tgt;
        if(a.force&&!term&&(this.single||this.siteOf(via0,a.dir)))term=true;else if(a.force&&!term&&!this.siteOf(via0,a.dir))a.force=false;   // 行控指令：在有折返設施的站折返
        if(term){const via=this.turnVia[a.svc]?.[a.tgt]??this.facilityVia[a.tgt]??a.tgt,site=this.single?null:this.siteOf(via,a.dir);
          if(site&&site.disabled){a.status='WAITING_FACILITY';a.v=0;return;}   // 折返設施被停用：在月台等待
          if(this.single||(site&&site.type==='xover')){a.phase='reverse';a.wait=0;a.door=0;a.xsite=site||null;a.turnTgt=a.tgt;a.force=false;}   // 在月台換端（單線支線／站前橫渡線）
          else if(site&&!this.busy(site)&&this.zoneClear(site,a)){a.site=site;a.turnTgt=a.tgt;a.phase='toPocket';a.door=0;a.force=false;}}
        else if(!a.xover||this.zoneClear(a.xover,a)){a.tgt+=a.dir;a.phase='run';a.door=0;}}
    }else if(a.phase==='reverse'){
      a.wait+=dt;a.v=0;a.door=0;
      if(a.wait>=40){this.turns[a.tgt]=(this.turns[a.tgt]||0)+1;a.dir=-a.dir;a.s=this.c[a.tgt]+a.dir*HALF;a.phase='dwell';a.wait=0;a.dwellT=20;a.turned=true;a.xover=a.xsite||null;a.xfrom=a.lane;}   // 換端：車身不動，行車方向反轉
    }else{                                                                  // pocket：尾軌／車廠內換向
      a.wait+=dt;a.v=0;a.door=0;
      if(a.wait>=30&&this.zoneClear(a.site,a)){this.turns[a.site.idx]=(this.turns[a.site.idx]||0)+1;a.s-=a.dir*TRAIN_LEN;a.dir=-a.dir;a.lane=a.site.outLane??(1-(a.lane===2?0:a.lane));a.tgt=a.turnTgt??a.site.idx;a.phase='run';a.turned=true;}}   // 修正：2號軌換向時視為 A 線(0)，避免變成 lane -1 與南行列車同軌對開
    a.status=this.status(a);
  }
  step(dt){this.t+=dt;while(this.q.length&&this.q[0].t<=this.t){if(this.spawn(this.q[0].svc))this.q.shift();else break;}
    for(const a of this.agents)this.stepAgent(a,dt);}
}
