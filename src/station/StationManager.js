import {Station} from './Station.js';
import {HALF,sideFor} from '../track/layout.js';
const LOAD0=1800;  // 場景分區載入：只建立列車前後 1.8 km 內的車站，其餘釋放記憶體
export class StationManager{
  constructor(world,track,route,services){
    this.world=world;this.track=track;this.views={};this.LOAD=LOAD0;this.services=services||{full:[0,track.centers.length-1],short:[6,23]};
    this.items=track.centers.map((c,i)=>({...route[i],idx:i,c,layout:route[i].layout||'side',type:route[i].type||'elevated',obj:null,pOpen:[0,0,0],o:[0,0,0],doorSides:null}));
  }
  // 玩家方向視角：u = 沿行進方向的距離；dir=-1 時車站順序反轉。每站附 sStop（車頭停車點）、setOpen（玩家車門→月台門同步）。
  view(dir,svc='full'){const L=this.track.length,lane=dir>0?0:1,[i0,i1]=this.services[svc];
    return this.views[dir+svc]??=(dir>0?this.items:[...this.items].reverse()).filter(it=>it.idx>=i0&&it.idx<=i1).map(it=>({code:it.code,name:it.name,idx:it.idx,ref:it,doorSide:sideFor(it.layout,lane,dir),
      sStop:(dir>0?it.c:L-it.c)+HALF,setOpen(o){it.pOpen[lane]=o;}}));}
  update(s,s2=s){   // 玩家列車與觀看者（鏡頭）任一方附近都要保留
    for(const it of this.items){const near=Math.abs(it.c-s)<this.LOAD||Math.abs(it.c-s2)<this.LOAD;
      if(near&&!it.obj){it.obj=new Station(this.track,it);this.world.scene.add(it.obj.group);for(let l=0;l<3;l++)it.obj.setOpen(l,it.o[l]||0);}
      else if(!near&&it.obj){this.world.scene.remove(it.obj.group);dispose(it.obj.group);it.obj.dispose();it.obj=null;}}
  }
  apply(){for(const it of this.items)if(it.obj)for(let l=0;l<3;l++)it.obj.setOpen(l,it.o[l]||0);}
  tick(dt,cp){for(const it of this.items)if(it.obj&&(!cp||it.obj.group.position.distanceTo(cp)<350))it.obj.boards.forEach(b=>b.tick(dt));}   // 只更新附近月台的跑馬燈
  updateBoards(ops){const f=s=>s<25?'進站中':s<75?'即將進站':Math.round(s/60)+' 分';   // 每個月台的「幾分鐘後進站」
    for(const it of this.items)if(it.obj)[0,1,2].forEach(l=>{if(it.layout!=='beitou'&&l===2)return;const a=ops.arrivals(it.idx,l,3);it.obj.boards[l].set(a.length?a.map(x=>`${x.dest} ${f(x.sec)}`).join('　｜　'):`${it.code} ${it.name}`);});}
}
function dispose(g){g.traverse(o=>{if(o.geometry)o.geometry.dispose();const m=o.material;
  if(m&&!m.userData.shared){if(m.map)m.map.dispose();m.dispose();}if(o.isInstancedMesh)o.dispose();});}
