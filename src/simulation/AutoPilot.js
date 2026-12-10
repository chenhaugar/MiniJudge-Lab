// 自動駕駛（不依賴 Three.js）：自動進站停靠 → 開門 → 停留 → 關門 → 發車 → 前往下一站；終點停妥後自動結束。
export class AutoPilot{
  constructor({physics,doors,stations,limits,dwell=10}){Object.assign(this,{physics,doors,stations,limits,dwell,enabled:false,t:0,serviced:new Set()});}
  set(on,keepHere=false){this.enabled=on;this.t=0;this.serviced=new Set();if(on&&!keepHere){const h=this.doors.stationHere();if(h)this.serviced.add(h);}}
  reset(){this.set(this.enabled);}
  update(dt){
    if(!this.enabled)return;const p=this.physics,d=this.doors;
    if(d.state!=='closed'){p.setNotch(-4);if(d.state==='open'){this.t+=dt;if(this.t>this.dwell)d.toggle();}return;}   // 乘客上下車
    const here=d.stationHere();
    if(here&&!this.serviced.has(here)&&p.v<.05){this.serviced.add(here);this.t=0;d.toggle();p.setNotch(-4);return;}
    const nxt=this.stations.find(s=>!this.serviced.has(s)&&s.sStop>p.s-3);
    if(!nxt){p.setNotch(-5);if(p.v<.05){this.set(false);if(this.onEnd)this.onEnd();}return;}
    const v=p.v,dist=nxt.sStop-.3-p.s;
    let aReq=dist>.4?v*v/(2*Math.max(dist-v*.5,.3)):0;                                   // 進站所需減速度（含煞車延遲）
    for(const [from,lim] of this.limits()){const ds=from-p.s;if(ds>0&&v>lim)aReq=Math.max(aReq,(v*v-lim*lim)/(2*Math.max(ds-v*.5,.3)));}   // 前方限速
    if(v>p.limit+.3)aReq=Math.max(aReq,.6);
    let n;
    if(dist<=.4)n=v<.3?-5:-7;                                                           // 到標：煞停
    else if(aReq>.55)n=-Math.min(7,Math.ceil(aReq*7*1.1));                             // 依所需減速度施加煞車
    else{const vt=dist<30?Math.min(p.limit,Math.max(.7,Math.sqrt(dist))):p.limit,e=vt-v;  // 巡航／末段蠕行
      n=e>2?5:e>1?3:e>.4?2:e>-.3?0:-1;}
    p.setNotch(n);
  }
}
