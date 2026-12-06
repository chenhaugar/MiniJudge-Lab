import {LEVEL} from './layout.js';
// 純數值：依站間距產生軌道控制點。每站一段直線平坦區（中心前 pre、後 post，預設各 200 m；有折返線的站加長到 420 m）。
export const STR=300;   // 測試用：預設直線區 pre+post = 300 m
const sm5=t=>t*t*(3-2*t);   // 高程過渡用 smoothstep（最大坡度 = 1.5×落差／長度）
export function buildRoute(route,h0=0){
  const lv=r=>LEVEL[r.type||'elevated'],pts=[[0,lv(route[0]),0]],centers=[];let x=0,z=0,h=h0,d=0;
  const run=(len,step,turn=0,yf=()=>0)=>{const n=Math.max(1,Math.round(len/step)),st=len/n;
    for(let i=1;i<=n;i++){h+=turn/n;x+=Math.sin(h)*st;z+=Math.cos(h)*st;d+=st;pts.push([x,yf(i/n),z]);}};
  route.forEach((r,i)=>{const pre=r.pre??150,post=r.post??150;
    if(i>0){const C=r.gap-(route[i-1].post??150)-pre;const A=lv(route[i-1]),Bv=lv(r),bump=(A===0&&Bv===0)?Math.min(4,C/200):0;   // 高程在站間平滑過渡（高架↔平面↔地下）
      run(C,80,r.turn,t=>A+(Bv-A)*sm5(t)+bump*Math.pow(Math.sin(Math.PI*t),2));}
    run(pre+post,150,0,()=>lv(r));centers.push(d-post);});
  return {pts,centers,length:d};
}
