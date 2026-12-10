import * as THREE from 'three';
import {GROUND_Y} from '../track/Track.js';
import {PL} from '../track/layout.js';
// 沿全線連續生成的沿線景觀（以 400 m 分塊、依玩家位置動態載入／釋放）：不再只有車站附近才有場景。
const CH=400,UP=new THREE.Vector3(0,1,0);
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
function winTex(){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='#8b8f94';x.fillRect(0,0,64,64);x.fillStyle='#2b3a48';
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)x.fillRect(j*16+3,i*16+3,10,9);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return t;}
const MID=[[14,32,14,0xb9b4aa],[12,20,16,0xa9b2ba],[18,46,14,0xc2b8a6]],TALL=[[16,110,16,0x9fb3c4],[14,75,14,0xb4b8bd],[20,60,18,0xa7a39a]];
const shared={};const get=(k,f)=>shared[k]??=f();
export class Scenery{
  constructor(world,track,route,avoid=[]){this.world=world;this.track=track;this.route=route;this.avoid=avoid;this.RAD=1700;   // avoid：{x,z,r} 圓形禁建區（支線、車廠、另一條線）
    this.chunks=new Map();this.WT=winTex();}
  theme(s){let bi=0,bd=1e9;this.track.centers.forEach((c,i)=>{const d=Math.abs(c-s);if(d<bd){bd=d;bi=i;}});return bi;}
  update(s,s2=s){   // 玩家列車與觀看者（鏡頭）附近的分塊都保留
    const kmax=Math.floor(this.track.length/CH),rg=x=>[Math.floor((x-this.RAD)/CH),Math.floor((x+this.RAD)/CH)],R=[rg(s),rg(s2)];
    for(const [k0,k1] of R)for(let k=Math.max(0,k0);k<=Math.min(k1,kmax);k++)if(!this.chunks.has(k))this.chunks.set(k,this.build(k));
    for(const [k,g] of this.chunks)if(!R.some(([k0,k1])=>k>=k0-1&&k<=k1+1)){this.world.scene.remove(g);g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.userData.own)o.geometry.dispose();});this.chunks.delete(k);}}
  build(k){
    const T=this.track,g=new THREE.Group(),s0=k*CH,s1=s0+CH,bi=this.theme(s0+CH/2),theme=this.route[bi].theme,R=rng(k*7919+13);
    const P=new THREE.Vector3(),Tn=new THREE.Vector3(),X=new THREE.Vector3(),q=new THREE.Quaternion(),sc=new THREE.Vector3(),Mx=new THREE.Matrix4();
    const put=(geo,mat,n,gen,shadow)=>{if(n<=0)return;const m=new THREE.InstancedMesh(geo,mat,n);
      for(let i=0;i<n;i++){const o=gen();T.pos(o.s,P);T.tan(o.s,Tn);X.crossVectors(UP,Tn).normalize();q.setFromAxisAngle(UP,Math.atan2(Tn.x,Tn.z)+(o.ry||0));
        const px=P.x+X.x*o.x,pz=P.z+X.z*o.x,bad=this.avoid.some(a=>(a.x-px)*(a.x-px)+(a.z-pz)*(a.z-pz)<a.r*a.r);
        Mx.compose(new THREE.Vector3(px,o.y,pz),q,bad?sc.set(1e-4,1e-4,1e-4):sc.set(o.sx??1,o.sy??1,o.sz??1));m.setMatrixAt(i,Mx);}
      m.castShadow=shadow;g.add(m);};
    const S=()=>s0+R()*CH,side=()=>R()<.5?-1:1;
    const water=()=>g.add(T._ribbon(25,s0,s1+25,(s,Pp,Xv)=>[Pp.x-Xv.x*40,GROUND_Y+.4,Pp.z-Xv.z*40,Pp.x-Xv.x*420,GROUND_Y+.4,Pp.z-Xv.z*420],get('water',()=>new THREE.MeshStandardMaterial({color:0x2d6f94,roughness:.12,metalness:.35,side:THREE.DoubleSide}))));
    const buildings=(n,sg,tall)=>{(tall?TALL:MID).forEach(([w,h,d,c],ci)=>{const key='b'+(tall?'T':'M')+ci;
      const mat=get(key,()=>{const m=new THREE.MeshStandardMaterial({color:c,map:this.WT.clone(),roughness:.85});m.map.repeat.set(w/8,h/8);return m;}),geo=get('g'+key,()=>new THREE.BoxGeometry(w,h,d));
      put(geo,mat,n,()=>({s:S(),x:(sg||side())*(28+R()*140),y:GROUND_Y+h/2,ry:Math.floor(R()*4)*Math.PI/2}),true);});};
    const trees=(n,sg)=>put(get('gtree',()=>new THREE.IcosahedronGeometry(3,1)),get('mtree',()=>new THREE.MeshStandardMaterial({color:0x3f7d3a,roughness:.9,flatShading:true})),n,
      ()=>{const s=1+R()*1.5;return {s:S(),x:(sg||side())*(26+R()*190),y:GROUND_Y+2.6*s,sx:s,sy:s*.9,sz:s};},false);
    const hills=(n,kk,sg)=>put(get('ghill',()=>new THREE.ConeGeometry(70,45,10)),get('mhill',()=>new THREE.MeshStandardMaterial({color:0x56803f,roughness:1,flatShading:true})),n,
      ()=>{const a=kk*(1+R()*.6),b=kk*(1+R()*.8);return {s:S(),x:(sg||side())*(70*a+45+R()*80),y:GROUND_Y+22*b,sx:a,sy:b,sz:a};},false);   // 山丘離軌道 ≥ 其半徑 + 45 m，不會撞進軌道
    if(theme==='river'){water();buildings(2,1);trees(14);}
    else if(theme==='mangrove'){water();trees(90);}
    else if(theme==='town'){buildings(7);trees(12);}
    else if(theme==='wetland'){water();hills(2,1,1);trees(25,1);buildings(1,1);}
    else if(theme==='park'){trees(70);buildings(2);}
    else if(theme==='highrise'){buildings(4,0,true);trees(6);
      const c=T.centers[bi];if(c>=s0&&c<s1){const m=get('mtower',()=>new THREE.MeshStandardMaterial({color:0x5f8f8a,roughness:.25,metalness:.4}));   // 台北101 示意塔（程序化，非實景）
        for(let i=0;i<8;i++){const w=26-i*1.6,b=new THREE.Mesh(new THREE.BoxGeometry(w,36,w),m);T.pose(c-90,0,P,-100);b.position.set(P.x,GROUND_Y+18+i*36,P.z);b.castShadow=true;g.add(b);}
        const sp=new THREE.Mesh(new THREE.CylinderGeometry(.8,2.5,60,8),m);sp.position.set(P.x,GROUND_Y+8*36+30,P.z);g.add(sp);}}
    else if(theme==='mountain'){hills(3,1.6,1);trees(40,1);buildings(2,-1);}
    this.world.scene.add(g);return g;}
}
