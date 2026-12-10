export function bindSettings({S,auto,stations,jump,setQuality,turnback}){
  const g=id=>document.getElementById(id),chk=g('auto'),ts=g('ts'),spd=g('spd'),sv=g('spdv'),js=g('jump');
  stations.forEach((s,i)=>js.add(new Option(`${s.code} ${s.name}`,i)));
  chk.onchange=()=>{auto.set(chk.checked);chk.blur();};
  ts.onchange=()=>{S.timeScale=+ts.value;ts.blur();};
  spd.oninput=()=>{S.speedCap=+spd.value;sv.textContent=spd.value;};spd.onchange=()=>spd.blur();
  g('go').onclick=()=>{jump(+js.value,+g('dir').value);g('go').blur();};
  const q=g('qual'),tb=g('turn');q.onchange=()=>{setQuality(q.value);q.blur();};tb.onclick=()=>{turnback();tb.blur();};
  for(const e of[chk,ts,spd,js,g('dir'),g('go'),q,tb])e.addEventListener('keydown',ev=>ev.preventDefault());   // 避免方向鍵／空白鍵改動控制項
  return {sync(){chk.checked=auto.enabled;},turnBtn:tb};
}
