// 純數值模型（不依賴 Three.js）：s = 車頭沿軌道行駛距離 (m)，v = 速度 (m/s)
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const NOTCH_MIN=-7, NOTCH_MAX=5;
export class TrainPhysics{
  constructor({s0=0,maxS=Infinity}={}){
    Object.assign(this,{s:s0,maxS,v:0,notch:0,eb:false,limit:80/3.6,slope:0,accel:0,cmdA:0,doorsClosed:true,atp:false,
      MAXA:1.0,SVC:1.0,EBR:1.3});
  }
  stepNotch(d){ // 緊急煞車需停穩後才可解除
    if(this.eb){ if(this.v<0.05){this.eb=false;this.notch=0;} return; }
    this.notch=clamp(this.notch+d,NOTCH_MIN,NOTCH_MAX);
  }
  setNotch(n){if(this.eb){this.stepNotch(0);return;}this.notch=clamp(n,NOTCH_MIN,NOTCH_MAX);}
  emergency(){this.eb=true;this.notch=NOTCH_MIN;}
  stopDistance(){return this.v*this.v/(2*this.SVC)+this.v*0.6;} // 全力常用煞車 + 0.6s 反應
  update(dt){
    const n=this.notch; let cmd=0;
    if(this.eb) cmd=-this.EBR;
    else if(n<0) cmd=this.SVC*(n/7);
    else if(n>0) cmd=!this.doorsClosed?0:this.MAXA*(n/5)*Math.max(0,1-Math.pow(this.v/this.limit,4));
    this.atp=this.v>this.limit*1.04;             // ATP：超速自動常用煞車
    if(this.atp) cmd=Math.min(cmd,-this.SVC);
    const J=this.eb?3:(cmd>this.cmdA&&cmd>0?0.8:1.5);   // 加加速度限制 (m/s³)
    this.cmdA+=clamp(cmd-this.cmdA,-J*dt,J*dt);
    let a=this.cmdA;
    if(this.v>0) a-=0.01+0.0005*this.v*this.v;   // 滾動與空氣阻力
    a-=9.81*this.slope;                          // 坡度（上坡為正）
    const nv=this.v+a*dt;
    if(nv<=0&&a<=0){this.v=0;this.accel=0;this.cmdA=Math.max(0,this.cmdA);} else {this.v=Math.max(0,nv);this.accel=a;}
    this.s+=this.v*dt;
    if(this.s>=this.maxS){this.s=this.maxS;this.v=0;this.accel=0;}
  }
}
