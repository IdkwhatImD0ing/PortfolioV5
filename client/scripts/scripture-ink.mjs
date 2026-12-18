/**
 * Project the three authored inscriptions from the shipped library
 * geometry. One linear channel per text, top row first. No font, OCR
 * or replacement lettering. Run with Node 24+ from client.
 *   node scripts/scripture-ink.mjs [output.webp] [--verify] [--low]
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { Vector3 } from "three";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
sharp.concurrency(1);
const hook = registerHooks({
  resolve(spec,ctx,next) {
    return next(/^\.\/scripture-\w+$/.test(spec) ? spec+".ts":spec,ctx);
  },
});
const { joineryFixture } = await import("../src/app/sect/experience/joinery.fixture.ts");
const { scrollFrame, scrollPlanes } = await import("../src/app/sect/experience/scripture-shadow.ts");
hook.deregister();
const tier = process.argv.includes("--low") ? "low/" : "";
const out = process.argv.slice(2).find(a=>!a.startsWith("--")) ??
  new URL("../public/sect/fx/scripture-ink.webp",import.meta.url);
const { root,parts } = await joineryFixture(tier,"library",(_,n)=>n===3696 || n===232464);
root.updateMatrixWorld(true);
const part = n=>parts.find(p=>p.mesh.geometry.attributes.position.count===n).mesh;
part(3696).name = "librarybakedA0glowjade_glow.idle";
const measured = scrollPlanes(root);
let step = measured.next();
while (!step.done) step=measured.next();
const { planes } = step.value;
const glyph = part(232464), p = glyph.geometry.attributes.position, ix = glyph.geometry.index.array;
const cuts = [0,49452,102465,161142,210633,263610,322275,371748,424686,483291,
  532773,585753,644427,693894];
if (planes.length!==13 || cuts.at(-1)!==ix.length) throw Error("Unexpected archive edition");

// Four subpixels on each axis keep round brush ends in the smaller
// mip levels. Every variant has a physical 3.168 × 1.188 m field.
const width = 768, height = width*3/8, aa = 4, w = width*aa, h = height*aa;
const output = Buffer.alloc(width*height*3), v = new Vector3();
function raster(k) {
  const m = scrollFrame(planes[k]).invert().multiply(glyph.matrixWorld);
  const mask = new Uint8Array(w*h);
  for (let i=cuts[k]; i<cuts[k+1]; i+=3) {
    v.fromBufferAttribute(p,ix[i]).applyMatrix4(m);
    const ax = w*(.5+v.x/3.168), ay = h*(.5-(v.y-.021)/1.188);
    v.fromBufferAttribute(p,ix[i+1]).applyMatrix4(m);
    const bx = w*(.5+v.x/3.168), by = h*(.5-(v.y-.021)/1.188);
    v.fromBufferAttribute(p,ix[i+2]).applyMatrix4(m);
    const cx = w*(.5+v.x/3.168), cy = h*(.5-(v.y-.021)/1.188);
    const lo = Math.floor(Math.min(ax,bx,cx)), hi = Math.ceil(Math.max(ax,bx,cx));
    const top = Math.floor(Math.min(ay,by,cy)), bottom = Math.ceil(Math.max(ay,by,cy));
    if (lo<0 || top<0 || hi>w || bottom>h) throw Error("Stroke outside its page");
    const det = (bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if (!det) continue;
    const sx = (cy-ay)/det, sy = (ax-cx)/det, tx = (ay-by)/det, ty = (bx-ax)/det;
    for (let y=top; y<bottom; ++y) for (let x=lo; x<hi; ++x) {
      const dx = x+.5-ax, dy = y+.5-ay;
      const a = sx*dx+sy*dy, b = tx*dx+ty*dy;
      if (a>=0 && b>=0 && a+b<=1) mask[y*w+x]=1;
    }
  }
  const pixels = new Uint8Array(width*height);
  for (let y=0; y<height; ++y) for (let x=0; x<width; ++x) {
    let density = 0;
    for (let j=0; j<aa; ++j) for (let i=0; i<aa; ++i) density+=mask[(y*aa+j)*w+x*aa+i];
    pixels[y*width+x] = Math.round(255*density/(aa*aa));
  }
  return pixels;
}
const masters = [0,1,2].map(raster);
for (let k=0; k<3; ++k) for (let i=0; i<width*height; ++i) output[3*i+k]=masters[k][i];

if (process.argv.includes("--verify")) {
  // Check registrations rather than relying on matching bounding
  // boxes. Quantised corners of two rollers can shift a field by a
  // couple of millimetres. Compare all three texts on every page.
  for (let i=0; i<planes.length; ++i) {
    const source = raster(i);
    const scores = masters.map(master=>{
      let best = 0;
      for (let dy=-2; dy<=2; ++dy) for (let dx=-2; dx<=2; ++dx) {
        let ab=0,aa=0,bb=0;
        for (let j=3*width; j<source.length-3*width; ++j) {
          const a = source[j], b = master[j+dx+dy*width];
          ab+=a*b; aa+=a*a; bb+=b*b;
        }
        best = Math.max(best,ab/Math.sqrt(aa*bb));
      }
      return best;
    });
    console.log(i,scores.map(s=>s.toFixed(4)).join(" "));
    if (scores[i%3] < .89 || Math.max(...scores)!==scores[i%3]) throw Error("New inscription on sheet "+i);
  }
}
const webp = await sharp(output,{raw:{width,height,channels:3}}).webp({lossless:true,effort:6}).toBuffer();
writeFileSync(out,webp);
console.log(width,height,webp.length,createHash("sha256").update(webp).digest("hex"));
