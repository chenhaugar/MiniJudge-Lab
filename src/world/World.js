import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GROUND_Y} from '../track/Track.js';
const SKY=new THREE.Color(0x9cc4e4),DARK=new THREE.Color(0x050608);
export class World{
  constructor(canvas){
    const r=this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    r.setPixelRatio(Math.min(devicePixelRatio,2));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
    r.toneMapping=THREE.ACESFilmicToneMapping;r.outputColorSpace=THREE.SRGBColorSpace;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x9cc4e4);this.scene.fog=new THREE.Fog(0x9cc4e4,150,1800);
    this.camera=new THREE.PerspectiveCamera(65,1,.1,3000);
    this.envTex=this.scene.environment=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),0.04).texture;   // 環境反射：金屬材質不再發黑
    this.hemi=new THREE.HemisphereLight(0xcfe6ff,0x6a6a60,1.1);this.tl=new THREE.PointLight(0xfff0d8,0,70,1.6);this.scene.add(this.hemi,this.tl);this.ug=0;this.cutU={value:[]};
    const s=this.sun=new THREE.DirectionalLight(0xfff1d6,2.6);s.castShadow=true;s.shadow.mapSize.set(2048,2048);
    Object.assign(s.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:300});s.shadow.bias=-0.0004;
    this.scene.add(s,s.target);
    const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d');x.fillStyle='#5d7a4a';x.fillRect(0,0,256,256);
    for(let i=0;i<5000;i++){x.fillStyle=`hsl(${85+Math.random()*30},${25+Math.random()*20}%,${25+Math.random()*20}%)`;x.fillRect(Math.random()*256,Math.random()*256,3,3);}
    const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1000,1000);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
    const g=this.ground=new THREE.Mesh(new THREE.PlaneGeometry(20000,20000),(()=>{const gm=new THREE.MeshStandardMaterial({map:t,roughness:1});this.gm=gm;gm.onBeforeCompile=sh=>{   // 地面可挖洞：地下段入口的 U 形明挖槽
      sh.uniforms.uSeg={value:Array.from({length:64},()=>new THREE.Vector4())};sh.uniforms.uN={value:0};this.gu=sh.uniforms;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform vec4 uSeg[64];uniform int uN;\nfloat dseg(vec2 p,vec4 s){vec2 a=s.xy,b=s.zw,pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.,1.);return length(pa-ba*h);}').replace('void main() {','void main() {\nfor(int i=0;i<64;i++){if(i>=uN)break;if(dseg(vWP.xz,uSeg[i])<7.3)discard;}');};return gm;})());
    g.rotation.x=-Math.PI/2;g.position.set(100,GROUND_Y,850);g.receiveShadow=true;this.scene.add(g);
    const onResize=()=>{r.setSize(innerWidth,innerHeight,false);this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();};
    this.resize=onResize;addEventListener('resize',onResize);onResize();
  }
  followSun(p){this.sun.target.position.copy(p);this.sun.position.copy(p).add(new THREE.Vector3(60,90,40));this.sun.target.updateMatrixWorld();}
  setShadows(size){const r=this.renderer;r.shadowMap.enabled=size>0;this.sun.castShadow=size>0;if(size>0){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(size,size);}
    this.scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>m.needsUpdate=true);});}   // 畫質：陰影開關與解析度
  setCuts(segs){this._cuts=segs.slice(0,64);if(this.gu)this._applyCuts();}
  _applyCuts(){this._cuts.forEach((s,i)=>this.gu.uSeg.value[i].set(...s));this.gu.uN.value=this._cuts.length;}
  setUnderground(f){this.ug=f;this.hemi.intensity=1.1*(1-f)+.3*f;this.sun.intensity=2.6*(1-f);this.scene.environment=f>.5?null:this.envTex;
    this.scene.background.lerpColors(SKY,DARK,f);this.scene.fog.color.copy(this.scene.background);this.scene.fog.far=1800*(1-f)+160*f;this.tl.intensity=f*35;}
  render(){if(this.gu&&this._cuts&&this.gu.uN.value!==this._cuts.length)this._applyCuts();if(this.ug>0)this.tl.position.copy(this.camera.position).y+=2;this.renderer.render(this.scene,this.camera);}
}
