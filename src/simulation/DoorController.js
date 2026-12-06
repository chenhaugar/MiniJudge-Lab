// 車門／月台門狀態機（不依賴 Three.js，可單獨測試）
export const ZONE=2.0, OPEN_T=3, CLOSE_T=3, WARN_T=1.5;
export class DoorController{
  constructor({physics,train,stations,beep=()=>{}}){Object.assign(this,{physics,train,stations,beep,state:'closed',open:0,t:0,msg:'',msgT:0,st:null,_b:0});}
  say(m){this.msg=m;this.msgT=3;}
  reset(){this.state='closed';this.open=0;this.t=0;this.msg='';this.st=null;this.train.setDoors(1,0);this.train.setDoors(-1,0);this.physics.doorsClosed=true;}
  stationHere(){return this.stations.find(s=>Math.abs(this.physics.s-s.sStop)<=ZONE)||null;}
  toggle(){
    if(this.state==='closed'){
      if(this.physics.v>0.05)return this.say('列車行駛中，無法開門');
      const st=this.stationHere();if(!st)return this.say('不在月台停車區，無法開門');
      this.st=st;this.side=st.doorSide??1;this.state='opening';
    }else if(this.state==='open'||this.state==='opening'){this.state='warning';this.t=0;this._b=0;}
  }
  _chime(dt){this._b-=dt;if(this._b<=0){this.beep(880,.18);this._b=.5;}}
  update(dt){
    if(this.msgT>0&&(this.msgT-=dt)<=0)this.msg='';
    if(this.state==='opening'){this.open=Math.min(1,this.open+dt/OPEN_T);if(this.open>=1)this.state='open';}
    else if(this.state==='warning'){this.t+=dt;this._chime(dt);if(this.t>=WARN_T)this.state='closing';}
    else if(this.state==='closing'){this.open=Math.max(0,this.open-dt/CLOSE_T);this._chime(dt);if(this.open<=0){this.state='closed';this.beep(520,.3);}}
    this.train.setDoors(this.side??1,this.open);if(this.st)this.st.setOpen(this.open);
    this.physics.doorsClosed=this.state==='closed';   // 車門未關妥 → 禁止牽引
  }
}
