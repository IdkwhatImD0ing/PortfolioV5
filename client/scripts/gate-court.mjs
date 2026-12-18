/**
 * Run "node client/scripts/gate-court.mjs <packet> <output dir> [--inspect]"
 * on the fitted gate-transport.mjs packet. No scene, script, or CPU simulation
 * is shipped. Output is one linear data WebP, with mip-safe margins and:
 *
 *   rows 0..1295     metric survey, 15 samples/m in world XZ, and eight grit beds
 *   rows 1296..1935  sixteen differently dressed flags, 160 samples/m
 *
 * RGB in the survey is retained water, soaked stone, and signed wear/soil.
 * RGB in a flag is the two signed slopes of its surface and local opening.
 * The shader reads both through one sampler and keeps its real-time
 * court mirror. No sun colour, reflection, or camera is baked into the data.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
sharp.concurrency(1);
const [packet, out, option] = process.argv.slice(2);
if (!packet || !out) throw Error("Expected a fitted gate packet and an output directory");
const inspect = option === "--inspect";
mkdirSync(out, { recursive: true });
const hash = bytes => createHash("sha256").update(bytes).digest("hex").slice(0,12);
const scene = JSON.parse(readFileSync(resolve(packet,"scene.json")));
const W = 896, H = 1728, N = W*H, X0 = 448, Z0 = 760, M = 20;
const sat = x => Math.min(1,Math.max(0,x));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => (3-2*t)*t*t;
const ramp = (a,b,t) => smooth(sat((t-a)/(b-a)));
const field = () => new Float32Array(N);
const rows = 1296;
const image = Buffer.alloc(W*(rows+640)*3);
const I = (x,z) => Math.round(x*M)+X0 + W*(Math.round(z*M)+Z0);

// Integer hash keeps chip and wear patterns stable across machines.
function roll(i,j,k) {
  let v = Math.imul(i,3432918353) ^ Math.imul(j,461845907) ^ Math.imul(k,2246822507);
  v = Math.imul(v ^ (v>>>16),2146121005);
  v = Math.imul(v ^ (v>>>15),2221713035);
  return ((v ^ (v>>>16))>>>0)/4294967296;
}
function noise(x,z,k) {
  const i=Math.floor(x), j=Math.floor(z), u=smooth(x-i), v=smooth(z-j);
  return mix(mix(roll(i,j,k),roll(i+1,j,k),u),mix(roll(i,j+1,k),roll(i+1,j+1,k),u),v)-.5;
}

// A metric survey of this exact High gate. Unaligned records as in
// gate-transport.mjs, in Blender X,-Z,Y. Skip colours, UVs and normal charts.
function readGeometry() {
  const data = gunzipSync(readFileSync(resolve(packet,"scene.gz")));
  if (scene.version!==2 || scene.roles.length!==scene.sets || hash(data)!==scene.revision) {
    throw Error("Rebuild the fitted gate packet");
  }
  let o=0;
  const meshes=scene.roles.map(role => {
    const n=data.readUInt32LE(o), faces=data.readUInt32LE(o+4);
    o+=8;
    const x=new Float32Array(n), z=new Float32Array(n), h=new Float32Array(n);
    for (let i=0;i<n;i++,o+=20) {
      x[i]=X0+data.readFloatLE(o)*M;
      z[i]=Z0-data.readFloatLE(o+4)*M;
      h[i]=data.readFloatLE(o+8)-40;
    }
    o+=n*4;
    const f=new Uint32Array(3*faces);
    for (let j=0;j<f.length;j++,o+=4) f[j]=data.readUInt32LE(o);
    o+=faces;
    if (["bay","foot","neck","brackets","corner","posts"].includes(role)) o+=n*6;
    if (role==="bay") o+=n*5;
    return { x,z,h,f };
  });
  if (o!==data.length) throw Error("Invalid geometry layout");
  return meshes;
}

function raster(meshes,dx,dz,lo,hi) {
  // Project along the full ray onto the plane y=40, clipping by the
  // interpolated height. A shadow can fall well outside the footprint.
  const hit=field();
  for (const {x,z,h,f} of meshes) {
    for (let j=0;j<f.length;j+=3) {
      const a=f[j], b=f[j+1], c=f[j+2];
      const ah=h[a], bh=h[b], ch=h[c];
      if (Math.max(ah,bh,ch)<lo || Math.min(ah,bh,ch)>hi) continue;
      const ax=x[a]-ah*dx*M, bx=x[b]-bh*dx*M, cx=x[c]-ch*dx*M;
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));
      const right=Math.min(W-1,Math.floor(Math.max(ax,bx,cx)));
      if (left>right) continue;
      const az=z[a]-ah*dz*M, bz=z[b]-bh*dz*M, cz=z[c]-ch*dz*M;
      const top=Math.max(0,Math.ceil(Math.min(az,bz,cz)));
      const bottom=Math.min(H-1,Math.floor(Math.max(az,bz,cz)));
      if (top>bottom) continue;
      const ex=bx-ax, ez=bz-az, fx=cx-ax, fz=cz-az, det=ex*fz-fx*ez;
      if (Math.abs(det)<1e-8) continue;
      for (let jz=top;jz<=bottom;jz++) {
        const pz=jz-az;
        for (let ix=left;ix<=right;ix++) {
          const px=ix-ax, u=(px*fz-pz*fx)/det, v=(ex*pz-ez*px)/det;
          if (u<-.00001 || v<-.00001 || u+v>1.00001) continue;
          const y=ah+u*(bh-ah)+v*(ch-ah), t=jz*W+ix;
          if (lo<=y && y<=hi) hit[t]=Math.max(hit[t],.001,y);
        }
      }
    }
  }
  return hit;
}

// Repeated two-pass box sums. All atlas boundaries are outside the paving.
function blur(src,radius,passes=2) {
  const b=field(), c=field(), divisor=2*radius+1;
  for (let pass=0;pass<passes;pass++) {
    for (let j=0;j<H;j++) {
      let s=0;
      for (let i=-radius;i<W;i++) {
        if (i+radius<W) s+=src[j*W+i+radius];
        if (i>=0) b[j*W+i]=s/divisor;
        if (i>=radius) s-=src[j*W+i-radius];
      }
    }
    for (let i=0;i<W;i++) {
      let s=0;
      for (let j=-radius;j<H;j++) {
        if (j+radius<H) s+=b[(j+radius)*W+i];
        if (j>=0) c[j*W+i]=s/divisor;
        if (j>=radius) s-=b[(j-radius)*W+i];
      }
    }
    src=c;
  }
  return c;
}

function exposure(meshes) {
  const paving=raster(meshes,0,0,-.001,.001);
  const structures=raster(meshes,0,0,.022,.28);
  const cover=raster(meshes,0,0,.3,42);
  const [sx,sy,sz]=scene.lights.sun.dir;
  const sunlight=blur(raster(meshes,sx/sy,sz/sy,.09,42).map(v=>v ? 0 : 1),5,3);
  const shelter=blur(cover.map(y=>y>0 ? 1 : 0),7,3);
  const soil=field();
  // Local, cosine-weighted projection. Short rays give the sheltered pockets
  // immediately behind a lion or between a pedestal skirt and a drum plinth.
  const samples=16;
  for (let i=0;i<samples;i++) {
    const phi=i*2.399963229729, t=(i+.5)/samples, d=Math.sqrt(t/(1-t));
    const mask=raster(meshes,d*Math.cos(phi),d*Math.sin(phi),.045,2.4/Math.sqrt(1+d*d));
    for (let j=0;j<N;j++) if (mask[j]>0) soil[j]+=1/samples;
  }
  const s1=blur(soil,2,2), s2=blur(soil,6,3);
  for (let j=0;j<N;j++) soil[j]=sat(1.47*s1[j]+.85*s2[j]);
  return {paving,structures,cover,sunlight,shelter,soil};
}

async function surveyImage(layers) {
  const rgb=Buffer.alloc(W*H*3);
  for (let i=0;i<N;i++) {
    rgb[i*3+0]=layers.paving[i] ? 94 : 0;
    rgb[i*3+1]=layers.sunlight[i]*118;
    rgb[i*3+2]=layers.cover[i]>8 ? 200 : (layers.cover[i]>.3 ? 144 : 0);
    if (layers.structures[i]) rgb[i*3]=252;
  }
  await sharp(rgb,{raw:{width:W,height:H,channels:3}}).png().toFile(resolve(out,"survey.png"));
}


// Collect the shower from each slope and release it through the eaves.
// The shadow and the eave remain independent. A long shadow cast by a
// banner slows drying on the terrace beneath the open sky.
function discharge(cover) {
  const spouts=field(), wind=field(), centre=I(0,12)-X0;
  for (let i=0;i<W;i++) {
    if (Math.abs(i-X0)>17.7*M) continue;
    for (const side of [-1,1]) {
      let count=0, edge=0;
      for (let r=0;r<4.1*M;r++) {
        if (cover[centre+i+side*r*W]>7) { count++; edge=r; }
      }
      if (!count) continue;
      const x=(i-X0)/M;
      const course=Math.round(x/.388);
      // Wind carries the runoff just clear of the lower edge. Broken
      // runs and intact channels release different amounts of spray.
      const dx=.164+.21*noise(x*.43,side,109);
      const dz=side*(edge/M+.22+.37*noise(x*.62,side,107));
      const wide=(.21+1.02*roll(course,side,77))*Math.max(.11,.67+1.6*noise(.58*x,side,78));
      // Some spray falls further out on the approach. Taller eaves carry
      // it further. Below intersections between roofs, the apron also
      // collects runoff from the upper side of the adjoining roof.
      const height=cover[centre+i+side*edge*W];
      const rise=Math.sqrt(height/20);
      const offset=1.43*rise+.42*noise(x*.82,side,87);
      const shoulder=Math.exp(-.47*(Math.abs(x)-5.6)**2);
      const split=side>0 ? .31+.68*shoulder : .036;
      const water=wide*count;
      spouts[I(course*.388+dx,12+dz)]+=water*(.535-.08*split);
      wind[I(course*.388+dx+.44*rise,12+dz+offset)]+=water*.69*split;
    }
  }
  const spray=blur(spouts,7,3), jet=blur(spouts,2,3), apron=blur(wind,8,3);
  return spray.map((v,i)=>.67*v+.33*jet[i]+apron[i]);
}

// Approximate the loss of the rough finish under foot traffic. Accumulate
// many routes across actual openings in the court. The broader branches
// go around the raised seal and the lamps.
function passage({paving,structures,soil}) {
  const soles=field();
  for (let walk=0;walk<576;walk++) {
    const u=i=>roll(walk,i,519);
    const sign=u(1)<.5 ? -1 : 1;
    const outside=u(2)<.28, side=outside||u(3)<.34;
    const post=outside ? (u(4)<.8 ? 8.96 : 13.05) : 4.86*u(5);
    const circle=outside ? 6.99+2.3*u(6) : u(7)<.47 ? 5.84+u(8) : u(9)*3.84;
    const route=[
      [-38,u(10)*3.98],[-23,u(11)*4.48],
      [-10,side? 5.08+2.21*u(12) : 4.23*u(13)],
      [1,side ? 5.47+2.01*u(14) : 4.87*u(15)],
      [12,post],[23,circle],[35,u(16)*6.12],[48,u(17)*6.63],
    ];
    const step=.55+.29*u(18);
    let span=0;
    for (let i=0;;i++) {
      const z=-36+step*(i+u(19));
      if (z>46) break;
      if (z>route[span+1][0]) span++;
      const [a,x0]=route[span], [b,x1]=route[span+1];
      const x=sign*mix(x0,x1,ramp(a,b,z))+.51*noise(.21*z,walk,27)+(i%2 ? .096 : -.096);
      const k=I(x,z);
      if (!paving[k] || structures[k]) continue;
      soles[k]+=1-.48*soil[k];
    }
  }
  const traffic=blur(soles,5,3), detail=blur(soles,2);
  for (let j=0;j<H;j++) for (let i=0;i<W;i++) {
    const k=j*W+i, x=(i-X0)/M, z=(j-Z0)/M;
    const visits=.74*traffic[k]+.26*detail[k];
    const wear=1-Math.exp(-4.56*visits);
    const dull=.57*noise(.415*x,.44*z,909)+.36*noise(1.35*x,.86*z,903);
    traffic[k]=sat(wear*(.92+dull-.61*soil[k]));
  }
  return traffic;
}

// Same coordinates as gateCourses in gate-court.ts. The raised bronze
// interrupts runoff. The cut stones drain through their own radial joints.
function course(x,z,r) {
  if (r<1) return [86,43,.45*x,.45*z,1-r];
  const [inner,outer,count]=r>=5 ? [5.51,6.12,32] :
    r>=3.85 ? [3.85,4.49,24] : r>=2.93 ? [2.93,3.85,20] :
    r>=1.98 ? [1.98,2.93,16] : [1,1.98,8];
  const t=(Math.atan2(z,x)/(Math.PI*2)+.5)*count+(count===20 || count===32 ? 0 : .5);
  const col=Math.floor(t), a=t-col-.5, b=sat((r-inner)/(outer-inner))-.5;
  const gap=Math.min((.5-Math.abs(a))*2*Math.PI*r/count,(.5-Math.abs(b))*(outer-inner));
  return [48+col%count,33+count,a,b,gap];
}

function relief({paving,structures,shelter,sunlight,soil,cover,traffic}) {
  const drain=discharge(cover), bed=field(), film=field(), drying=field();
  const mask=new Uint8Array(N);
  const settle=blur(soil,9);
  for (let j=0;j<H;j++) {
    const z=(j-Z0)/M, flagRow=Math.floor((Z0-j)/16);
    const v=Z0-j-flagRow*16, offset=(flagRow%2 ? 0 : 12)-X0;
    // Heavy foot traffic erodes the crown and lowers whole stones.
    for (let i=0;i<W;i++) {
      const k=j*W+i;
      if (!paving[k] || structures[k] || !i || i===W-1 || !j || j===H-1) continue;
      const x=(i-X0)/M;
      let row=flagRow,col=Math.floor((i+offset)/24);
      const u=i+offset-col*24;
      let a=u/24-.5,b=v/16-.5,d=Math.min(u,24-u,v,16-v);
      if (Math.abs(z-23)<6.2 && Math.abs(x)<6.2) {
        const r=Math.hypot(x,z-23);
        if (Math.abs(r-5)<.51) continue;
        if (r<6.12) {
          let gap;
          [col,row,a,b,gap]=course(x,z-23,r);
          d=Math.round(gap*M);
        } else d=Math.min(d,Math.round((r-6.12)*M));
      }
      const seamed=d===0;
      const joint=seamed ? .24+.36*roll(col,row,74) : (d===1 ? .07 : 0);
      const crown=(.12+.43*roll(col,row,26))*(1-4*a*a)*(1-4*b*b);
      const flag=.78*(roll(col,row,17)-.5)+1.09*a*(roll(col,row,19)-.5)+1.16*b*(roll(col,row,20)-.5);

      const wear=traffic[k];
      const noise1=noise(.26*x,.33*z,1), noise2=noise(.92*x,.81*z,2);
      const grain=noise(2.57*x,3.1*z,3)+.4*noise(7.7*x,7.3*z,4);
      const sun=sunlight[k], shade=soil[k], leeward=settle[k];
      const rain=.803+.77*noise(.28*x,.29*z,28);
      const exposure=1-.906*shelter[k];
      // Assume a little drainage from the exposed back stairs after the
      // court dries. Two shallow low spots in the landing catch this water.
      const trough=Math.abs(x)-3.8+.69*noise(.14*x,.28*z,907)+.41*noise2;
      const head=ramp(-14,-33,z)*Math.exp(-.78*trough*trough);
      const drainOff=head*Math.max(.04,.71+.32*Math.sign(x)+1.18*noise(.21*x,.51*z,905));
      // Heights and water depths in millimetres, relative to a gentle
      // outward crown. Margins settle where the pier loads its footings.
      bed[k]=-.47*Math.abs(x)-.16*z+4.65*noise1+1.68*noise2+.53*grain
        +flag+crown*(1-.38*wear)-joint-1.55*wear-1.64*leeward;
      film[k]=rain*exposure+drain[k]+drainOff+.29*shade+.27*leeward;
      drying[k]=(.74+.56*sun+.36*noise(.42*x,.35*z,16)+.2*grain-.34*leeward
        -.145*wear+3.31*joint);
      mask[k]=1;
    }
  }
  return {mask,bed,film,drying};
}

function runoff({mask,bed,film,drying}) {
  // Explicit four-way finite-volume redistribution. A face can never
  // export more than .23 of a cell's volume. Opposite fluxes cancel.
  const delta=field(), absorbed=field();
  const turns=62;
  for (let t=0;t<turns;t++) {
    for (let k=W;k<N-W;k++) {
      const d=film[k];
      if (d<.00001) continue;
      const h=bed[k]+d;
      let out=0;
      for (let axis=0;axis<4;axis++) {
        const j=k+(axis===0 ? -1 : axis===1 ? 1 : axis===2 ? -W : W);
        if (mask[j]) {
          const flux=.23*Math.min(d,Math.max(0,h-bed[j]-film[j]));
          out+=flux;
          delta[j]+=flux;
        }
      }
      delta[k]-=out;
    }
    for (let k=W;k<N-W;k++) {
      if (film[k] || delta[k]) {
        const depth=film[k]+delta[k];
        absorbed[k]+=sat(depth/.42)*(.3+1.4*t/turns)/turns;
        film[k]=Math.max(0,depth-drying[k]/turns);
        delta[k]=0;
      }
    }
  }
  return {film,absorbed};
}

function survey({paving,structures,soil,traffic}, {film,absorbed}) {
  const dark=blur(absorbed,3,2);
  const pooled=blur(film,1,2);
  const silt=blur(absorbed,9,2);
  const stats={};
  for (let j=0;j<H;j++) for (let i=0;i<W;i++) {
    const k=j*W+i, x=(i-X0)/M, z=(j-Z0)/M;
    image[k*3+2]=128;
    if (!paving[k] || Math.abs(x)>20.2 || z>46.2 || z< -36.2) continue;
    const volume=.37*film[k]+.63*pooled[k];
    const shine=sat(Math.sqrt(volume/1.39));
    const damp=sat(1.36*(absorbed[k]*.21+dark[k]*.79)-.42);
    const grit=sat(soil[k]+.195*ramp(.55,.94,silt[k]));
    const byte=3*k;
    image[byte]=Math.round(shine*15)*17;
    image[byte+1]=Math.round(damp*15)*17;
    image[byte+2]=Math.min(255,128+Math.round((grit-traffic[k])*8)*16);
    if (!inspect || structures[k]) continue;
    const test=key=>{
      const s=stats[key]??={n:0,sheen:0,damp:0,wet:0,grit:0};
      s.n++;
      if (shine>.38) s.sheen++;
      if (shine>.62) s.wet++;
      if (damp>.63) s.damp++;
      if (grit>.41) s.grit++;
    };
    test("whole");
    if (Math.abs(z-12)<6 && Math.abs(x)<9) test("passage");
    if (Math.abs(Math.abs(z-12)-3)<.86 && Math.abs(x)<6) test("eaves");
    if (Math.abs(z-12)<1.7 && Math.abs(x)<5) test("roof");
    if (Math.hypot(x,z-23)<6.12) test("race");
    if (z<5 && Math.abs(x)<6) test("outer");
    if (Math.abs(Math.abs(x)-8)<2 && Math.abs(z+2)<2) test("lantern");
  }
  if (inspect) for (const [name,s] of Object.entries(stats)) {
    console.log(name, ...["sheen","wet","damp","grit"].map(key=>key+" "+(100*s[key]/s.n).toFixed(1)+"%"));
  }
}


// Dress four independent edges per stone. Each contains short tool marks,
// occasional deeper spalls, and a recovered radius where two cuts meet.
// y is the second Blender material axis (minus world z). A sample spans
// 6.25 mm. Integrate the surface at 4x and differentiate before resolving.
function edgeProfile(length,seed,age) {
  const marks=[];
  for (let i=0;i<11;i++) {
    const severity=(roll(seed,i,87)**2.4)*age;
    const centre=roll(seed,i,41)*length, radius=.007+.102*severity+.012*roll(seed,i,75);
    const split=.3+roll(seed,i,72)*.43;
    marks.push([centre,radius*split*2,radius*(1-split)*2,.002+.056*severity]);
  }
  const base=.002+.008*roll(seed,1,67);
  const bevel=.006+.011*roll(seed,2,65);
  return t=>{
    let chip=0;
    for (const [m,left,right,depth] of marks) {
      const point=(t-m)/(t<m?left:right);
      chip=Math.max(chip,depth*(1-Math.abs(point)));
    }
    const bite=.006*noise(7.4*t,0,seed)+.006*noise(39*t,1,seed)+.003*noise(87*t,2,seed);
    const gap=Math.max(.0011,base+bite+chip*(1+.49*noise(t*77,2,seed)));
    return [gap,bevel+.54*chip+.006*noise(t*21,1,seed)];
  };
}

function flag(tile) {
  const scale=2, Wf=224*scale, Hf=160*scale, step=1/(160*scale);
  const height=new Float32Array(Wf*Hf);
  const wear=.23+.76*roll(tile,82,21);
  const rim=Array.from({length:4},(_,i)=>{
    const n=i<2 ? Hf : Wf;
    const profile=edgeProfile(i<2 ? .8:1.2,4*tile+i+100,wear);
    return Array.from({length:n},(_,k)=>profile((k+.5-16*scale)*step));
  });
  const corners=[0,1,2,3].map(i=>.007+.073*wear*roll(tile,i,72));
  // A blow against an older corner exposes the break at a shallower
  // angle than the original dressing. Limit this to a handful of stones.
  const split=tile%3===2 ? Math.floor(4*roll(tile,0,571)) : -1;
  const scar=.052+roll(tile,0,572)*.087;
  const fault=tile===4 || tile===10 || tile===15;
  const pits=Array.from({length:5},(_,i)=>({
    x:roll(i,tile,211)*1.2, y:roll(i,tile,299)*.8,
    w:.002+.011*wear*roll(i,tile,301), d:.001+.004*roll(i,tile,306),
  }));
  for (let j=0;j<Hf;j++) for (let i=0;i<Wf;i++) {
    const x=(i+.5-16*scale)*step, y=(j+.5-16*scale)*step;
    const [cutX,widthX]=rim[x<.6?0:1][j];
    const [cutY,widthY]=rim[y<.4?2:3][i];
    const a=Math.min(x,1.2-x)-cutX, b=Math.min(y,.8-y)-cutY;
    const quadrant=(x<.6?0:1)+(y<.4?0:2), r=corners[quadrant];
    const corner=r+Math.max(0,Math.min(a,b)-r)-Math.hypot(Math.max(0,r-a),Math.max(0,r-b));
    const d=Math.min(a,b,corner), w=a<b ? widthX:widthY;
    let dent=.011*(1-ramp(-.004,w,d));
    if (d>.002 && d<w+.012) dent*=1+.31*noise(59*x,62*y,tile);
    if (quadrant===split && a+b<.22) {
      const crack=a*1.27+.83*b-scar+.019*noise(31*x,29*y,tile);
      const bevel=.009*(1-ramp(-.053,.009,crack));
      dent=Math.max(dent,bevel*(1+.25*noise(x*93,y*102,tile)));
    }
    if (fault) {
      const q=x-(.34+roll(tile,1,27)*.48)+(y-.34)*(roll(tile,6,22)*2-1);
      const path=q+.21*noise(y*5,x*2,tile)+.082*noise(y*12,x*8,tile)+.022*noise(y*51,x*38,tile);
      const width=.0037+.006*noise(y*17,x*9,tile);
      dent=Math.max(dent,.006*(1-ramp(.0,width,Math.abs(path))));
    }
    for (const p of pits) {
      const dx=x-p.x+.47*(y-p.y), dy=1.57*(y-p.y);
      const u=(dx*dx+dy*dy)/(p.w*p.w);
      if (u<1) dent=Math.max(dent,(1-u)*p.d);
    }
    height[j*Wf+i]=-dent;
  }
  // Quantise linear channels. Keep the flat field exact and let the
  // filtering kernel straddle concave corners and the mortar.
  for (let j=0;j<160;j++) for (let i=0;i<224;i++) {
    let X=0,Y=0,C=0;
    for (let dj=0;dj<scale;dj++) for (let di=0;di<scale;di++) {
      const k=(j*scale+dj)*Wf+i*scale+di;
      const h=height[k];
      const dx=((height[k+1]??h)-(height[k-1]??h))/(2*step);
      const dy=((height[k+Wf]??h)-(height[k-Wf]??h))/(2*step);
      X-=dx; Y-=dy;
      C+=sat(-h/.011);
    }
    const id=3*((rows+Math.floor(tile/4)*160+j)*W+tile%4*224+i), count=scale*scale;
    image[id]=128+Math.round(Math.max(-7,Math.min(7,7.5*X/count)))*16;
    image[id+1]=128+Math.round(Math.max(-7,Math.min(7,7.5*Y/count)))*16;
    image[id+2]=255-Math.round(sat(C/count)*15)*17;
  }
}


// Resolve the 50 mm simulation to the 15 samples/m survey, preserving
// exact tile centres. Leave 224 columns on the right for the grit stamps.
// Both channels of the signed wear/soil mask meet at byte 128.
function packSurvey() {
  const reduced=Buffer.alloc(672*rows*3);
  for (let j=0;j<rows;j++) for (let i=0;i<672;i++) {
    const x=4*i/3,z=4*j/3, a=Math.floor(x), b=Math.floor(z), p=3*(a+b*W);
    const f=x-a,g=z-b;
    for (let c=0;c<3;c++) {
      const t=p+c, u=t+3*W;
      const v=mix(mix(image[t],image[t+3],f),mix(image[u],image[u+3],f),g);
      const s=c===2 ? 16:17;
      reduced[(i+672*j)*3+c]=Math.min(255,Math.round(v/s)*s);
    }
  }
  image.fill(0);
  for (let j=0;j<rows;j++) reduced.copy(image,j*W*3,j*672*3,(j+1)*672*3);
}

// Patches of detritus to lodge around recesses and along settled cuts.
// Store the coverage and premultiplied tone of the fragments, and their
// small contact shadows. No glitter from subpixel gravel at distance.
function debris(tile) {
  const x0=672, z0=tile*160;
  const seed=tile*7+433;
  for (let patch=0;patch<17;patch++) {
    const x=16+192*roll(tile,patch,98),z=16+128*roll(tile,patch,99);
    for (let piece=0;piece<28;piece++) {
      const s=29*patch+piece, scatter=3+22*roll(seed,s,1)**2;
      const ax=x+(roll(seed,s,2)-.5)*scatter, az=z+(roll(seed,s,3)-.5)*scatter;
      const size=.64+2.87*roll(seed,s,4)**5, r=size*(.47+.49*roll(seed,s,5));
      const amount=.18+.79*roll(seed,s,6), tone=roll(seed,s,7)**2;
      const angle=6.28*roll(seed,s,8), ca=Math.cos(angle), sa=Math.sin(angle);
      for (let j=Math.max(0,Math.floor(az-5));j<=Math.min(159,az+5);j++) {
        for (let i=Math.max(0,Math.floor(ax-5));i<=Math.min(223,ax+5);i++) {
          const k=((j+z0)*W+i+x0)*3;
          const dx=i+.5-ax, dz=j+.5-az;
          const u=(dx*ca-dz*sa)/size, v=(dx*sa+dz*ca)/r;
          const d=Math.hypot(u,v)+.34*roll(i,j,s);
          const mask=amount*(1-ramp(.34,1.43,d));
          const occlusion=amount*(1-ramp(.85,2.57,d));
          image[k]=Math.round(255*mask+image[k]*(1-mask));
          image[k+1]=Math.round(255*mask*tone+image[k+1]*(1-mask));
          image[k+2]=Math.max(image[k+2],Math.round(255*occlusion));
        }
      }
    }
  }
}

const layers=exposure(readGeometry());
layers.traffic=passage(layers);
if (inspect) await surveyImage(layers);
survey(layers,runoff(relief(layers)));
packSurvey();
for (let t=0;t<8;t++) debris(t);
for (let j=0;j<1280;j++) for(let i=672;i<W;i++) for(let c=0;c<3;c++) {
  const k=(j*W+i)*3+c;
  image[k]=Math.round(image[k]/17)*17;
}
for (let t=0;t<16;t++) flag(t);
const fabric=sharp(image,{raw:{width:W,height:rows+640,channels:3}});
if (inspect) await fabric.clone().png().toFile(resolve(out,"map.png"));
const bytes=await fabric.webp({lossless:true,effort:5}).toBuffer();
writeFileSync(resolve(out,"gate-runoff.webp"),bytes);
console.log("gate-runoff.webp?v="+hash(bytes),bytes.length);
