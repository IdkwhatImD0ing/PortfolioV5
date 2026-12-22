/**
 * Filter a set of local gate reflection probes. For each view direction the
 * split-sum prefilter assumes N=V and importance samples a GGX lobe. The
 * first lobe also stores reciprocal distance for local parallax correction.
 * Six-post gate plates undo the camera response. The other subjects use
 * their original view transform, for compatibility with their live materials.
 * Store sqrt(energy / 4) with angular gutters in either case.
 *
 * node client/scripts/filter-gate.mjs folder [256] [192] [output]
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { isMainThread, Worker, workerData, parentPort } from "node:worker_threads";

const bands = [.16,.305,.51];
const gutter=4;
const tau=2*Math.PI;

function kernel(rough, count) {
  const a2=rough**4, taps=[];
  let sum=0;
  for(let j=0;j<count;j++){
    const t=(j+.5)/count;
    const z=2*(1-t)/(1+(a2-1)*t)-1;
    if(z<=0)break;
    const r=Math.sqrt(1-z*z),theta=2.399963229728653*j;
    taps.push([r*Math.cos(theta),r*Math.sin(theta),z,z]);
    sum+=z;
  }
  for(const tap of taps)tap[3]/=sum;
  return taps;
}


// A browser probe at the gate combines graded architecture, an HDR sky
// and the lit landscape. Measure the neutral response of the same AgX
// table as the departure shot, undo that curve on luminance, and retain
// the observed chromaticity. A full inverse would be ambiguous wherever
// the display has clipped. Limit that extrapolation to four stops above
// middle grey. This must precede integration: a sunlit flagstone occupies
// a fraction of a broad reflection but can supply most of its energy.
function reflectedEnergy(exposure) {
  if (!Number.isFinite(exposure) || !(exposure>0)) throw Error("Expected a live gate probe");
  const lut=fs.readFileSync(new URL("../public/sect/full/live/view_agx_punchy.bin",import.meta.url));
  if(lut.length!==4*48**3)throw Error("View transform dimensions changed");
  const grey=[[0,0]];
  for(let j=0;j<48;j++) {
    const d=lut[j*(1+48+48*48)*4+1]/255;
    const v=d<=.04045?d/12.92:((d+.055)/1.055)**2.4;
    if(v>grey.at(-1)[0])grey.push([v, 2**(-12.47393+j*(18.97393/47))/exposure]);
  }
  const gain=new Float32Array(4097);
  for(let i=1,j=1;i<gain.length;i++){
    const y=i/4096;
    while(j<grey.length-1 && grey[j][0]<y)j++;
    const [x0,v0]=grey[j-1], [x1,v1]=grey[j];
    const signal=v0+(v1-v0)*((y-x0)/(x1-x0));
    // Roll off the handful of clipped samples to keep a firefly out of
    // any one importance sample. The toe approaches black with the input.
    const linear=signal<1.7?signal:1.7+1.18*(1-Math.exp((1.7-signal)/1.18));
    gain[i]=Math.min(1.48+y*4,linear/y);
  }
  return (r,g,b)=>{
    const y=.2126*r+.7152*g+.0722*b;
    const scale=gain[Math.min(4096,Math.ceil(y*4096))];
    return Math.min(scale,3.997/Math.max(.001,r,g,b));
  };
}

function filter(dir,post,n,axes,w,count,exposure){
  const restore=exposure===undefined ? null : reflectedEnergy(exposure);
  const h=w/2,sx=w+2*gutter,sy=h+2*gutter;
  const plate=Buffer.alloc(sx*sy*12*4);
  const normalise = x=>Math.max(0, Math.min(255,Math.round(127.5*Math.sqrt(x))));
  const filters=bands.map(r=>kernel(r,count));
  for(let height=0;height<4;height++) {
    const bytes=fs.readFileSync(path.join(dir,"probe-"+(4*post+height)+".f16"));
    if(bytes.length!==6*n*n*8)throw Error("Wrong cubemap dimensions");
    const fp16=new Float16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
    const cube=new Float32Array(fp16);
    for(let i=0;i<cube.length;i+=4) {
      if(!Number.isFinite(cube[i]+cube[i+1]+cube[i+2]+cube[i+3]) || !(cube[i+3]>.68))throw Error("Invalid capture");
      if (restore) {
        const scale=restore(cube[i],cube[i+1],cube[i+2]);
        for(let j=i;j<i+3;j++)cube[j]*=scale;
      }
      cube[i+3]=1/(1+cube[i+3]);
    }
    for(let mip=0;mip<3;mip++) {
      const samples=filters[mip];
      const row=(height*3+mip)*sy;
      for(let j=0;j<h;j++){
        const theta=(.5-(j+.5)/h)*Math.PI,lat=Math.cos(theta),ny=Math.sin(theta);
        for(let i=0;i<w;i++){
          const phi=((i+.5)/w-.5)*tau,cs=Math.cos(phi),sn=Math.sin(phi);
          const nx=lat*cs,nz=lat*sn;
          let r=0,g=0,b=0,inv=0;
          for(let k=0;k<samples.length;k++){
            const tap=samples[k],u=tap[0],v=tap[1],z=tap[2],weight=tap[3];
            const dx=nx*z-sn*u-cs*ny*v,dy=ny*z+lat*v,dz=nz*z+cs*u-sn*ny*v;
            const ax=Math.abs(dx),ay=Math.abs(dy),az=Math.abs(dz);
            const f=ax>ay && ax>az ? (dx>0 ? 0 : 1) : ay>az ? (dy>0 ? 2 : 3) : (dz>0 ? 4 : 5);
            const m=axes[f],s=.5*n/Math.max(ax,ay,az);
            const x=Math.min(n-1,Math.max(0,(n*.5+s*(m[0]*dx+m[1]*dy+m[2]*dz))|0));
            const y=Math.min(n-1,Math.max(0,(n*.5+s*(m[4]*dx+m[5]*dy+m[6]*dz))|0));
            const p=((f*n+y)*n+x)*4;
            r+=cube[p]*weight;g+=cube[p+1]*weight;b+=cube[p+2]*weight;inv+=cube[p+3]*weight;
          }
          const at=((row+j+gutter)*sx+i+gutter)*4;
          plate[at]=normalise(r);plate[at+1]=normalise(g);plate[at+2]=normalise(b);
          // Do not use zero alpha. A decoder may clear the RGB there.
          plate[at+3]=mip===0 ? 3+4*Math.round(63*Math.sqrt(inv)) : 255;
        }
      }
      for(let y=0;y<sy;y++)for(let x=0;x<sx;x++){
        if(x>=gutter&&x<w+gutter&&y>=gutter&&y<h+gutter)continue;
        const py=Math.min(gutter+h-1,Math.max(gutter,y)),px=(x-gutter+w)%w+gutter;
        const start=((row+py)*sx+px)*4;
        plate.copy(plate,((row+y)*sx+x)*4,start,start+4);
      }
    }
  }
  return plate;
}

if(!isMainThread){
  const {dir,post,n,axes,w,count,exposure}=workerData;
  const column=filter(dir,post,n,axes,w,count,exposure);
  parentPort.postMessage(column,[column.buffer]);
} else {
  const require=createRequire(import.meta.url);
  const sharp=createRequire(require.resolve("next/package.json"))("sharp");
  const dir=path.resolve(process.argv[2]);
  const w=Number(process.argv[3]??256);
  const count=Number(process.argv[4]??192);
  const {n,eyes,axes,solo,state}=JSON.parse(fs.readFileSync(path.join(dir,"layout.json")));
  const columns=eyes.length/4;
  const exposure=columns===6 ? state?.live * state?.gain : undefined;
  const file=process.argv[5]??fileURLToPath(new URL(solo==="arena"||solo==="court"||solo==="plaque"||solo==="slip" ? "../public/sect/fx/"+solo+"-radiance.webp" :
    columns===1 ? "../public/sect/fx/forge-radiance.webp" : columns===2 ? "../public/sect/fx/gate-steel.webp" :
    "../public/sect/fx/gate-radiance.webp",import.meta.url));
  if(w%16 || w<96 || (columns!==1 && columns!==2 && columns!==6) || axes.length!==6 || count<32)throw Error("Capture layout");
  const sx=w+gutter*2, width=sx*columns,height=(w/2+gutter*2)*12;
  const atlas=Buffer.alloc(width*height*4);
  await Promise.all(Array.from({length:columns},(_,post)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{dir,post,n,axes,w,count,exposure}});
    worker.once("error",reject);
    worker.once("message",column=>{
      const data=Buffer.from(column.buffer);
      for(let y=0;y<height;y++)data.copy(atlas,4*(width*y+post*sx),4*sx*y,4*sx*(y+1));
      console.log("Filtered post",post);
      resolve();
    });
    worker.once("exit",c=>{if(c!==0)reject(Error("Filter exited with "+c))});
  })));
  const compressed=await sharp(atlas,{raw:{width,height,channels:4}})
    .webp({quality:95,alphaQuality:100,smartSubsample:true,effort:5}).toBuffer();
  fs.writeFileSync(file,compressed);
  console.log(file,width,height,compressed.length,createHash("sha256").update(compressed).digest("hex").slice(0,12));
}
