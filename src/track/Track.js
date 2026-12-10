import * as THREE from 'three';
import {ROUTE,START_HEADING} from '../metro-data.js';
import {buildRoute} from './routeBuilder.js';
import {laneX,laneXSingle,laneY,connX,limitFor,sitesFor,SITE_DEFS,PL,PK_START,PK_BLEND,PK_STOP,XO_LEN,FLY_L,BT_N,BT_S,xoZone,xoverX} from './layout.js';
const UP=new THREE.Vector3(0,1,0),_T=new THREE.Vector3(),_X=new THREE.Vector3();
export const GROUND_Y=-8;
const sm=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export class Track{
  constructor(route=ROUTE,{h0=START_HEADING,origin=null,siteDefs=SITE_DEFS,single=false}={}){this.single=single;   // origin：支線起點（世界座標）
    const {pts,centers}=buildRoute(route,h0),P=pts.map(p=>new THREE.Vector3(p[0]+(origin?origin.x:0),p[1],p[2]+(origin?origin.z:0)));
    this.centers=centers;this.types=route.map(r=>r.type||'elevated');this.layouts=route.map(r=>r.layout||'side');
    this.stn=centers.map((c,i)=>({c,layout:this.layouts[i],ug:this.types[i]==='underground'}));this.sites=sitesFor(centers,siteDefs);
    this.cx=P.reduce((a,p)=>a+p.x,0)/P.length;this.cz=P.reduce((a,p)=>a+p.z,0)/P.length;
    this.curve=new THREE.CatmullRomCurve3(P,false,'centripetal');this.curve.arcLengthDivisions=3000;this.length=this.curve.getLength();
    this.cutSegs=[];this.group=this._build();
  }
  _u(s){return Math.min(1,Math.max(0,s/this.length));}
  pos(s,o=new THREE.Vector3()){return this.curve.getPointAt(this._u(s),o);}
  tan(s,o=new THREE.Vector3()){return this.curve.getTangentAt(this._u(s),o).normalize();}
  nearestS(p,hint=0){ // 把任意世界座標投影到路線上最近的 s（以 hint 附近優先搜尋，太遠則全線粗掃）
    const P=new THREE.Vector3();let best=hint,bd=1e18;
    const scan=(a,b,st)=>{for(let s=Math.max(0,a);s<=Math.min(this.length,b);s+=st){this.pos(s,P);const d=P.distanceToSquared(p);if(d<bd){bd=d;best=s;}}};
    scan(hint-600,hint+600,20);if(bd>300*300){bd=1e18;scan(0,this.length,100);scan(best-100,best+100,10);}else scan(best-20,best+20,2);
    return best;}
  laneX(lane,s){return this.single?laneXSingle(lane,s,this.stn):laneX(lane,s,this.stn,this.sites);}
  limitAt(s,dir=1){return limitFor(s,dir,this.centers);}
  pose(s,lane,out,x,y){this.pos(s,out);this.tan(s,_T);_X.crossVectors(UP,_T).normalize();out.y+=y??(this.single?0:laneY(lane,s,this.stn));return out.addScaledVector(_X,x??this.laneX(lane,s));}
  halfAt(s){let h=7.2;for(const st of this.stn)if(st.ug){const d=Math.abs(s-st.c);h=Math.max(h,7.2+4.8*(1-sm((d-PL/2-25)/40)));}return h;}   // 隧道半寬 7.2 m（列車最外側軌位 ±4 m + 車寬 1.6 m 仍有餘裕，不再撞牆）   // 隧道半寬：站區加寬到 11 m
  _sweep(step,ox,oy,w,h,mat,s0=0,s1=this.length){ // 沿曲線掃出矩形斷面；ox 可為 s 的函數
    const fx=typeof ox==='function'?ox:()=>ox,fy=typeof oy==='function'?oy:()=>oy,n=Math.max(2,Math.ceil((s1-s0)/step)+1),P=new THREE.Vector3(),T=new THREE.Vector3(),X=new THREE.Vector3(),C=[[-w/2,0],[w/2,0],[w/2,h],[-w/2,h]],rings=[];
    for(let i=0;i<n;i++){const s=Math.min(s0+i*step,s1);this.pos(s,P);this.tan(s,T);X.crossVectors(UP,T).normalize();const o=fx(s);
      rings.push(C.map(([cx,cy])=>[P.x+X.x*(o+cx),P.y+fy(s)+cy,P.z+X.z*(o+cx)]));}
    const v=[],ix=[];
    for(let i=0;i<n-1;i++)for(let f=0;f<4;f++){const b=v.length/3;v.push(...rings[i][f],...rings[i][(f+1)%4],...rings[i+1][f],...rings[i+1][(f+1)%4]);ix.push(b,b+1,b+2,b+1,b+3,b+2);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.userData.own=true;return m;
  }
  _ribbon(step,s0,s1,fn,mat){ // 曲面帶：fn(s,P,X)→[Ax,Ay,Az,Bx,By,Bz]（牆面、隧道頂、水面…）
    const n=Math.max(2,Math.ceil((s1-s0)/step)+1),P=new THREE.Vector3(),T=new THREE.Vector3(),X=new THREE.Vector3(),v=[],ix=[];
    for(let i=0;i<n;i++){const s=Math.min(s0+i*step,s1);this.pos(s,P);this.tan(s,T);X.crossVectors(UP,T).normalize();v.push(...fn(s,P,X));}
    for(let i=0;i<n-1;i++){const a=2*i;ix.push(a,a+1,a+2,a+1,a+3,a+2);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.userData.own=true;return m;
  }
  _ranges(f){const r=[],P=new THREE.Vector3();let a=null;for(let s=0;s<=this.length;s+=10){const y=this.pos(s,P).y;if(f(y)){if(a===null)a=s;}else if(a!==null){r.push([a,s]);a=null;}}if(a!==null)r.push([a,this.length]);return r;}
  _build(){
    const G=new THREE.Group(),L=this.length,M=(c,r,m)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,side:THREE.DoubleSide});
    const bal=M(0x6b6762,.95,0),rail=M(0x9aa1a8,.35,.9),ties=[],yardPiers=[],CH=500,chunks=new Map();   // 效能：軌道幾何依 500 m 分塊，cull() 依距離隱藏
    const put=(k,o)=>{if(!chunks.has(k)){const g=new THREE.Group();chunks.set(k,g);G.add(g);}chunks.get(k).add(o);return o;};
    const split=(s0,s1,fn)=>{for(let a=Math.floor(s0/CH)*CH;a<s1;a+=CH){const lo=Math.max(a,s0),hi=Math.min(a+CH,s1);if(hi-lo>1)put(a/CH,fn(lo,hi));}};
    const track=(xf,s0,s1,yf=()=>0)=>{split(s0,s1,(a,b)=>this._sweep(4,xf,s=>yf(s)-.7,4.2,.5,bal,a,b));for(const d of[-.7175,.7175])split(s0,s1,(a,b)=>this._sweep(3,s=>xf(s)+d,s=>yf(s)-.17,.07,.17,rail,a,b));
      for(let s=s0+.3;s<s1;s+=1.2)ties.push([s,xf(s),yf(s)]);};
    const deckM=M(0x9a9da0,.8,0);split(0,L,(a,b)=>this._sweep(6,0,-1.7,12,1,deckM,a,b));                       // 橋面／隧道底板（12 m）
    track(s=>this.laneX(0,s),0,L,s=>this.single?0:laneY(0,s,this.stn));if(!this.single)track(s=>this.laneX(1,s),0,L);
    if(this.single)for(const st of this.stn)if(st.layout==='singleisland')track(s=>this.laneX(1,s),st.c-PL/2-120,L);   // 新北投：第 2 股道（備用）               // A 線(往象山)、B 線(往淡水)
    for(const k of this.sites){
      if(k.type==='xover'){const z=xoZone(k);for(const u of[0,1])track(s=>xoverX(k,u,Math.min(z.hi,Math.max(z.lo,s)),(l,q)=>this.laneX(l,q)),z.lo,z.hi);continue;}   // 站前橫渡線（雙向交叉渡線，淡水／R01）                                                // 折返線：兩條渡線 + 中央折返軌（袋狀軌／折返器）
      const [a,b]=k.dir>0?[k.c+PK_START,k.c+PK_START+PK_BLEND]:[k.c-PK_START-PK_BLEND,k.c-PK_START];
      for(const lane of[0,1,...(k.outLane!==undefined?[k.outLane]:[])])track(s=>connX(lane,s,k,this.stn,this.sites),a,b);
      const sg=Math.sign(k.px)||1;
      const ext=k.yard?130:20,[p,q]=k.dir>0?[b,k.c+PK_STOP+ext]:[k.c-PK_STOP-ext,a];track(()=>k.px,p,q);   // 折返軌（淡水轉折軌／大安袋狀軌；北投為車廠，位於右側）
      for(let j=1;j<=k.yard;j++)track(s=>{const e=(s-k.c)*k.dir,t=Math.min(1,Math.max(0,(e-(PK_START+PK_BLEND))/60));return k.px+sg*4*j*t*t*(3-2*t);},p,q);   // 車廠股道（間距 4 m）
      if(k.yard){G.add(this._sweep(6,k.px+sg*6,-1.7,24,1,M(0x9a9da0,.8,0),p,q));for(let s=p+15;s<q;s+=30)yardPiers.push([s,k.px+sg*6]);}}
    for(const st of this.stn)if(st.layout==='beitou')track(s=>laneX(2,s,this.stn,this.sites),st.c-PL/2-120,st.c+PL/2+120,s=>laneY(2,s,this.stn));   // 2號軌從遠處與 A 線併軌處開始（不再憑空出現）   // 北投 2號軌（月台2）
    const tieG=new THREE.BoxGeometry(2.4,.14,.26),tieMt=M(0x4a4a4c,.8,0),p=new THREE.Vector3(),T=new THREE.Vector3(),X=new THREE.Vector3(),Mx=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new THREE.Vector3();
    const basis=s=>{this.pos(s,p);this.tan(s,T);X.crossVectors(UP,T).normalize();Mx.makeBasis(X,UP,T);};
    {const by=new Map();for(const t of ties){const k=Math.floor(t[0]/CH);if(!by.has(k))by.set(k,[]);by.get(k).push(t);}   // 軌枕：每塊一個 InstancedMesh
      for(const [k,list] of by){const im=new THREE.InstancedMesh(tieG,tieMt,list.length);list.forEach(([s,x,ty],i)=>{basis(s);Mx.setPosition(p.x+X.x*x,p.y-.17+ty,p.z+X.z*x);im.setMatrixAt(i,Mx);});put(k,im);}}
    // 北投前後兩處立體交叉：南行軌抬高的橋面與橋墩
    const bp=[];for(const st of this.stn)if(st.layout==='beitou')for(const cc of[st.c-BT_N,st.c+BT_S]){
      G.add(this._sweep(6,s=>this.laneX(0,s),s=>laneY(0,s,this.stn)-1.7,5,1,M(0x9a9da0,.8,0),cc-FLY_L,cc+FLY_L));
      for(let s=cc-FLY_L+20;s<cc+FLY_L;s+=40){const y=laneY(0,s,this.stn);if(y>2.5)bp.push([s,this.laneX(0,s),y]);}}
    if(bp.length){const bm=new THREE.InstancedMesh(new THREE.BoxGeometry(4,1,1.8),M(0xb4b2ac,.9,0),bp.length);
      bp.forEach(([s,x,y],i)=>{basis(s);const h=p.y+y-1.7-GROUND_Y;q.setFromRotationMatrix(Mx);Mx.compose(new THREE.Vector3(p.x+X.x*x,GROUND_Y+h/2,p.z+X.z*x),q,sc.set(1,h,1));bm.setMatrixAt(i,Mx);});G.add(bm);}
    {const np=Math.floor(L/30),pg=new THREE.BoxGeometry(10,1,1.8),pm=M(0xb4b2ac,.9,0),by=new Map();   // 橋墩：只在高架段（離地 > 1.5 m），每塊一個 InstancedMesh
      for(let i=0;i<np;i++){basis(i*30+15);const h=p.y-1.7-GROUND_Y;if(h<1.5)continue;q.setFromRotationMatrix(Mx);const k=Math.floor((i*30+15)/CH);
        if(!by.has(k))by.set(k,[]);by.get(k).push(new THREE.Matrix4().compose(new THREE.Vector3(p.x,GROUND_Y+h/2,p.z),q.clone(),new THREE.Vector3(1,h,1)));}
      for(const [k,ms] of by){const im=new THREE.InstancedMesh(pg,pm,ms.length);ms.forEach((m,i)=>im.setMatrixAt(i,m));im.castShadow=true;put(k,im);}}
    if(yardPiers.length){const yp=new THREE.InstancedMesh(new THREE.BoxGeometry(22,1,1.8),M(0xb4b2ac,.9,0),yardPiers.length);   // 車廠平台橋墩
      yardPiers.forEach(([s,x],i)=>{basis(s);const h=p.y-1.7-GROUND_Y;q.setFromRotationMatrix(Mx);Mx.compose(new THREE.Vector3(p.x+X.x*x,GROUND_Y+h/2,p.z+X.z*x),q,h<1.5?sc.set(1e-4,1e-4,1e-4):sc.set(1,h,1));yp.setMatrixAt(i,Mx);});G.add(yp);}
    // 地下段：入口 U 形明挖槽（地面開口）→ 封閉隧道（牆、頂、燈）
    const tm=M(0x85878a,.9,0),lamps=[];
    for(const [a,b] of this._ranges(y=>y<-8.5)){
      for(const sd of[-1,1])split(a,b,(u,v)=>this._ribbon(5,u,v,(s,P,X)=>{const x=sd*this.halfAt(s);return [P.x+X.x*x,P.y-1.7,P.z+X.z*x,P.x+X.x*x,Math.min(P.y+6.5,GROUND_Y),P.z+X.z*x];},tm));}
    for(const [a,b] of this._ranges(y=>y<-14.7)){
      split(a,b,(u,v)=>this._ribbon(5,u,v,(s,P,X)=>{const h=this.halfAt(s);return [P.x+X.x*h,P.y+6.5,P.z+X.z*h,P.x-X.x*h,P.y+6.5,P.z-X.z*h];},tm));
      for(let s=a+6;s<b;s+=14){basis(s);lamps.push([p.x,p.y+6.3,p.z,Mx.clone(),s]);}}
    if(lamps.length){const lg=new THREE.BoxGeometry(.5,.06,3),lmt=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xfff1d6,emissiveIntensity:2.2}),by=new Map();   // 隧道燈：每塊一個 InstancedMesh
      for(const l of lamps){const k=Math.floor(this._lampS(l)/CH);if(!by.has(k))by.set(k,[]);by.get(k).push(l);}
      for(const [k,ls] of by){const lm=new THREE.InstancedMesh(lg,lmt,ls.length);ls.forEach(([x,y,z,m],i)=>{m.setPosition(x,y,z);lm.setMatrixAt(i,m);});put(k,lm);}}
    for(const [a,b] of this._ranges(y=>y<-8&&y>=-14.7)){const P=new THREE.Vector3();   // 開口段 → 地面挖洞的線段（折線）
      let prev=null;for(let s=a;s<=b+15;s+=15){this.pos(Math.min(s,L),P);if(prev)this.cutSegs.push([prev[0],prev[1],P.x,P.z]);prev=[P.x,P.z];}}
    this.chunks=chunks;return G;
  }
  _lampS(l){return l[4];}
  cull(s,R=1600){for(const [k,g] of this.chunks)g.visible=Math.abs((k+.5)*500-s)<R+250;}   // 只顯示視點附近的軌道分塊
}
