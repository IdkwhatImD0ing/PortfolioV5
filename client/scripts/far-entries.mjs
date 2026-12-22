/**
 * A second construction at viewing distance, in metres from paifang in
 * arch.py and the two courtyards in areas/steles.py and areas/formation.py.
 * The proxy decimator removed the thin roof, architrave and paving faces
 * but retained an expensive cluster of screens without their supports.
 * This pack owns only the two entries and the formation's stone bed.
 *
 * node client/scripts/far-entries.mjs [samples=80] [output]
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Shop } from "./architectural-timber.mjs";
import { lightArchitecture } from "./architectural-light.mjs";
import { writeCastings } from "./forge-pack.mjs";

const samples=Number(process.argv[2]??80);
const folder=new URL("../public/sect/",import.meta.url);
const data=gunzipSync(readFileSync(new URL("full/backdrop.glb.gz",folder)));
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),"");
scene.updateMatrixWorld(true);
const names=["red","ink","teal","metal","wall","tile","court","brass","lacquer","jade","basalt","bracket","lamp"];
const meshes=[];
const tau=Math.PI*2;

function hip(g,m,y,z,half,deep,H) {
  const height=.676*deep, ridge=half-deep*.865;
  const taps=[-1,-.827,-.6,0,.6,.827,1];
  const roof=(t,u,dir)=>{
    const d=Math.pow(Math.abs(t),5.);
    const roll=(1-u)*(1-u);
    return [m+t*(ridge+u*(half-ridge)),y+dir*u*deep,z+roll*height+d*u*u*deep*.293];
  };
  for(const k of [-1,1]) {
    for(let i=1;i<taps.length;i++){
      const s=taps[i-1],t=taps[i];
      for(let j=0;j<3;j++) {
        const quad=[roof(s,j/3,k),roof(t,j/3,k),roof(t,(j+1)/3,k),roof(s,(j+1)/3,k)];
        g.patch("tile",k>0?quad:quad.reverse());
      }
      const roll=[roof(s,1,k),roof(t,1,k)];
      g.patch("ink",[...roll,...roll.map(([x,y,z])=>[x,y,z-.013*H]).reverse()]);
    }
    for(const dir of [-1,1]) {
      for(let i=0;i<3;i++){
        const a=i/3,b=(i+1)/3;
        const mid=u=>[m+k*(ridge+u*(half-ridge)),y,z+(1-u)*(1-u)*height];
        const quad=[roof(k,a,dir),roof(k,b,dir),mid(b),mid(a)];
        g.patch("tile",k*dir<0?quad:quad.reverse());
        g.bar("teal",roof(k,a,dir),roof(k,b,dir),.0068*H,5);
      }
      const p=roof(k,1,dir);
      g.bar("tile",p,[p[0]+k*.014*H,p[1]+dir*.016*H,p[2]+.027*H],.009*H,5,.187);
    }
    const p=m+k*ridge;
    g.bar("tile",[p,y,z+height],[p+k*.04*H,y,z+height+.024*H],H*.011,5,.53);
  }
  g.box("tile",m,y,z+height+.005*H,ridge*2+.032*H,.035*H,.036*H);
  g.box("ink",m,y,z-.011*H,1.81*half,1.66*deep,.027*H);
}

function entry(g,width,H,y,base) {
  const cr=.018*width+.05,span=width-2*(cr+.06*H),gap=span*.25;
  for(const k of [-2,-1,1,2]){
    const x=k*gap;
    const footing=.085*H;
    const w=cr*2.32;
    const rise=H*(Math.abs(k)===1?.852:.642);
    g.vessel("red",x,y,[[cr*1.06,base+footing*.84],[cr*1.028,base+.34*H],[cr*.91,base+rise]],12);
    g.box("wall",x,y,base+footing*.42,w,w,footing*1.22);
    g.box("wall",x,y,base+footing,w+.14,w+.14,.113);
    g.vessel("brass",x,y,[[1.164*cr,base+footing],[1.12*cr,base+footing+.173]],10);
    for(const side of [-1,1]) {
      g.box("wall",x,y+side*.91*w,base+footing*.27,w*.471,w*.833,footing*.88);
      g.bar("wall",[x-.181*w,y+side*.916*w,base+footing*.824],
        [x+.181*w,y+side*.916*w,base+footing*.824],.35*footing,8);
    }
  }
  for (const i of [-1,0,1]){
    const m=i*1.5*gap,l=i?gap:gap*2;
    const rise=base+H*(i?.48:.64);
    const panel=H*(i?.07:.11);
    const d=1.6*cr;
    const a=rise+.035*H,b=a+panel,c=b+.045*H;
    g.box("teal",m,y,(rise+a)*.5,l,d,a-rise);
    g.box("teal",m,y,(b+c)*.5,l,d*1.08,c-b);
    g.box(H<20.?"red":"lacquer",m,y,(a+b)*.5,l,.42*d,panel);
    g.box("metal",m,y,rise+.034,l,d*1.09,.061);
    g.box("metal",m,y,b,l,d*1.126,.06);
    g.box("bracket",m,y,c+.016*H,l+2*cr,.068*H,.032*H);
    const divisions=i?5:9;
    for(let j=0;j<divisions;j++) {
      const x=m+(j/(divisions-1)-.5)*l;
      g.box("ink",x,y,c+.028*H,.044*H,.119*H,.032*H);
      g.box("teal",x,y,c+.038*H,.067*H,.131*H,.018*H);
      if(j>0&&j<divisions-1)g.box("brass",x,y-.064*H,c+.029*H,.018*H,.021*H,.011*H);
      if(!i||!j||j===divisions-1) continue;
      g.box("ink",x,y-.29*d,(a+b)*.5,.074,.1,panel*.86);
    }
    for(const [z,th] of [[.5*(b+c),d*.562],[rise+.0175*H,d*.521]]) {
      const stroke=H*.0026;
      const hi=H*.012;
      for(const sign of [-1,1]) {
        g.box("metal",m,y-th,z+sign*hi,l-cr*1.64,stroke,stroke);
        const e=m+sign*(l*.5-cr*1.65);
        g.box("metal",e,y-th,z,stroke,stroke,hi*2);
      }
    }
    if(!i && H<20.) {
      g.box("metal",0,y-.5*d,(a+b)*.5,.422*l,panel*.16,panel*.86);
      g.box("ink",0,y-.58*d,(a+b)*.5,.396*l,panel*.16,panel*.764);
    }
    const beam=(i?.5:1)*gap;
    for(const k of [-1,1]) {
      const u=m+k*(beam-cr);
      g.bar("ink",[u,y,rise-.066*l],[u-k*.148*l,y,rise],.019*l,4);
    }
    const ov=.035*H+.06*l;
    const outer=cr+.2+ov,inner=i?.15:outer;
    hip(g,m+i*(outer-inner)*.5,y,c+H*.05,(l+outer+inner)*.5,.035*H+ov,H);
  }
}

function plaza(g) {
  const n=72;
  function course(mat,a,b,z) {
    const at=(x,r)=>[r*Math.cos(x*tau/n),r*Math.sin(x*tau/n),z];
    for(let i=0;i<n;i++) g.patch(mat,[at(i,a),at(i,b),at(i+1,b),at(i+1,a)]);
  }
  course("basalt",.1,17.65,.056);
  course("jade",17.65,18.85,.049);
  course("court",18.85,20.5,.049);
  course("basalt",20.5,23.5,.049);
  course("court",23.5,45.64,.049);
  course("brass",45.64,46.12,.049);
  course("wall",46.12,50.05,.049);
  for(let i=0;i<n;i++){
    const p=(i,z)=>[50.05*Math.cos(i*tau/n),50.05*Math.sin(i*tau/n),z];
    g.patch("wall",[p(i,-.674),p(i+1,-.674),p(i+1,.049),p(i,.049)]);
  }
  for(const k of [-1,1]) {
    g.box("wall",0,k*29.412,-.043,4,35.512,.31);
    g.box("wall",0,k*53.37,-.51,k<0?14:12,15.261,1.117);
    g.box("wall",0,k*61.523,-.39,8,.981,.354);
  }
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI*.25;
    const c=Math.cos(a),s=Math.sin(a);
    const x=29*c,y=29*s;
    g.vessel("wall",x,y,[[3.38,.032],[3.17,.372],[2.821,.456],[2.721,.702],[2.1,.732]],8);
    g.bar("brass",[23.73*c,23.73*s,.076],[18.61*c,18.61*s,.076],.227,4);
    g.vessel("ink",24.6*c,24.6*s,[[.76,.074],[.487,1.632],[.938,1.947],[.934,2.23]],6);
    g.vessel("lamp",24.6*c,24.6*s,[[.428,2.183],[.367,2.63],[.037,3.427]],6);
    for(let j=0;j<3;j++){
      const r=13.64+1.449*j;
      g.axes(r*c,r*s,a);
      if((i+j)%2===0) for(const k of [-1,1])g.box("metal",0,1.299*k,.109,.715,2,.118);
      else g.box("metal",0,0,.109,.715,4.58,.118);
    }
    g.axes(0,0,0);
  }
  g.vessel("wall",0,0,[[11.14,.026],[11.14,.511],[9.74,.511],[9.74,1.042],[8.563,1.042],[8.563,1.562]],36);
  g.vessel("brass",0,0,[[2.106,1.53],[2.04,1.916],[1.357,2.41],[1.359,2.72],[.64,3.144],[.493,5.64]],12);
  // The two arcs meet the gate footings, leaving the central aisle free.
  for(const k of [-1,1]) {
    let last;
    for(let j=0;j<=36;j++) {
      const t=.186+j/36*(Math.PI-.318);
      const x=49.391*k*Math.sin(t),y=-49.391*Math.cos(t);
      const point=[x,y,1.21];
      g.box("wall",x,y,.697,.287,.287,1.386);
      if(last){
        g.bar("wall",last,point,.132,4);
        g.bar("wall",[last[0],last[1],.374],[x,y,.374],.159,4);
      }
      last=point;
    }
  }
}

for(const [id,x0,h0,z0,yaw,w,h,yGate,floor] of [
  ["formation",65,220,-1195,Math.atan2(-190,150),22,17,-46.5,0],
  ["steles",5,185,-905,Math.atan2(120,140),34,24,-50,-.34],
]){
  const c=Math.cos(yaw), s=Math.sin(yaw);
  const local=p=>new Vector3((p.x-x0)*c-(p.z-z0)*s,-(p.z-z0)*c-(p.x-x0)*s,p.y-h0);
  const world=([x,y,z])=>new Vector3(x0+x*c-y*s,z+h0,z0-x*s-y*c);
  const {light}=JSON.parse(readFileSync(new URL("full/live/"+id+"/index.json",folder)));
  const cuts=[],occluders=[];
  const formation=id==="formation";
  scene.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.name.startsWith("proxy"+id+"c"))return;
    const p=mesh.geometry.attributes.position,ix=mesh.geometry.index;
    const ps=Array.from({length:p.count},(_,j)=>new Vector3().fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld));
    const v=ps.map(local),ranges=[];
    const near=q=>Math.abs(q.x)<w*.54&&Math.abs(q.y-yGate)<.173*h&&q.z>=floor-.34&&q.z<h+.03;
    const low=q=>q.z>=-.238&&q.z<=.108&&Math.hypot(q.x,q.y)<51.21;
    const hub=q=>q.z>=-.122&&q.z<1.587&&Math.hypot(q.x,q.y)<11.811;
    for(let i=0;i<ix.count;i+=3){
      const a=ix.getX(i),b=ix.getX(i+1),d=ix.getX(i+2);
      const u=v[a],z=v[b],r=v[d];
      const arch=near(u)&&near(z)&&near(r)&&Math.max(u.z,z.z,r.z)>floor+.124;
      const ground=formation && ((low(u)&&low(z)&&low(r))||(hub(u)&&hub(z)&&hub(r)));
      if(arch||ground){
        if(ranges.at(-1)===i) ranges[ranges.length-1]=i+3;
        else ranges.push(i,i+3);
      }else{
        for(const q of [a,b,d])occluders.push(ps[q].x,ps[q].y,ps[q].z);
      }
    }
    if(!ranges.length)return;
    let hash=2166136261;
    for(let i=0;i<ix.count;i++)hash=Math.imul(hash^ix.getX(i),16777619);
    cuts.push({name:mesh.name,count:ix.count,hash,ranges});
    console.log(mesh.name,ranges.length/2,"cuts",ranges.reduce((n,x,i)=>n+(i%2?x:-x),0)/3);
  });
  if(cuts.length!==2)throw Error("Check "+id+" site geometry");
  const g=new Shop(id);
  entry(g,w,h,yGate,floor);
  if(formation) plaza(g);
  else {
    g.box("wall",0,-47,-.963,17.992,18.132,1.348);
    g.box("wall",0,-37.99,-.47,15,1.031,.713);
    for(const k of [-1,1]){
      g.vessel("wall",7*k,-42,[[.641,-.38],[.552,.089],[.249,.164],[.254,1.538],[.46,1.782]],8);
      g.box("lamp",7*k,-42,2.01,.486,.518,.577);
      g.box("ink",7*k,-42,2.41,.831,.831,.161);
    }
  }
  meshes.push(...lightArchitecture({
    samples,parts:[g],world,light,names,occluders,labelsName:"_COURSE",
    divide:()=>formation?7.08:6.884,group:()=>id,extra:()=>({cuts}),source:()=>undefined,
  }));
}
await writeCastings(process.argv[3]??new URL("fx/far-entries.glb.gz",folder),meshes);
