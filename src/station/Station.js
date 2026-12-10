import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {PL,GATE_W,gateZ,BEITOU_MIRROR} from '../track/layout.js';
import {GROUND_Y} from '../track/Track.js';
import {Marquee} from '../ui/Marquee.js';
const UP=new THREE.Vector3(0,1,0);
const M=(c,r=.7,m=0,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,...o});
const mt={conc:M(0xbdbab4,.95),yel:M(0xf2c200,.6),base:M(0xaab2b8,.45,.6),post:M(0x1d2023,.5,.6),hdr:M(0x2b3036,.5,.5),
  green:M(0x2bff6a,.4,0,{emissive:0x2bff6a,emissiveIntensity:2.5}),amber:M(0xffb000,.4,0,{emissive:0xffb000,emissiveIntensity:2}),
  roof:M(0xe6e8ea,.6,.3),steel:M(0x8d949b,.4,.8),wood:M(0x8a6a48,.8),deck:M(0x9a9da0,.8),lamp:M(0xffffff,.4,0,{emissive:0xfff3dc,emissiveIntensity:2})};
// 月台門玻璃：深色框、橫桿、紅色警示條、淡藍玻璃（Canvas 貼圖，依長度重複，每 0.9 m 一格）
const psdTex=(()=>{const cv=document.createElement('canvas');cv.width=128;cv.height=256;const x=cv.getContext('2d');
  x.fillStyle='rgba(120,165,190,0.32)';x.fillRect(0,0,128,256);x.fillStyle='rgba(235,240,245,0.30)';x.fillRect(8,14,40,90);
  x.fillStyle='#2a2f34';x.fillRect(0,0,9,256);x.fillRect(119,0,9,256);x.fillRect(0,0,128,12);x.fillRect(0,244,128,12);x.fillRect(0,150,128,7);
  x.fillStyle='#d2232a';x.fillRect(9,112,110,4);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;return t;})();
const psdMats=new Map(),psdMat=len=>{const k=Math.max(1,Math.round(len/.9));if(!psdMats.has(k)){const t=psdTex.clone();t.repeat.set(k,1);t.needsUpdate=true;
  const m=M(0xffffff,.08,.3,{map:t,transparent:true,depthWrite:false});m.userData.shared=true;psdMats.set(k,m);}return psdMats.get(k);};
Object.values(mt).forEach(m=>m.userData.shared=true);
// 站體：本地座標 +Z=+s 方向、+X=左側、y=0 軌面；月台面高 1.0 m、長 215 m。每個月台都有月台門與進站預報看板。
// layout：side 側式（A 線月台在右外側、B 線在左外側）｜island 島式（淡水）｜beitou 北投（高架，4 個月台）｜single 單線支線（月台在右側）
//   北投（由 +X 到 -X）：月台1 | 1號軌(往淡水,lane1) | 2號軌(lane2) | 月台2/3 島式 | 3號軌(往象山,lane0) | 4號軌(支線，在支線 Track 上) | 月台4
// 地下站（type=underground）：無月台雨棚（由隧道頂取代）、無橋墩，底板加寬為 22 m。
export class Station{
  constructor(track,{code,name,c,layout,type}){
    Object.assign(this,{code,name,c,track,layout,type,leaves:[[],[],[]],platform:[]});const ug=type==='underground';
    const p=track.pos(c),T=track.tan(c),X=new THREE.Vector3().crossVectors(UP,T).normalize(),g=this.group=new THREE.Group();
    g.position.copy(p);g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,UP,T));const gyl=GROUND_Y-p.y,pierH=-1.7-gyl;
    const cv=document.createElement('canvas');cv.width=512;cv.height=128;const x=cv.getContext('2d');x.fillStyle='#0b3a73';x.fillRect(0,0,512,128);
    x.fillStyle='#fff';x.font='bold 54px "Noto Sans TC",sans-serif';x.textAlign='center';x.fillText(`${code}  ${name}`,256,82);
    this.tex=new THREE.CanvasTexture(cv);this.tex.colorSpace=THREE.SRGBColorSpace;
    this.boards=[0,1,2].map(()=>{const m=new Marquee(512,64,{size:34});m.set(`${code} ${name}`);return m;});   // 進站預報看板（每個月台一塊）
    const gates=gateZ(),buckets=new Map(),add=(w,h,d,m,x,y,z)=>{if(!buckets.has(m))buckets.set(m,[]);buckets.get(m).push(new THREE.BoxGeometry(w,h,d).translate(x,y,z));},   // 靜態方塊依材質合併（效能）
      addMesh=(w,h,d,m,x,y,z)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);g.add(o);return o;};   // 可動門扇另外個別建立
    const sign=(x,y,z,ry,ln)=>{for(const [tx,h,yy] of[[this.tex,1.1,y],[this.boards[ln].tex,.56,y-.85]]){const b=new THREE.Mesh(new THREE.PlaneGeometry(4.5,h),new THREE.MeshBasicMaterial({map:tx}));b.rotation.y=ry;b.position.set(x,yy,z);g.add(b);}};
    const piers=xx=>{if(pierH>3)for(let z=-90;z<=90;z+=30)add(1.4,pierH,1.4,mt.conc,xx,gyl+pierH/2,z);};
    const psd=(lane,xt,out)=>{ // out=+1/-1：月台在軌道的哪一側
      const a=(w,h,d,m,xr,y,z)=>add(w,h,d,m,xt+out*xr,y,z);
      a(.16,.4,PL,mt.hdr,1.95,3.8,0);a(.5,.02,PL,mt.yel,2.4,1.01,0);                         // 門頭、黃色警示線
      let prev=-PL/2;
      for(const gz of[...gates,PL/2+GATE_W/2]){const A=prev,Bz=gz-GATE_W/2;if(Bz>A){a(.06,1.9,Bz-A,psdMat(Bz-A),2.05,2.55,(A+Bz)/2);a(.14,.6,Bz-A,mt.base,1.95,1.3,(A+Bz)/2);}prev=gz+GATE_W/2;}   // 固定段：金屬下裙板 + 玻璃
      for(const gz of gates)for(const dir of[-1,1]){const m=addMesh(.06,2.5,GATE_W/2,psdMat(GATE_W/2),xt+out*1.92,2.25,gz+dir*GATE_W/4);this.leaves[lane].push({m,z0:gz+dir*GATE_W/4,dir});}   // 滑動門扇（1.8 m 開口）
      const posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.18,2.6,.18),mt.base,gates.length*2),lamps=new THREE.InstancedMesh(new THREE.BoxGeometry(.05,.12,.6),mt.green,gates.length),
        disp=new THREE.InstancedMesh(new THREE.BoxGeometry(.04,.16,.5),mt.amber,gates.length),M4=new THREE.Matrix4();
      gates.forEach((gz,i)=>{M4.setPosition(xt+out*1.95,2.3,gz-GATE_W/2);posts.setMatrixAt(2*i,M4);M4.setPosition(xt+out*1.95,2.3,gz+GATE_W/2);posts.setMatrixAt(2*i+1,M4);
        M4.setPosition(xt+out*1.86,3.82,gz);lamps.setMatrixAt(i,M4);M4.setPosition(xt+out*1.86,3.68,gz);disp.setMatrixAt(i,M4);});g.add(posts,lamps,disp);};
    const sidePlat=(lane,xt,out)=>{const a=(w,h,d,m,xr,y,z)=>add(w,h,d,m,xt+out*xr,y,z);
      a(5.75,2.7,PL,mt.conc,4.625,-.35,0);piers(xt+out*5.5);psd(lane,xt,out);
      if(!ug){a(6,.3,PL+6,mt.roof,4.7,5.8,0);a(.4,.08,PL-6,mt.lamp,4.7,5.6,0);a(.4,.08,PL-6,mt.lamp,2.9,5.6,0);for(let z=-63;z<=63;z+=14)a(.35,4.8,.35,mt.steel,6.9,3.4,z);}
      for(const z of[-45,-15,15,45])a(.5,.5,2,mt.wood,5.6,1.25,z);
      for(const z of[-50,-17,17,50])sign(xt+out*6.7,4.5,z,-out*Math.PI/2,lane);this.platform[lane]={xt,out,uMax:7.2};};
    const islandPlat=(la,xa,lb,xb)=>{const cx=(xa+xb)/2;   // la 在 -X 側、lb 在 +X 側，中間一座島式月台
      add(xb-xa-3.5,2.7,PL,mt.conc,cx,-.35,0);piers(cx);psd(la,xa,1);psd(lb,xb,-1);
      if(!ug){add(11,.3,PL+6,mt.roof,cx,5.8,0);add(.4,.08,PL-6,mt.lamp,cx,5.6,0);for(let z=-63;z<=63;z+=14)add(.4,4.8,.4,mt.steel,cx,3.4,z);}
      for(const z of[-45,-15,15,45])add(.5,.5,2,mt.wood,cx,1.25,z);
      for(const z of[-50,-17,17,50]){sign(cx+.3,4.5,z,Math.PI/2,lb);sign(cx-.3,4.5,z,-Math.PI/2,la);}
      this.platform[la]={xt:xa,out:1,uMax:xb-xa-2.2};this.platform[lb]={xt:xb,out:-1,uMax:xb-xa-2.2};};
    const xa=track.laneX(0,c),xb=track.laneX(1,c);
    if(layout==='beitou'){if(BEITOU_MIRROR){add(27,1,PL+250,mt.deck,4.5,-1.2,0);islandPlat(0,xa,2,track.laneX(2,c));sidePlat(1,xb,1);}   // 面向南行 左→右：月台1(側式) | 1號軌 | 2號軌 | 月台2/3(島式) | 3號軌 | 4號軌 | 月台4
      else{add(30,1,PL+250,mt.deck,-3,-1.2,0);islandPlat(2,track.laneX(2,c),0,xa);sidePlat(1,xb,-1);}}   // 西→東：月台1(側式,往淡水) | 1號軌 | 2號軌 | 月台2/3(島式) | 3號軌；4號軌與月台4 在支線 Track 上
    else if(layout==='island'){add(ug?22:17,1,PL+(ug?90:250),mt.deck,0,-1.2,0);islandPlat(0,xa,1,xb);}
    else if(layout==='singleisland'){add(17,1,PL+250,mt.deck,0,-1.2,0);islandPlat(0,xa,1,xb);}   // 新北投：島式 2 股道
    else if(layout==='single'){add(12,1,PL+120,mt.deck,BEITOU_MIRROR?3:-3,-1.2,0);sidePlat(0,0,BEITOU_MIRROR?1:-1);}                                   // 單線支線：月台在右側（月台4 / 新北投）
    else{if(ug)add(22,1,PL+90,mt.deck,0,-1.2,0);sidePlat(0,xa,-1);sidePlat(1,xb,1);}
    for(const [m,gs] of buckets){const mesh=new THREE.Mesh(mergeGeometries(gs),m);mesh.castShadow=!m.transparent;mesh.receiveShadow=true;g.add(mesh);}
    g.updateMatrixWorld(true);
  }
  setOpen(lane,o){for(const l of this.leaves[lane]||[])l.m.position.z=l.z0+l.dir*(GATE_W/2)*o;}
  point(s,x,y,out=new THREE.Vector3()){return this.group.localToWorld(out.set(x,y,s-this.c));}
  dispose(){this.boards.forEach(b=>b.dispose());this.tex.dispose();}
}
