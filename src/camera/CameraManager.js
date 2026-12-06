import * as THREE from 'three';
import {CAR_L} from '../train/Train.js';
const MODES=[['cab','第一人稱駕駛室'],['front','車頭視角'],['chase','第三人稱追蹤'],['platform','月台視角'],['free','自由攝影機'],['walk','乘客視角（步行）']];
const Q=new THREE.Quaternion(),E=new THREE.Euler();
const FLIP=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI);
export class CameraManager{
  constructor(camera,dom,train,track,getHead,stations=[]){
    Object.assign(this,{stations,camera,train,track,getHead,yaw:0,pitch:0,cy:0,cp:0,keys:new Set(),drag:false});this.i=0;
    this.chase={d:35,h:9};this.look=new THREE.Vector3();this.train.setCab(true);
    dom.addEventListener('mousedown',()=>this.drag=true);
    dom.addEventListener('click',()=>{if(['cab','free','walk'].includes(this.mode)&&document.pointerLockElement!==dom)dom.requestPointerLock?.();}); // 點一下鎖定滑鼠：之後不必按住左鍵，移動滑鼠即可轉向
    addEventListener('mouseup',()=>this.drag=false);
    addEventListener('mousemove',e=>{if(!this.drag&&document.pointerLockElement!==dom)return;const dx=e.movementX*.003,dy=e.movementY*.003,cl=(v,m)=>Math.max(-m,Math.min(m,v));
      if(this.mode==='free'||this.mode==='walk'){this.yaw-=dx;this.pitch=cl(this.pitch-dy,this.mode==='walk'?1.4:1.5);}else if(this.mode==='cab'){this.cy=cl(this.cy-dx,1.2);this.cp=cl(this.cp-dy,.5);}});
    dom.addEventListener('wheel',e=>{e.preventDefault();
      if(this.mode==='free')camera.position.addScaledVector(camera.getWorldDirection(new THREE.Vector3()),-e.deltaY*.05);
      else if(this.mode==='chase'){if(e.altKey)this.chase.h=THREE.MathUtils.clamp(this.chase.h+e.deltaY*.01,2,40);else this.chase.d=THREE.MathUtils.clamp(this.chase.d+e.deltaY*.03,12,150);}},{passive:false});
  }
  get mode(){return MODES[this.i][0];} get label(){return MODES[this.i][1];}
  snap(){this._snap=true;}
  allow(list){this.allowed=list;}
  setMode(n){this.i=MODES.findIndex(m=>m[0]===n);this.keys.clear();this.cy=this.cp=0;this.train.setCab(n==='cab');
    if(document.pointerLockElement&&!['cab','free','walk'].includes(n))document.exitPointerLock();}
  cycle(){const al=this.allowed||MODES.map(m=>m[0]);let j=this.i;for(let t=0;t<MODES.length;t++){j=(j+1)%MODES.length;if(al.includes(MODES[j][0]))break;}
    this.setMode(MODES[j][0]);if(this.mode==='free'){const e=new THREE.Euler().setFromQuaternion(this.camera.quaternion,'YXZ');this.yaw=e.y;this.pitch=e.x;}}
  update(dt){ // 只讀取列車/軌道狀態，不會改動列車
    const c=this.camera,s=this.getHead(),T=this.track,car=this.train.cars[0],m=this.mode;if(m==='walk')return;
    if(m==='cab'||m==='front'){
      if(m==='cab')c.position.set(.6,2.55,CAR_L/2-1.4);else c.position.set(0,1.5,CAR_L/2+.3);
      car.localToWorld(c.position);car.getWorldQuaternion(c.quaternion);c.quaternion.multiply(FLIP);if(m==='cab')c.quaternion.multiply(Q.setFromEuler(E.set(this.cp,this.cy,0,'YXZ')));
    }else if(m==='chase'){   // 追蹤：與行進方向無關，以車頭/車尾位置決定
      const cs=this.train.cars,hd=cs[0].position,tl=cs[cs.length-1].position,dv=new THREE.Vector3().subVectors(hd,tl).setY(0).normalize(),k=this._snap?1:1-Math.exp(-dt*5);
      const want=tl.clone().addScaledVector(dv,-this.chase.d).addScaledVector(new THREE.Vector3(-dv.z,0,dv.x),5).add(new THREE.Vector3(0,this.chase.h,0));
      c.position.lerp(want,k);this.look.lerp(cs[2].position.clone().add(new THREE.Vector3(0,2,0)),k);c.lookAt(this.look);this._snap=false;
    }else if(m==='platform'){   // 月台視角：站在離列車最近、已載入的車站月台上看列車
      let best=null,bd=1e9;for(const it of this.stations)if(it.obj){const d=it.obj.group.position.distanceTo(car.position);if(d<bd){bd=d;best=it;}}
      if(best){const o=best.obj,xl=o.group.worldToLocal(car.position.clone()).x,px=best.layout==='island'?0:(xl<0?-6.7:6.7);o.point(best.c-45,px,2.6,c.position);}
      c.lookAt(this.train.cars[2].position.clone().add(new THREE.Vector3(0,2,0)));
    }else{
      c.quaternion.setFromEuler(new THREE.Euler(this.pitch,this.yaw,0,'YXZ'));
      const d=new THREE.Vector3(+this.keys.has('KeyD')-+this.keys.has('KeyA'),0,+this.keys.has('KeyS')-+this.keys.has('KeyW'));
      const sp=(this.keys.has('KeyZ')?60:20)*dt,k=this.keys;   // Z：加速
      c.position.add(d.applyQuaternion(c.quaternion).multiplyScalar(sp));
      c.position.y+=(+k.has('Space')-+(k.has('ShiftLeft')||k.has('ShiftRight')||k.has('ControlLeft')))*sp;   // 空白鍵上升、Shift 下降（世界垂直方向，類似 Minecraft 旁觀模式）
    }
  }
}
