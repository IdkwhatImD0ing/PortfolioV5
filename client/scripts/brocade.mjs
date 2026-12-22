/**
 * Original embroidery charts in the fan banner's three panels.
 * Red for metal thread, green for pale silk and blue for tone-on-tone
 * embroidery. The crest itself is drawn with the original analytic arcs.
 * Run node client/scripts/brocade.mjs with the client deps installed.
 */
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const require=createRequire(import.meta.url);
const sharp=createRequire(require.resolve("next/package.json"))("sharp");
const lines=[];
const gold="#ff0000", ivory="#00ff00", ink="#000000", satin="#0000ff";
const group=(transform,fn,opacity=1)=>{
  lines.push('<g transform="'+transform+'" opacity="'+opacity+'">');
  fn();
  lines.push('</g>');
};
function path(data,fill=ink,stroke="none",width=1){
  lines.push('<path d="'+data+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>');
}
function stitch(data,paint,width=3){path(data,"none",paint,width);}
function bead(x,y,r,paint) {
  lines.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+paint+'"/>');
}
function cloud(x,y,scale,hand=1,paint=gold){
  group('translate('+x+' '+y+') scale('+scale*hand+' '+scale+')',()=>{
    path('M-74 15 Q-35 9 -35 3 C-61 -11 -40 -29 -22 -19 C-18 -47 25 -43 23 -24 C53 -37 65 -11 47 -2 Q72 -5 79 0 Q46 3 23 11 Q-9 17 -11 6 Q-28 18 -74 15Z',ink,paint,5);
    stitch('M-25 0 C-7 -6 -16 -27 5 -26 Q18 -26 14 -17 C10 -11 1 -21 0 -10 C-4 9 23 -8 32 -11',paint,4);
    stitch('M-34 26 Q-3 17 54 19',paint,3);
  });
}
function point(x,y,angle,s,paint){
  group('translate('+x+' '+y+') rotate('+angle+') scale('+s+')',()=>{
    path('M0 0 C-26 -22 -24 -41 0 -66 C25 -34 25 -23 0 0 Z',paint,ink,3);
    stitch('M0 -3 L0 -46',ink,3.5);
  });
}
// White crane in flight. The black primaries fan away from a pale wing.
function crane(x,y,angle,s) {
  group('translate('+x+' '+y+') rotate('+angle+') scale('+s+')',()=>{
    for(let i=0;i<2;i++){
      const d=i?1:-1;
      stitch('M38 '+(17+d*5)+' Q125 '+(22+d*7)+' 174 '+(34+d*9),gold,4);
      stitch('M166 '+(33+d*8)+' l16 -2',gold,3);
    }
    group('translate(3 -5) rotate(33)',()=>{
      for(let i=0;i<6;i++)point(23-i*6,-61,-4+10*i,1.27-i*.08,i<3?ivory:gold);
      path('M-25 12 Q-48 -52 19 -89 Q45 -42 14 5Z',ivory,ink,4);
    });
    path('M28 20 Q72 25 142 9 Q126 2 115 -2 L137 -14 Q125 -18 108 -20 L118 -34 Q62 -34 28 0Z',ink,gold,4);
    path('M-46 3 Q-15 -42 54 -16 Q94 0 94 24 Q21 16 -12 32 Q-40 32 -46 3Z',ivory,gold,3);
    // Long neck and pointed bill.
    path('M-22 4 C-57 7 -75 -13 -107 -24 Q-131 -37 -138 -24 L-199 -43 L-145 -12 Q-134 0 -119 -6 C-90 -10 -75 40 -21 30Z',ivory,ink,3);
    stitch('M-141 -21 L-199 -43 L-143 -14',gold,3);
    path('M-147 -23 Q-133 -41 -119 -27 Q-132 -25 -135 -19Z',gold);
    bead(-133,-17,5.1,ink);
    stitch('M-117 -14 C-82 -12 -61 27 -30 20',ink,6);
    group('translate(-4 16) rotate(-19)',()=>{
      for(let i=0;i<7;i++)point(52-i*11,-64-i*2,26-i*11,1.74-i*.081,i<4?ink:ivory);
      for(let i=0;i<7;i++){
        group('translate('+(52-i*11)+' '+(-64-i*2)+') rotate('+(26-i*11)+')',()=>{
          const l=109-i*5;
          stitch('M-4 -4 Q-24 -31 0 -'+l+' Q17 -42 3 -4',i<4?gold:ink,3.1);
        });
      }
      path('M-27 6 C-43 -23 -50 -62 -39 -123 Q-6 -104 12 -115 Q21 -99 39 -99 Q42 -78 63 -77 Q57 -17 14 11Z',ivory,ink,4);
      stitch('M-25 -79 Q-24 -27 -4 -12 M-2 -73 Q-3 -36 8 -23 M21 -74 Q24 -52 20 -37',gold,4);
    });
    for(let i=0;i<5;i++)point(15+4*i,27-i*6,173-i*16,1.66-.12*i,i>2?gold:ivory);
  });
}

function peony() {
  for(let i=0;i<8;i++) {
    group('rotate('+i*45+')',()=>{
      path('M0 -11 Q-49 -31 -33 -72 Q-51 -101 0 -128 Q47 -107 34 -76 Q48 -39 0 -11Z',satin,gold,4);
      point(0,-25,0,1.31,i%2?gold:ivory);
    });
  }
  bead(0,0,43,gold);bead(0,0,36,ink);
  for(let i=0;i<12;i++) bead(26*Math.sin(i*Math.PI/6),26*Math.cos(i*Math.PI/6),5,ivory);
  bead(0,0,16,gold);
}
function corners(){
  for(const x of [0,512])for(const y of [0,512]) {
    group('translate('+x+' '+y+') scale('+(x?-1:1)+' '+(y?-1:1)+')',()=>{
      stitch('M44 137 L44 46 L137 46 M48 94 L68 94 L68 66 L97 66 L97 50',gold,6);
      stitch('M119 69 L65 123 M101 104 Q105 129 82 142 Q73 119 101 104Z M104 101 Q130 104 142 82 Q119 75 104 101Z',gold,4);
      bead(82,82,7,ivory);
    },.84);
  }
}
for(let i=0;i<3;i++)group('translate(0 '+(i*512)+')',()=>{
  // Damask ground, almost invisible when looking square on.
  for(let y=0;y<8;y++)for(let j=0;j<7;j++) {
    const x=(y%2)*32+j*64+48;
    if(x>458)continue;
    group('translate('+x+' '+(y*62+42)+')',()=>{
      stitch('M-30 0 L0 -28 L30 0 L0 28Z M-14 0 Q0 9 14 0 Q0 -11 -14 0Z',satin,4);
    },.84);
  }
  corners();
  if(i===0){
    for(let k=0;k<32;k++){
      group('rotate('+(k*11.25)+' 256 256)',()=>{
        bead(256,79,4,gold);
        if(k%4===0)point(256,77,0,.56,ivory);
      });
    }
  } else if(i===1){
    cloud(176,112,.72,-1);
    cloud(362,159,.86);
    cloud(314,384,.91,-1);
    cloud(150,362,.72);
    crane(249,274,-12,.86);
    cloud(238,443,.54);
  } else {
    cloud(200,83,.72,-1);
    cloud(342,123,.61);
    group('translate(256 242) scale(.84)',peony,.9);
    for(let j=0;j<3;j++)for(let k=0;k<4;k++){
      group('translate('+(89+107*j)+' '+(419+15*k)+')',()=>{
        stitch('M0 0 Q30 -57 53 -59 Q79 -52 107 0',k===0?ivory:gold,k===0?5:3);
        if(k===0)bead(53,-68,5,gold);
      });
    }
  }
  for(const a of [-1,1]){
    group('translate('+(a===1?0:512)+' 0) scale('+a+' 1)',()=>{
      stitch('M3 0 V512 M32 0 V512',gold,5);
      for(let k=0;k<16;k++)stitch('M10 '+k*32+' v25 h15 v-15 h-8 v7',gold,4.1);
    });
  }
  stitch('M36 14 H476 M36 499 H476',gold,4);
});
const chart='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 1536" width="1024" height="3072" stroke-linejoin="round" stroke-linecap="round"><rect width="100%" height="100%" fill="#000"/>'+lines.join("")+'</svg>';
const png=Buffer.from(chart);
const plates=await sharp(png).removeAlpha().resize(384,1152).webp({lossless:true,effort:6}).toBuffer();
writeFileSync(new URL("../public/sect/fx/brocade.webp",import.meta.url),plates);
console.log(plates.length,createHash("sha256").update(plates).digest("hex").slice(0,12));
if(process.argv[2])writeFileSync(process.argv[2],chart);
