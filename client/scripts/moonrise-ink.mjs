/**
 * Two small ink-and-wash scenes for the two split-bamboo screens in the
 * Moon-Gazing Pavilion. The third channel carries a chase pattern for
 * the curved stone gateway. Run with Node 24+ from client.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
sharp.concurrency(1);
const width = 288, height = 172;
const paths = [];
const add = s=>paths.push(s);
let state = 73817;
const next = ()=>(state=state*16807%2147483647)/2147483647;
const angle = (p,a,l)=>[p[0]+Math.cos(a)*l,p[1]+Math.sin(a)*l];
const cross = (p,a,l)=>angle(p,a+Math.PI/2,l);

function leaf(base,a,length,thickness,alpha) {
  const tip = angle(base,a,length);
  const bend = (next()-.51)*length*.54;
  const l = cross(angle(base,a,length*.32),a,bend+thickness);
  const r = cross(angle(base,a,length*.42),a,bend-thickness);
  const neck = cross(angle(base,a,length*.66),a,bend*.8);
  add(`<path d="M${base} Q${l} ${tip} Q${neck} ${r} L${base} Z" fill-opacity="${alpha}"/>`);
}

function spray(p,a,length,k) {
  const q = angle(p,a,length);
  const c = cross(angle(p,a,length*.52),a,length*.17*(next()<.5?-1:1));
  add(`<path d="M${p} Q${c} ${q}" fill="none" stroke="white" stroke-opacity="${k}" stroke-width="${length*.041}"/>`);
  for (let i=0;i<4;i++) {
    const base = i>1?q:c;
    const d = a+(i%2===0?-1:1)*(.48+next()*.69);
    leaf(base,d,length*(.45+next()*.48),length*(.042+next()*.053),k*(.66+next()*.33));
  }
  leaf(q,a-.19,length*.94,length*.054,k*.88);
}

function bamboo(x,y,a,scale,k) {
  let p = [x,y];
  for (let j=0;j<8;j++) {
    const thick = scale*(3.45-.31*j);
    const length = scale*(35+next()*14);
    const q = angle(p,a,length);
    const c = cross(angle(p,a,length*.43),a,thick*.2);
    const r = [cross(p,a,thick),cross(c,a,.69*thick),cross(q,a,thick),
      cross(q,a,-.85*thick),cross(c,a,-.65*thick),cross(p,a,-thick)];
    const v = next()*.32+.67;
    add(`<path d="M${r[0]} Q${r[1]} ${r[2]} L${r[3]} Q${r[4]} ${r[5]} Z" fill-opacity="${v*k}"/>`);
    const u = angle(q,a,.67);
    add(`<path d="M${cross(u,a,-1.43*thick)} Q${angle(u,a,1.6)} ${cross(u,a,1.48*thick)}" stroke="white" stroke-width="1.47" stroke-opacity="${k}"/>`);
    if (j>0) {
      const side = (next()<.4?-1:1);
      const turn = a+side*(.88+next()*.7);
      const b = angle(q,turn,(next()*17+11)*scale);
      const stop = angle(b,turn-.16*side,(next()*23+11)*scale);
      add(`<path d="M${q} Q${angle(b,turn-.51*side,7)} ${stop}" fill="none" stroke="white" stroke-width="${1.73*scale}" stroke-opacity="${k}"/>`);
      spray(b,turn+.6*side,(12+next()*15)*scale,k);
      spray(stop,turn-.45*side,(21+next()*18)*scale,k);
      if (j%2===0) spray(q,a-side*1.34,(11+next()*22)*scale,k);
    }
    p = angle(q,a,2.81*scale);
    a += .148*(next()-.41);
  }
}

function ridge(y,amp,k) {
  let a=0,b=0,c=0;
  let line = "M-5 196";
  for (let x=-5;x<=324;x++) {
    if ((x+5)%24===0) a=next()-.52;
    if ((x+5)%7===0) b=next()-.47;
    c = c*.88+.12*(a+b*.71+(next()-.5)*.672);
    const top = y+amp*(c+.198*Math.cos(.033*x));
    line += ` L${x} ${top}`;
  }
  add(`<path d="${line} L324 196 Z" fill-opacity="${k}"/>`);
}

function painting(left) {
  add('<rect width="320" height="192" fill="#111111"/>');
  ridge(104,86,.097);
  ridge(137,96,.129);
  ridge(161,64,.168);
  ridge(184,42,.264);
  const x = left?213:91;
  add(`<circle cx="${x}" cy="86" r="19.45" fill="black"/>`);
  if (left) {
    bamboo(22,214,-1.054,.764,.47);
    bamboo(14,204,-1.326,1.123,.98);
    bamboo(-26,148,-.754,.77,.74);
    bamboo(321,168,-1.99,.537,.54);
  } else {
    bamboo(313,219,-1.973,.78,.71);
    bamboo(256,216,-1.622,1.114,.956);
    bamboo(287,194,-2.38,.832,.573);
    bamboo(15,193,-1.347,.565,.52);
  }
  for (let k=0;k<3;k++) {
    const u = x+7*k+next()*27-16, v=61+next()*16;
    add(`<path d="M${u-7} ${v-2} q5 -.6 7 2 q3 -5 8 -4 q-3 0 -8 6 Z" fill-opacity=".71"/>`);
  }
}

// Mirror each cloud pair in the centre of its course. The larger two
// volutes leave room between the hooks for tiny crosswise scrolls.
function cloudField() {
  const spiral = "M-27 21 C-17 20 -13 10 -15 0 C-23 -27 22 -28 15 -2 C10 12 -8 7 -4 -3 C-2 -8 5 -7 5 -3";
  const stem = "M-12 -22 C1 -19 24 -21 21 0 Q19 13 9 18";
  const petal = "M-4 16 Q-2 23 7 16";
  for (let i=-1;i<5;i++) for (let j=0;j<3;j++) {
    const x = i*80+(j===1?2:42);
    const y = j*60+36;
    const orient = j===1?1:-1;
    add(`<g transform="translate(${x},${y}) scale(${orient},-1)">`);
    for (const [d,w] of [[spiral,5.8],[stem,2.7],[petal,1.9]]) {
      add(`<path d="${d}" stroke-width="${w}" stroke="white" stroke-opacity=".74" stroke-linecap="round" fill="none"/>`);
      add(`<path d="${d}" stroke-width="${w*.56}" stroke="white" stroke-opacity=".92" stroke-linecap="round" fill="none"/>`);
    }
    add('<path d="M29 -4 Q41 -28 51 -4 Q41 14 29 -4 Z" fill-opacity=".47"/>');
    add('<circle cx="40" cy="-4" r="4.8"/>');
    add('</g>');
  }
}

async function channel(draw) {
  paths.length = 0;
  draw();
  const xml = `<svg width="1280" height="768" viewBox="0 0 320 192" xmlns="http://www.w3.org/2000/svg">
    <rect width="320" height="192" fill="black"/>
    <g fill="white">${paths.join("")}</g>
  </svg>`;
  return sharp(Buffer.from(xml)).removeAlpha().greyscale().resize(width,height).raw().toBuffer();
}
const data = Buffer.alloc(width*height*3);
const fields = [()=>painting(true),()=>painting(false),cloudField];
for (const [i,fn] of fields.entries()) {
  const row = await channel(fn);
  for (let j=0;j<width*height;j++) data[3*j+i]=Math.round(row[j]/17)*17;
}
const bytes = await sharp(data,{raw:{width,height,channels:3}}).webp({lossless:true,effort:5}).toBuffer();
writeFileSync(process.argv[2]??new URL("../public/sect/fx/summit-ink.webp",import.meta.url),bytes);
console.log("Summit ink",bytes.length,createHash("sha256").update(bytes).digest("hex").slice(0,12));