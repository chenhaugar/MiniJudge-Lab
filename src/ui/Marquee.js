import * as THREE from 'three';
// 跑馬燈：Canvas 文字（超出寬度時捲動），可貼在列車前方、車廂內 LED、月台看板。
export class Marquee{
  constructor(w=512,h=96,{fg='#ffb000',bg='#100800',size=52}={}){
    this.cv=document.createElement('canvas');this.cv.width=w;this.cv.height=h;this.x=this.cv.getContext('2d');
    this.tex=new THREE.CanvasTexture(this.cv);this.tex.colorSpace=THREE.SRGBColorSpace;
    Object.assign(this,{w,h,fg,bg,size,off:0,text:'',scroll:true,_tw:0});this.set('');}
  set(text,scroll=true){if(text===this.text&&scroll===this.scroll)return;this.text=text;this.scroll=scroll;this.off=0;this.draw();}
  tick(dt){if(this.scroll&&this._tw>this.w-20){this.off=(this.off+dt*110)%(this._tw+120);this.draw();}}
  draw(){const x=this.x;x.fillStyle=this.bg;x.fillRect(0,0,this.w,this.h);x.font=`bold ${this.size}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;
    x.fillStyle=this.fg;x.textBaseline='middle';this._tw=x.measureText(this.text).width;
    if(this.scroll&&this._tw>this.w-20){x.textAlign='left';x.fillText(this.text,-this.off,this.h/2+2);x.fillText(this.text,-this.off+this._tw+120,this.h/2+2);}
    else{x.textAlign='center';x.fillText(this.text,this.w/2,this.h/2+2);}
    this.tex.needsUpdate=true;}
  dispose(){this.tex.dispose();}
}
