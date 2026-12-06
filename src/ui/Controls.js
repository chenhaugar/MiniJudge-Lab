export function bindControls({physics,cm,hud,doors,auto}){
  const man=()=>{if(auto.enabled)auto.set(false);};   // 手動操作時自動駕駛立刻解除
  const FREE=['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight','ControlLeft','KeyZ'];
  addEventListener('keydown',e=>{
    if((cm.mode==='free'||cm.mode==='walk')&&FREE.includes(e.code)){cm.keys.add(e.code);e.preventDefault();return;}
    if(cm.noDrive&&e.code!=='KeyC'&&e.code!=='KeyH'&&e.code!=='KeyF')return;   // 旁觀者模式：不能操控列車
    switch(e.code){
      case'KeyW':case'ArrowUp':man();physics.stepNotch(1);break;
      case'KeyS':case'ArrowDown':man();physics.stepNotch(-1);break;
      case'Space':man();physics.emergency();e.preventDefault();break;
      case'KeyE':doors.toggle();break;
      case'KeyR':auto.set(!auto.enabled);break;
      case'KeyX':man();physics.emergency();break;   // 自由視角時空白鍵用來上升，改用 X 緊急煞車
      case'KeyC':cm.cycle();break;case'KeyH':hud.toggle();break;
      case'KeyF':document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();break;}
  });
  addEventListener('keyup',e=>cm.keys.delete(e.code));
  const vc=document.getElementById('vc'),btns={},mk=(t,f,c='')=>{const b=document.createElement('button');b.textContent=t;b.className=c;b.tabIndex=-1;
    b.onmousedown=e=>e.preventDefault();b.onclick=f;vc.appendChild(b);return b;};
  vc.appendChild(Object.assign(document.createElement('div'),{textContent:'主控制器',className:'t'}));
  for(let n=5;n>=-7;n--)btns[n]=mk(n>0?'P'+n:n<0?'B'+(-n):'N 惰行',()=>{man();physics.setNotch(n);},n>0?'pw':n<0?'br':'');
  mk('車門 (E)',()=>doors.toggle(),'dr');
  const eb=mk('緊急煞車',()=>{man();physics.emergency();},'eb');
  return {refresh(){for(let n=-7;n<=5;n++)btns[n].classList.toggle('on',!physics.eb&&physics.notch===n);eb.classList.toggle('on',physics.eb);}};
}
