/**
 * Carve the gate's baogushi and a repeat for their rounded rims. Off-line
 * only. The height field is dimensionless with a disc diameter of two.
 * Usage: node client/scripts/drum-stones.mjs [size] [file]
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const n = Number(process.argv[2]||384);
if (!Number.isInteger(n/8) || n<128) throw Error("Choose a multiple of eight");
const file = process.argv[3] || new URL("../public/sect/fx/gate-drum.webp",import.meta.url);
const tau = 2*Math.PI;
const clamp = a=>Math.min(1,Math.max(0,a));
const ss = (a,b,x) => {const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const bowl = (d,r) => Math.sqrt(Math.max(0,1-(d/r)**2));
const gauss = (d,r) => Math.exp(-((d/r)**2));
const mould = (q,r,w,depth) => (bowl(q-r,w)-.4*gauss(q-r,1.58*w))*depth;
const ring = (x,y,t,r,k,w) => {
  const a = tau*Math.round(t*k/tau)/k;
  return bowl(Math.hypot(x-r*Math.cos(a),y-r*Math.sin(a)),w);
};
const h = 3*n/2;
const height = new Float64Array(n*h);
const fine = new Float64Array(n*h);

// Three banks of breaking waves. The carved channels split at the crests
// and tuck underneath the next row. A rising sun between the two clouds.
function roundel(x,y) {
  const r=Math.hypot(x,y), a=Math.atan2(y,x);
  const crown = .043*ss(.645,.691,r)-.039*ss(.926,.998,r);
  const lip = mould(r,.67,.013,.019)+mould(r,.77,.021,.037)+mould(r,.93,.023,.039);
  const heads = ring(x,y,a,.85,34,.032)*.034;
  let base = -.028 * bowl(r,.69);
  let waves = 0;
  for (let row=0; row<4; row++) {
    const w = .363+.038*row;
    const u = ((x/w+.5+.434*row+4)%1-.5)*w;
    const v = y+.088+.201*row;
    const d = Math.hypot(u,.84*v);
    const high = ss(-.06,.069,v);
    let raised=0;
    for(let j=1; j<=4; j++) raised += mould(d,.053*j,.016,.023);
    const cap = ss(.214,.194,d)*ss(-.067,.023,v);
    waves = waves*(1.-cap)+cap*(raised+.01*high+.019*bowl(d,.226));
  }
  const sun = Math.hypot(x-.081,y-.215);
  const ray = Math.atan2(y-.215,x-.081);
  const halo = ss(.184,.236,sun)*ss(.412,.226,sun)*gauss(Math.sin(ray*10.),.48);
  const orb = .047*bowl(sun,.154)+mould(sun,.184,.014,.022)+halo*.019;
  const q = Math.abs(x+.027);
  let cloud = -.5;
  for (let i=0;i<3;i++) {
    const radius = .074-i*.009;
    cloud = Math.max(cloud,radius-Math.hypot(q-.39-i*.085,y-.235+.071*i-.082*(x<0)));
  }
  const m = ss(-.029,.004,cloud);
  const curl = .023*bowl(cloud,.021)+.018*m;
  const relief = (waves+orb+curl+base)*ss(.68,.626,r);
  return crown+lip+heads+relief;
}

function frieze(x,y) {
  const v = Math.abs(y-.5), t = x*tau;
  // A continuous ruyi border between raised beads.
  const lobes = Math.abs(Math.cos(.5*t));
  const inner = .101+.174*lobes+.059*Math.cos(2*t+.41);
  const petals = Math.hypot(x-.50, v-.173);
  const bead = bowl(petals,.041)+bowl(Math.hypot((x+.5)%1-.5,v-.105),.043);
  return mould(v,.398,.041,.05) + mould(v,.467,.011,.018)
    + mould(v,inner,.042,.067) + mould(v,inner+.062,.014,.026)
    + .027*bead + .048*ss(.359,.424,v);
}
for(let j=0;j<h;j++) {
  for(let i=0;i<n;i++) {
    const x=(i+.5)/n, y=(j+.5)/n;
    const idx=j*n+i;
    height[idx]=j<n? roundel(2*x-1,2*y-1) : frieze(x,2*y-2)*.5;
  }
}
// Low-pass the gouge before differentiating. Retain the narrow dark flutes
// at grazing angles in the third channel, independently of view and sun.
function tap(f,i,j,band) {
  const x = (i+n)%n;
  const y = band ? Math.min(h-1,Math.max(n,j)) : Math.min(n-1,Math.max(0,j));
  return f[n*y+x];
}
for(let j=0;j<h;j++) for(let i=0;i<n;i++) {
  let q=0;
  for(let di=-1;di<=1;di++) for(let dj=-1;dj<=1;dj++) {
    q+=tap(height,i+di,j+dj,j>=n)*(di?1:2)*(dj?1:2);
  }
  fine[j*n+i]=q/16;
}
const rgb=Buffer.alloc(n*h*3);
for(let j=0;j<h;j++) for(let i=0;i<n;i++) {
  const k=j*n+i;
  const band=j>=n, step=2/n;
  const dx=(tap(fine,i-1,j,band)-tap(fine,i+1,j,band))/(step*2);
  const dy=(tap(fine,i,j-1,band)-tap(fine,i,j+1,band))/(step*2);
  const m=Math.sqrt(1+dx*dx+dy*dy);
  let ao=0;
  for(let a=0;a<tau-.001;a+=tau/12) {
    let horizon=0;
    for(const radius of [1,2,4,7,13,21,34]) {
      const z=tap(fine,i+Math.round(Math.cos(a)*radius),j+Math.round(Math.sin(a)*radius),band);
      horizon=Math.max(horizon,(z-fine[k])/(step*radius));
    }
    ao+=horizon/Math.sqrt(1+horizon*horizon)/12;
  }
  rgb[3*k]=Math.round(127.5*(1+dx/m));
  rgb[3*k+1]=Math.round(127.5*(1+dy/m));
  rgb[3*k+2]=Math.round(255*clamp(1-ao));
}
const data=await sharp(rgb,{raw:{width:n,height:h,channels:3}})
  .webp({quality:96,smartSubsample:true,effort:6}).toBuffer();
writeFileSync(file,data);
console.log("baogushi",n,h,data.length,createHash("sha256").update(data).digest("hex").slice(0,12));
