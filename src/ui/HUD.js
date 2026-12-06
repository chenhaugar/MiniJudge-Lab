export class HUD{
  constructor(){const g=id=>document.getElementById(id);this.e={kmh:g('kmh'),lim:g('lim'),notch:g('notch'),warn:g('warn'),stop:g('stop'),rem:g('rem'),grade:g('grade'),cam:g('cam'),svc:g('svc'),nx:g('nx'),dst:g('dst'),eta:g('eta'),door:g('door'),msg:g('msg'),root:g('hud')};}
  toggle(){this.e.root.classList.toggle('hide');}
  update(p,track,camLabel,i={}){
    const e=this.e;e.kmh.textContent=Math.round(p.v*3.6);e.lim.textContent=Math.round(p.limit*3.6);
    e.notch.textContent=p.eb?'緊急煞車 EB':p.notch>0?`牽引 P${p.notch}`:p.notch<0?`常用煞車 B${-p.notch}`:'N 惰行';
    e.warn.textContent=p.atp?'ATP 超速自動煞車':'';e.stop.textContent=Math.round(p.stopDistance())+' m';
    e.rem.textContent=Math.max(0,Math.round(track.length-p.s))+' m';e.grade.textContent=(p.slope*100).toFixed(1)+' %';e.cam.textContent=camLabel;e.svc.textContent=i.svc||'';e.nx.textContent=i.nx||'';e.dst.textContent=i.dst||'';e.eta.textContent=i.eta||'';e.door.textContent=i.door||'';e.msg.textContent=i.msg||'';
  }
}
