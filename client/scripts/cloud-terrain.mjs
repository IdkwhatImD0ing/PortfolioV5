/** The fog volumes and the lower sea share the same blockers in sun space. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export async function cloudTerrain(root, [sx,sy,sz]) {
  // Orthographic, 1 metre texels. Use the same static skyline throughout a
  // flight, independently of which full resolution sets are resident.
  const sw=3072,sh=1024;
  const horizon=new Float32Array(sw*sh).fill(-1e6);
  const side=x=>.309017*x.x+.951057*x.z+2262;
  const up=x=>.115903*x.x+.992546*x.y-.037662*x.z+198;
  const depth=x=>sx*x.x+sy*x.y+sz*x.z;
  function draw(a,b,c) {
    const x=side(a),y=up(a),d=depth(a);
    const u=side(b),v=up(b),e=depth(b);
    const s=side(c),t=up(c),f=depth(c);
    const xmin=Math.max(0,Math.floor(Math.min(x,u,s))),xmax=Math.min(sw-1,Math.ceil(Math.max(x,u,s)));
    const ymin=Math.max(0,Math.floor(Math.min(y,v,t))),ymax=Math.min(sh-1,Math.ceil(Math.max(y,v,t)));
    if(xmax<xmin||ymax<ymin)return;
    const det=(u-x)*(t-y)-(v-y)*(s-x);
    if(Math.abs(det)<.005)return;
    const a0=(t-y)/det,b0=(s-x)/det,a1=(v-y)/det,b1=(u-x)/det;
    for(let j=ymin;j<=ymax;j++){
      for(let i=xmin;i<=xmax;i++){
        const m=(i-x)*a0-(j-y)*b0,n=(j-y)*b1-(i-x)*a1;
        if(m<0||n<0||m+n>1)continue;
        const k=i+j*sw;
        horizon[k]=Math.max(horizon[k],d+(e-d)*m+(f-d)*n);
      }
    }
  }
  await cloudSurfaces(root, (v,index)=>{
    for(let i=0;i<index.length;i+=3)draw(v[index[i]],v[index[i+1]],v[index[i+2]]);
  });
  function shade(x,y,z){
    const u=.309017*x+.951057*z+2262,v=.115903*x+.992546*y-.037662*z+198;
    const d=x*sx+y*sy+z*sz;
    let vis=0;
    for(let k=0;k<23;k++){
      const a=k*2.39996323,r=Math.sqrt((k+.5)/23)*8.63;
      const i=Math.round(u+r*Math.cos(a)),j=Math.round(v+r*Math.sin(a));
      if(i<0||j<0||i>=sw||j>=sh||d+3.14>=horizon[i+j*sw])vis++;
    }
    return vis/23;
  }
  return { horizon, shade, sw, sh };
}

// The light-space projection of both volumes must start with the same
// static casters and coordinate conversion, including the distant proxies.
export async function cloudSurfaces(root,visit) {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(({json})=>{
    for(const m of json.meshes)for(const p of m.primitives)delete p.material;
    return {name:"terrain"};
  });
  const bytes=gunzipSync(readFileSync(new URL("full/backdrop.glb.gz",root)));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  scene.updateMatrixWorld(true);
  let count=0;
  scene.traverse(m=>{
    if(!m.isMesh||!m.geometry.index||/glow|water/i.test(m.name))return;
    const {index,attributes:{position}}=m.geometry;
    const v=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld));
    visit(v,index.array);
    count+=index.count/3;
  });
  console.log("Range",count,"faces");
}
