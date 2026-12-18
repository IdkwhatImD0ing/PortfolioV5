/**
 * Twin creatures around the fire eye on the vessel sash. This is original
 * relief linework, inspired by the divisions on the Met's Chinese ding.
 * Build the linear height and slopes, never painted highlights.
 *
 * node client/scripts/fire-mask.mjs
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const w=512, h=256;
const ink=[];
const style = (tone,fill=false)=>fill?'fill="rgb('+tone+','+tone+','+tone+')"':'stroke="rgb('+tone+','+tone+','+tone+')"';
function cut(d,s,k,fill=false) {
  ink.push('<path d="'+d+'" stroke-width="'+s+'" '+style(k,fill) + (fill?'':' fill="none"')+'/>');
}
function boss(x,y,r,k) {
  ink.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+style(k,true) + '/>');
}
function pair(draw) {
  for (const t of [1,-1]) {
    ink.push('<g transform="translate(256 0) scale('+t+' 1)">');
    draw(); ink.push('</g>');
  }
}
const paths = 'M0 23H512 M0 41H512 M0 215H512 M0 233H512';
cut(paths,17,28); cut(paths,9,168);
for(let x=0;x<512;x+=32) {
  for(const y of [11,245]) {
    cut('M'+x+' '+y+'l8 -7h15l8 7 -8 7h-15z',4,174);
    boss(x+15.5,y,3,114);
  }
}
pair(()=>{
  const brow='M12 119Q40 100 53 73L84 70L138 92L133 111L107 102L70 97L46 117L26 151';
  const fang='M69 169L105 168L135 141L154 122L183 121L196 135L191 147L169 148L168 138L180 138';
  const crown='M14 65V89L27 77L35 59L100 57L161 74L167 90';
  const jaw='M21 158L38 174L62 189H113L161 157L198 160L218 137V70L240 69V145L209 185L209 202';
  const coil='M170 106H202V70L180 57L129 56L130 64L161 74L182 82V96H172';
  for(const [s,k] of [[22,16],[13,142],[5,197]]) {
    cut(brow,s+6,k);cut(fang,s,k);
    cut(crown,s*.7,k);cut(jaw,s,k);cut(coil,s*.78,k);
  }
  cut('M37 144Q66 89 113 120L126 130Q72 183 37 144',9,38,true);
  cut('M42 144Q69 96 116 130Q83 165 42 144',5,197);
  boss(76,134,26,31);
  boss(76,134,21,193);
  boss(76,134,15,116);
  boss(76,134,10,219);
  boss(76,134,5,89);
  cut('M8 205H46L52 197L28 181L8 170ZM117 205L168 174L193 178L185 201H160V193H172',6,193);
  cut('M232 206V180L252 153M35 58L29 69L14 70',7,182);
  cut('M47 149L63 156M115 109L119 119M119 150L105 161M152 101L161 113',4,123);
  cut('M7 119V151M5 165V196',8,213);
});
cut('M252 47V206H260V47Z',4,238,true);
for(const y of [59,136,189]) {boss(256,y,7,37);boss(256,y,4.5,196)}
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 512 256"><rect width="512" height="256" fill="#555"/><g stroke-linecap="round" stroke-linejoin="round">'+ink.join('')+'</g></svg>';
const raw=await sharp(Buffer.from(svg)).resize(w,h).blur(2.2).greyscale().raw().toBuffer();
const out=Buffer.alloc(w*h*3);
const read=(x,y)=>raw[((x+w)%w)+((y+h)%h)*w]/255;
const byte=x=>Math.min(255,Math.max(0,Math.round(x*255)));
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const off=(y*w+x)*3;
 out[off]=byte(.5+2*(read(x+1,y)-read(x-1,y)));
 out[off+1]=byte(.5+2*(read(x,y+1)-read(x,y-1)));
 out[off+2]=byte(read(x,y));
}
const tex=await sharp(out,{raw:{width:w,height:h,channels:3}}).webp({quality:96,smartSubsample:true,effort:5}).toBuffer();
writeFileSync(process.argv[2]||new URL("../public/sect/fx/fire-mask.webp",import.meta.url),tex);
if(process.argv[3])await sharp(Buffer.from(svg)).png().toFile(process.argv[3]);
console.log("fire mask",tex.length,createHash("sha256").update(tex).digest("hex").slice(0,12));
