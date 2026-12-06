import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CAR_L,GAP,N_CARS,BOGIE,DOORS,TRAIN_LEN} from '../track/layout.js';
import {Marquee} from '../ui/Marquee.js';
export {CAR_L,GAP,N_CARS};
export const WHEEL_R=.43;
const M=(c,r=.5,m=.2,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,...o});
const mat={body:M(0xe9edf0,.35,.5),stripe:M(0xd2232a,.4,.3),glass:M(0x9fb8c8,.08,.4,{transparent:true,opacity:.38,depthWrite:false}),dark:M(0x222528,.8,.3),
  seat:M(0x2f5d8a,.9,0),floor:M(0x6d7278,.8,.1),lamp:M(0xffffff,.4,0,{emissive:0xfff4dd,emissiveIntensity:2}),steel:M(0xc4cbd1,.3,.9),door:M(0xb7c0c7,.4,.6),doorv:M(0xffffff,.35,.55,{vertexColors:true}),
  bogie:M(0x3b3f44,.6,.7),head:M(0xffffff,.3,0,{emissive:0xfff4cc,emissiveIntensity:2}),tail:M(0x550000,.4,0,{emissive:0xff1010,emissiveIntensity:1.5})};
const B=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
const paint=(g,hex)=>{const c=new THREE.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[3*i]=c.r;a[3*i+1]=c.g;a[3*i+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;};
const wheelGeo=new THREE.CylinderGeometry(WHEEL_R,WHEEL_R,.13,16).rotateZ(Math.PI/2);
const SEGS=(()=>{const s=[];let a=-CAR_L/2;for(const d of DOORS){s.push([a,d-.7]);a=d+.7;}s.push([a,CAR_L/2]);return s;})(),cache={};
// 車廂幾何（空心車體：側牆在車門處開口，內有地板、座椅、扶手、燈、LED）。依 材質 合併，快取共用。
function parts(kind){if(cache[kind])return cache[kind];
  const P={body:[],stripe:[],glass:[],dark:[],seat:[],floor:[],lamp:[],steel:[],bogie:[],head:[],tail:[],led:[]},H=CAR_L/2,D={};
  P.floor.push(B(3.0,.1,CAR_L-.2,0,.95,0));P.body.push(B(3.2,.15,CAR_L,0,3.575,0));P.dark.push(B(2.8,.5,CAR_L-1,0,.6,0));
  for(const e of[-1,1]){const solid=(e>0&&kind==='head')||(e<0&&kind==='tail');
    if(solid)P.body.push(B(3.2,2.5,.15,0,2.25,e*(H-.075)));else for(const sx of[-1,1])P.body.push(B(1.0,2.5,.15,sx*1.1,2.25,e*(H-.075)));}
  for(const sd of[-1,1]){
    for(const [a,b] of SEGS){const z=(a+b)/2,l=b-a;P.body.push(B(.1,.9,l,sd*1.55,1.45,z),B(.1,.6,l,sd*1.55,3.2,z));
      P.stripe.push(B(.02,.22,l,sd*1.61,1.45,z));P.glass.push(B(.04,1.0,l-.1,sd*1.55,2.4,z));}
    for(const dz of DOORS){P.body.push(B(.1,.5,1.5,sd*1.55,3.25,dz));
      for(const o of[-.85,.85])P.steel.push(new THREE.CylinderGeometry(.025,.025,2.2,6).translate(sd*.95,2.1,dz+o));
      P.led.push(new THREE.PlaneGeometry(1.2,.225).rotateY(sd>0?-Math.PI/2:Math.PI/2).translate(sd*1.49,3.3,dz));
      for(const dir of[-1,1]){const z=dz+dir*.35;(D[sd+':'+dir]??=[]).push(paint(B(.08,2.0,.7,sd*1.64,2.0,z),0xb9c0c6),paint(B(.09,.85,.42,sd*1.645,2.45,z),0x142029),paint(B(.09,.12,.7,sd*1.645,1.06,z),0x2a2f34));}}
    for(const [a,b] of SEGS.slice(1,-1)){const z=(a+b)/2,l=b-a-.2;P.seat.push(B(.5,.45,l,sd*1.25,1.25,z),B(.12,.55,l,sd*1.45,1.75,z));}
    P.steel.push(new THREE.CylinderGeometry(.025,.025,CAR_L-3,6).rotateX(Math.PI/2).translate(sd*.55,3.15,0));}
  P.lamp.push(B(.3,.05,CAR_L-4,0,3.49,0));
  const N={body:[],glass:[],dark:[],stripe:[],lamp:[]};   // 錐形車頭（程序化示意，非特定車型）：上緣向後削的斜面、傾斜擋風玻璃、中央緊急逃生門、低位頭燈與紅色飾帶
  {const NL=3.2,nose=new THREE.BoxGeometry(3.2,2.5,NL),pa=nose.attributes.position;
    for(let i=0;i<pa.count;i++){let x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i);if(z>0){x*=.86;if(y>0)z-=1.6;}pa.setXYZ(i,x,y,z);}
    nose.translate(0,2.25,H+NL/2);nose.computeVertexNormals();N.body.push(nose);
    N.glass.push(new THREE.PlaneGeometry(2.5,1.6).rotateX(-.57).translate(0,2.84,H+2.05));
    N.dark.push(new THREE.PlaneGeometry(.95,1.2).rotateX(-.57).translate(0,1.95,H+2.62));N.stripe.push(B(2.9,.2,.1,0,1.5,H+2.9));
    for(const x of[-1.05,1.05])N.lamp.push(B(.38,.2,.06,x,1.22,H+3.04));}
  const rot=a=>a.map(g=>g.clone().rotateY(Math.PI));   // 車尾 = 車頭旋轉 180°（兩端相同）
  if(kind==='head'){for(const k of['body','glass','dark','stripe'])P[k].push(...N[k]);P.head.push(...N.lamp);}
  if(kind==='tail'){for(const k of['body','glass','dark','stripe'])P[k].push(...rot(N[k]));P.tail.push(...rot(N.lamp));}
  for(const z of[-BOGIE,BOGIE]){P.bogie.push(B(2.0,.25,3,0,.6,z));for(const x of[-.7175,.7175])for(const dz of[-1.1,1.1])P.bogie.push(wheelGeo.clone().translate(x,WHEEL_R,z+dz));}
  const out={};for(const k in P)if(P[k].length)out[k]=mergeGeometries(P[k],false);
  out.doors=Object.fromEntries(Object.entries(D).map(([k,v])=>[k,mergeGeometries(v,false)]));return cache[kind]=out;}

function addCab(g){ // 駕駛室：儀表台、窗框、速度表(Canvas)、主控制器
  const cab=new THREE.Group();cab.visible=false;g.add(cab);g.cab=cab;
  const bx=(w,h,d,m,x,y,z,p=cab)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);p.add(o);return o;};
  bx(3,.9,.8,mat.dark,0,1.9,CAR_L/2-.4);for(const x of[-1.45,1.45])bx(.15,1.4,.15,mat.dark,x,3.0,CAR_L/2-.2);bx(3.2,.2,1,mat.dark,0,3.7,CAR_L/2-.5);
  const cv=document.createElement('canvas');cv.width=cv.height=256;const tex=new THREE.CanvasTexture(cv);tex.center.set(.5,.5);tex.rotation=Math.PI;tex.colorSpace=THREE.SRGBColorSpace;
  const pl=new THREE.Mesh(new THREE.PlaneGeometry(.6,.6),new THREE.MeshBasicMaterial({map:tex}));pl.rotation.x=-Math.PI/2;pl.position.set(.45,2.36,CAR_L/2-.55);cab.add(pl);
  const piv=new THREE.Group();piv.position.set(-.55,2.36,CAR_L/2-.5);cab.add(piv);bx(.04,.28,.04,mat.dark,0,.14,0,piv);
  const k=new THREE.Mesh(new THREE.SphereGeometry(.035),mat.stripe);k.position.y=.29;piv.add(k);g.gauge={cv,tex,piv,key:''};
}
function makeCar(i,tr){
  const kind=i===0?'head':i===N_CARS-1?'tail':'mid',P=parts(kind),g=new THREE.Group(),shell=new THREE.Group();g.add(shell);g.shell=shell;g.doorMeshes=[];
  for(const k of['body','stripe','glass','dark','seat','floor','lamp','steel','head','tail']){if(!P[k])continue;const m=new THREE.Mesh(P[k],mat[k]);m.castShadow=(k==='body'||k==='dark');shell.add(m);}
  if(P.led)shell.add(new THREE.Mesh(P.led,tr.ledMat));
  for(const [k,geo] of Object.entries(P.doors)){const [sd,dir]=k.split(':').map(Number),m=new THREE.Mesh(geo,mat.doorv);m.castShadow=true;shell.add(m);g.doorMeshes.push({m,side:sd,dir});}
  g.add(Object.assign(new THREE.Mesh(P.bogie,mat.bogie),{castShadow:true}));
  if(kind==='tail'){const sg=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.34).rotateX(-.57).rotateY(Math.PI),tr.frontMat);sg.position.set(0,3.36,-(CAR_L/2+1.75));shell.add(sg);}   // 車尾顯示板（與車頭相同）
  if(kind==='head'){const sg=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.34),tr.frontMat);sg.position.set(0,3.36,CAR_L/2+1.75);sg.rotation.x=-.57;shell.add(sg);   // 前方跑馬燈（目的地）
    const sp=new THREE.SpotLight(0xfff2d0,60,150,.5,.6);sp.position.set(0,1.4,CAR_L/2+3);sp.target.position.set(0,1,CAR_L/2+33);g.add(sp,sp.target);
    if(tr.opts.cab)addCab(g);}
  return g;}
export class Train{
  constructor(opts={}){this.opts=opts;this.group=new THREE.Group();this.cars=[];
    this.led=new Marquee(512,96);this.front=new Marquee(512,96,{fg:'#ff3b2f',size:60});
    this.ledMat=new THREE.MeshBasicMaterial({map:this.led.tex});this.frontMat=new THREE.MeshBasicMaterial({map:this.front.tex});
    for(let i=0;i<N_CARS;i++){const c=makeCar(i,this);this.cars.push(c);this.group.add(c);}
    this._F=new THREE.Vector3();this._B=new THREE.Vector3();}
  get length(){return TRAIN_LEN;}
  setDestination(dest,info){this.front.set(dest,false);this.led.set(info||dest,true);}
  tick(dt){this.led.tick(dt);}
  setCab(on){const c=this.cars[0];if(!c.cab)return;c.shell.visible=!on;c.cab.visible=on;}
  setDoors(side,open){for(const c of this.cars)for(const d of c.doorMeshes)if(d.side===side)d.m.position.z=d.dir*.72*open;}
  updateCab(v,limit,notch,eb){
    const c=this.cars[0],g=c.gauge;if(!g||!c.cab.visible)return;
    g.piv.rotation.x=notch>=0?notch/5*.6:notch/7*.9;
    const kmh=Math.round(v*3.6),lim=Math.round(limit*3.6),key=`${kmh}|${lim}|${notch}|${eb}`;if(key===g.key)return;g.key=key;
    const x=g.cv.getContext('2d'),cx=128,cy=140,R=100,a=k=>(135+Math.min(k,160)/160*270)*Math.PI/180;
    x.fillStyle='#071018';x.fillRect(0,0,256,256);x.strokeStyle='#5a7080';x.lineWidth=3;x.fillStyle='#cfe';x.font='13px sans-serif';x.textAlign='center';
    x.beginPath();x.arc(cx,cy,R,a(0),a(160));x.stroke();
    for(let k=0;k<=160;k+=20){const t=a(k),c1=Math.cos(t),s1=Math.sin(t);x.beginPath();x.moveTo(cx+c1*(R-12),cy+s1*(R-12));x.lineTo(cx+c1*R,cy+s1*R);x.stroke();x.fillText(k,cx+c1*(R-26),cy+s1*(R-26)+4);}
    x.strokeStyle='#ff5a4a';x.lineWidth=6;x.beginPath();x.arc(cx,cy,R+6,a(lim),a(160));x.stroke();
    const t=a(kmh);x.strokeStyle='#ffd34a';x.lineWidth=4;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+Math.cos(t)*(R-18),cy+Math.sin(t)*(R-18));x.stroke();
    x.fillStyle='#fff';x.font='bold 40px sans-serif';x.fillText(kmh,cx,cy+60);x.font='14px sans-serif';x.fillText('km/h  限速 '+lim,cx,cy+80);
    x.fillStyle=eb?'#ff5a4a':'#7fd1ff';x.fillText(eb?'EB':notch>0?'P'+notch:notch<0?'B'+(-notch):'N',cx,cy-30);g.tex.needsUpdate=true;}
  // s = 車頭位置、dir = 行進方向(+1/-1)；poseFn(s,out) 回傳該 s 處（含橫向軌位）的世界座標。每節車廂以前後轉向架取樣，彎道/坡度自然跟隨。
  update(s,dir,poseFn){
    this.cars.forEach((car,i)=>{const c=s-dir*(i*(CAR_L+GAP)+CAR_L/2);
      poseFn(c+dir*BOGIE,this._F);poseFn(c-dir*BOGIE,this._B);
      car.position.copy(this._F).add(this._B).multiplyScalar(.5);car.lookAt(this._F);});
    this.group.updateMatrixWorld(true);}
}
