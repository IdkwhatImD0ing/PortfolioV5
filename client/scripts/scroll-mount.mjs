/**
 * The mounting and the peach well at 玉简阁. Set out from the same arc,
 * slip count and clamping stones as scroll.py. The rails and emblems
 * remain. Gilt returns, shallow cuts, knots and caps fasten directly to
 * their surfaces. Fit only on the published terrace.
 * node client/scripts/scroll-mount.mjs [rays=84] [output]
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Shop } from "./architectural-timber.mjs";
import { lightArchitecture } from "./architectural-light.mjs";
import { writeCastings } from "./forge-pack.mjs";

const folder=new URL("../public/sect/",import.meta.url);
const [rays="84",dest]=process.argv.slice(2);
const samples=Number(rays);
if(!Number.isSafeInteger(samples)||samples<4)throw Error("Invalid rays");
const {light}=JSON.parse(readFileSync(new URL("full/live/scroll/index.json",folder),"utf8"));
const bytes=gunzipSync(readFileSync(new URL("full/scroll.glb.gz",folder)));
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json})=>{
  for(const mesh of json.meshes) for(const p of mesh.primitives) delete p.material;
  return {name:"scroll"};
});
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
scene.updateMatrixWorld(true);
const c=.73279349,s=.6804511;
const world=([x,y,z])=>new Vector3(-125+x*c-y*s,205+z,-1045-x*s-y*c);
const local=p=>new Vector3((p.x+125)*c-(p.z+1045)*s,-(p.x+125)*s-(p.z+1045)*c,p.y-205);
const occluders=[];
scene.traverse(node=>{
  if(!node.isMesh||!node.geometry.index||/rune|hotspotresume_3|_trees/.test(node.name))return;
  const {index,attributes:{position}}=node.geometry;
  const coords=Array.from({length:position.count},(_,i)=>
    new Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld));
  const corners=coords.map(v=>local(v));
  const near=({x,y,z})=>x>-34&&x<37&&y>-26&&y<38&&z>-.37;
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),d=index.getX(i+2);
    if(!near(corners[a])&&!near(corners[b])&&!near(corners[d]))continue;
    for(const j of [a,b,d])occluders.push(coords[j].x,coords[j].y,coords[j].z);
  }
});
const tau=2*Math.PI,g=new Shop("mount");
const R=35.255,L=Math.asin(11/R);
const head=Math.acos(((R+1)**2+(R+.64)**2-7.59**2)/(2*(R+1)*(R+.64)));
const station=(angle,z,off=0)=>[-10+(R+off)*Math.sin(angle),-4-R+(R+off)*Math.cos(angle),z];
const place=(angle,off=0)=>{
  const [x,y]=station(angle,0,off);
  g.axes(x,y,-angle);
};
const names=["jade","bronze","gold","ink","cord","post","stone","soil","leaf","salmon","petal","pearl","cloth"];
let seed=315;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;

// A thin bent return shields the end grain on both edges of the red rails.
// The drilled corners and the paired cloud heads follow its curvature.
for(const [height,h,front] of [[8.26,.48,-.26],[17.70,.4,-.20]]) {
  const x0=-L,x1=L+.35/R;
  for(const side of [-1,1]){
    const z=height+side*(.5*h-.031);
    let prev;
    for(let i=0;i<=42;i++) {
      const a=x0+(x1-x0)*i/42;
      const line=[station(a,z-.023,front-.014),station(a,z+.023,front-.014)];
      if(prev)g.patch("bronze",[prev[0],line[0],line[1],prev[1]]);
      prev=line;
    }
  }
  for(let j=-8;j<=8;j++){
    const a=L*2*j/16;
    place(a,front);
    const outer=Math.abs(j)===8;
    const width=outer?.424:j===0?.407:.289;
    if(!outer && j%2){
      g.box("bronze",0,-.024,height,.112,.114,h+.029,.021);
      g.bar("gold",[0,-.078,height],[0,-.105,height],.061,8,.782);
      g.axes(0,0,0);
      continue;
    }
    g.box("bronze",0,-.032,height,width,.123,h+.036,.026);
    g.box("ink",0,-.101,height,width*.791,.032,h-.047);
    g.bar("gold",[0,-.105,height],[0,-.139,height],width*.328,8);
    g.bar("jade",[0,-.127,height],[0,-.166,height],width*.196,8,.614);
    for(const k of [-1,1]) {
      g.box("gold",width*k*.445,-.102,height,.028,.016,h-.014);
      if(!outer) {
        const u=width*k*.431;
        const z=height+(j%2?.047:-.047);
        g.bar("bronze",[u,-.038,z],[u+k*.213,-.038,z+.056],.035,4);
        g.bar("bronze",[u+k*.205,-.038,z+.056],[u+k*.35,-.036,height],.033,4);
        g.bar("gold",[u+k*.358,-.031,height],[u+k*.402,-.031,height],.057,5,.238);
      }
    }
    g.axes(0,0,0);
  }
}

// The moon and the sun remain on the original axes. Each red shaft
// bears on a collar and two inset clamping stones with their own bosses.
for(const k of [-1,1]) {
  place(k*head,.64);
  g.vessel("ink",0,0,[[.435,3.03],[.467,3.11],[.455,3.25],[.418,3.31]],24);
  for(const z of [3.12,3.25,7.06,7.174,18.03,18.173]){
    const r=z<7?.487:z>15?.415:.44;
    g.vessel("gold",0,0,[[r-.016,z-.046],[r,z-.017],[r,z+.033],[r-.028,z+.058]],24);
  }
  g.vessel("bronze",0,0,[[.421,18.29],[.472,18.332],[.481,18.453],[.419,18.474]],24);
  for(const sign of [-1,1]){
    for(const z of [1.08,2.08]){
      g.box("bronze",0,sign*.965,z,1.217,.116,.172,.041);
      for(const x of [-.419,0,.419]){
        g.bar("gold",[x,sign*.991,z],[x,sign*1.067,z],.067,8,.722);
      }
    }
    // Vertical, setback bays hold the scroll's seals.
    for(const z of [1.576]){
      g.box("ink",0,sign*.951,z,.788,.058,.464,.032);
      g.box("bronze",0,sign*.988,z,.691,.036,.386,.026);
      g.bar("jade",[0,sign*.992,z],[0,sign*1.035,z],.168,8,.872);
      for(const dir of [-1,1])g.bar("gold",[dir*.248,sign*1.011,z-.104],[dir*.248,sign*1.011,z+.104],.019,5);
    }
  }
  for(const side of [-1,1]){
    const knots=[[-.321,7.863],[-.399,7.506],[-.511,7.236],[-.719,7.516],[-.862,7.751],[-1.12,7.822],[-1.482,7.843],[-1.94,7.986]];
    for(let j=1;j<knots.length;j++){
      const at=([x,z])=>[x*side,-.481,z];
      g.bar("post",at(knots[j-1]),at(knots[j]),.119,6);
    }
    g.bar("bronze",[side*.38,-.726,7.664],[side*1.823,-.727,7.956],.067,5);
    g.bar("gold",[side*.423,-.812,7.663],[side*.423,-.812,8.003],.062,5);
  }
  const x=0,z=k===-1?20.4:20.88;
  if(k===-1) {
    for(let i=0;i<12;i++){
      const u=Math.cos(tau*i/12),v=Math.sin(tau*i/12);
      g.bar("gold",[x+u*.41,-.076,z+v*.41],[x+u*.41,-.142,z+v*.41],.071,6,.738);
    }
    g.bar("bronze",[x,-.11,z],[x,-.17,z],.332,24);
    g.bar("salmon",[x,-.162,z],[x,-.229,z],.263,18,.839);
  }
  g.axes(0,0,0);
}

// The sunlight can get under the lip. Lay out actual dressed stones,
// offset inner joints, a lowered soil line and surface roots intersecting
// the foot of the measured peach. Keep the nearby scholar rocks distinct.
{
  g.axes(22,12,Math.PI/8);
  const n=8;
  const q=(i,r,z)=>[Math.cos(tau*i/n)*r,Math.sin(tau*i/n)*r,z];
  g.vessel("soil",0,0,[[1.732,-.047],[1.733,.324],[1.478,.419],[.63,.476],[.17,.432]],n);
  for(let j=0;j<n;j++){
    let h=.59+rand()*.032;
    const layer=(z,r,a=.008)=>[q(j+a,1.734-r,z),q(j+1-a,1.734-r,z),q(j+1-a,1.42+r,z),q(j+a,1.42+r,z)];
    const body=(z,r)=>[q(j+.006,1.627+r,z),q(j+.994,1.627+r,z),q(j+.994,1.39,z),q(j+.006,1.39,z)];
    g.ring("stone",[body(-.064,.091),body(.1,.093),body(.213,0),body(h-.151,0)]);
    g.ring("stone",[layer(h-.172,.081),layer(h-.121,0),layer(h-.036,0),layer(h,.037)]);
    const p=q(j+.5,.24,.493);
    g.bar("soil",p,q(j+.28+rand()*.54,.817+rand()*.411,.417),.121,6,.337);
  }
  for(let j=0;j<87;j++){
    let a=rand()*n,r=.286+rand()*1.051;
    const p=q(a,r,.457-.037*r),t=q(a+rand()*.32,r+rand()*.195,.511+rand()*.36);
    g.bar(rand()<.13?"petal":"leaf",p,t,.023+rand()*.054,4,.058);
  }
  for(let i=0;i<244;i++){
    const a=rand()*n,r=.37+Math.pow(rand(),1.52)*3.921;
    if(r>1.21&&r<1.757)continue;
    const p=q(a,r,r<1.21?.488-.039*r:.014),k=.018+rand()*.055;
    const m=(dx,dy,z)=>[p[0]+dx*k,p[1]+dy*k,p[2]+z*k];
    g.patch(rand()<.209?"salmon":"petal",[m(-1,0,.31),m(0,-.72,-.062),m(.96,.23,.012),m(.04,.66,.207)]);
  }
  g.axes(0,0,0);
}

const tree=gunzipSync(readFileSync(new URL("full/scroll_trees.glb.gz",folder)));
const outdoors=await loader.parseAsync(tree.buffer.slice(tree.byteOffset,tree.byteOffset+tree.length),"");
outdoors.scene.updateMatrixWorld(true);
// Seed sprays from the actual bark, so the flowers can never drift
// when the wind moves the distant canopy.
const tips=[];
outdoors.scene.traverse(m=>{
  if(!m.isMesh||!m.geometry.index)return;
  const {index,attributes:{position}}=m.geometry;
  const ps=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld));
  const vs=ps.map(local);
  for(let j=0;j<index.count;j+=3) {
    const a=index.getX(j),b=index.getX(j+1),d=index.getX(j+2);
    const p=vs[a];
    if(p.x<17||p.x>27||p.y<6.9||p.y>17.4||p.z<-.11||p.z>5.68)continue;
    for(const k of [a,b,d])occluders.push(ps[k].x,ps[k].y,ps[k].z);
    if(p.z<2.62||tips.some(t=>t.distanceToSquared(p)<.463*.463))continue;
    const area=new Vector3().crossVectors(vs[b].clone().sub(p),vs[d].clone().sub(p)).length();
    if(area<.0037||area>.371)continue;
    tips.push(p);
  }
});
let flowers=0;
for(const p of tips.slice(0,132)) {
  const h=rand()*.85+.07,a=Math.atan2(p.y-12,p.x-22)+1.95*(rand()-.5);
  g.axes(p.x,p.y,a);
  const pts=[[0,0,p.z],[.34*h,.0,p.z+.151],[.68*h,.086,p.z+.324],[h,.044,p.z+.236+rand()*.371]];
  for(let i=1;i<=3;i++) {
    g.bar("soil",pts[i-1],pts[i],.031-.005*i,4,.614);
    const [x,y,z]=pts[i];
    for(let k=0;k<(i===3?2:1);k++) {
      const sign=k?-1:1;
      g.patch("leaf",[[x,y,z],[x-.06,y+.066*sign,z+.054],[x-.019,y+.218*sign,z+.141],[x+.041,y+.136*sign,z+.074]]);
      const u=x+rand()*.071,v=y+sign*.067,w=z+rand()*.103;
      const a=rand()*tau,r=.071+.067*rand(),m=rand()<.46?"salmon":"petal";
      const tip=(theta,length,raise)=>[u+r*length*Math.cos(theta+a),v+r*length*Math.sin(theta+a),w+r*raise];
      for(let t=0;t<5;t++) {
        const e=t*tau/5;
        g.patch(m,[[u,v,w],tip(e-.497,.786,.266),tip(e,1,.377+rand()*.18),tip(e+.497,.835,.241)]);
      }
      flowers++;
    }
  }
  g.axes(0,0,0);
}
console.log("Stem stations",tips.length,"flowers",flowers);

// Border the approach and the side walk with irregular length courses.
for(const [x,y,width,span,a] of [[12,-44,6,24.42,0],[27.6,-3.5,5,16.4,-Math.PI*.5]]) {
  g.axes(x,y,a);
  for(const k of [-1,1]){
    const half=width*.5;
    for(let l=0;l<span-.04;){
      const len=Math.min(span-l,.958+.741*rand());
      if(len<.1)break;
      const r=.133+.034*rand(),depth=.29+.163*rand();
      const z=-.292+.032*rand();
      g.box("stone",k*(half+.109),l+len*.5,z-r,depth,len-.023,2*r,.031);
      for(let i=0;i<5;i++){
        const x=k*(half+depth+.058+rand()*.21),y=l+rand()*len;
        if(rand()>.758){
          g.box("soil",x,y,-.413,.144+rand()*.27,.215+rand()*.283,.128+rand()*.126,.033);
        }
        if(rand()<.34)continue;
        const h=.074+rand()*.224;
        for(let q=0;q<4;q++){
          g.patch("leaf",[[x-.039,y,-.492],[x+.027,y+.02,-.493],[x+.163*(rand()-.5),y+.272*(rand()-.5),-.376+h*rand()]]);
        }
      }
      l+=len;
    }
  }
  g.axes(0,0,0);
}
const meshes=lightArchitecture({
  samples,parts:[g],world,light,names,occluders,labelsName:"_JADE",
  divide:()=>2.416,group:()=>"mount",source:()=>undefined,extra:()=>({}),
});
await writeCastings(dest??new URL("fx/scroll-mount.glb.gz",folder),meshes);
