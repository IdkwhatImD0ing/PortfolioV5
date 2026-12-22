/**
 * Hanging basalt joints, fractured ice and the broken lip of the crater.
 * Each record is a socket measured on both versions of the island. Extend
 * it back into the stone, then step the face along the local fault. The
 * packer sees exactly the same vertices when baking sky and sun visibility.
 */
export const SITE_BYTES = 11;
const perimeter = [[.77,-.82],[1,.45],[.24,1],[-.72,.82],[-1,-.37],[-.45,-.96]];

export function* islandStrata(sites: string, low: boolean, light?: string) {
  const count=sites.length/SITE_BYTES;
  const sides=low ? 4 : 6, rings=low ? 4 : 6, stride=sides*rings;
  const position=new Float32Array(count*stride*3);
  const color=new Uint8Array(count*stride*4);
  const index=new Uint16Array(count*(stride-2)*6);
  const rim = low ? [0,1,3,4] : [0,1,2,3,4,5];
  const levels = low ? [0,2,4,5] : [0,1,2,3,4,5];
  const cut=new Float32Array(6), tip=new Float32Array(6);
  const width=new Float32Array(6), depth=new Float32Array(6);
  let at=0;
  for (let i=0;i<count;i++) {
    if (!(i%24)) yield;
    const u=SITE_BYTES*i;
    const read=(j:number)=>sites.charCodeAt(u+j);
    const packet=read(0)|(read(1)<<8)|(read(2)<<16)|(read(3)<<24);
    const x=267+(packet&1023)*.125;
    const z=-1055+((packet>>>10)&1023)*.125;
    const y=206+((packet>>>20)&511)*.2;
    const kind=packet>>>29, ice=kind===1 || kind===2, cone=kind===3;
    const a=read(4)*(Math.PI/128), dx=Math.cos(a), dz=Math.sin(a);
    const w=read(5)/24, fall=read(6)/6, outer=read(7)/12;
    const tuck=read(8)/150-.4, rise=read(9)/16, inner=read(10)/16;
    // Independent random stream per block, invariant under a tier change.
    let seed=packet^Math.imul(read(4)+11,359011);
    const next=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    };
    const lean=(next()-.5)*Math.min(2.44*w,.31*fall);
    const sideTilt=(next()-.5)*(ice ? .87:.52);
    const dip=(next()-.5)*(ice ? .65:.42);
    const fault=.22+.39*next(), lip=.65+.36*next();
    const split=ice ? .28+.46*next() : .57+.37*next();
    const bottom=ice ? .054+.18*next() : .19+.55*next();
    const vane=(next()-.31)*(ice ? .31:.18);
    const seam=(next()-.5)*.41;
    const tint=Math.round((ice?147:43)+next()*55);
    const phase=(next()-.5)*.53;
    const c=Math.cos(phase), s=Math.sin(phase);
    for (let k=0;k<6;k++) {
      const [t,b]=perimeter[k];
      width[k]=(t*c-b*s)*(.82+.31*next());
      depth[k]=(t*s+b*c)*(.83+.29*next());
      cut[k]=(next()-.5)*(ice ? .62:.47);
      tip[k]=(next()-.5)*(ice ? .28:.19);
    }
    for (let j=0;j<rings;j++) {
      const h=levels[j];
      const scale=h===0 ? lip*.77 : h===1 ? lip : h===2 ? 1 : h===3 ? .92 : h===4 ? split : bottom;
      for (let k=0;k<sides;k++) {
        const q=rim[k];
        const along=width[q]*w*scale+(h===3 ? seam*w : 0);
        const normal=depth[q]*scale;
        const t=h<3 ? 0 : h===3 ? fault : h===4 ? .81+tip[q]*.43 : 1+tip[q];
        const head=(h===0 ? 1+cut[q] : h===1 ? .59+cut[q]*.45 : 0)*rise;
        const drop=t*fall-head-along*sideTilt-normal*dip*w;
        const shift=along+lean*t;
        // A shelf undercuts its parent along the face, never along
        // the vertical sun direction. Fascias on the crater lean out.
        const across=.5*(outer-inner)+normal*.5*(outer+inner)
          -tuck*drop+(h===3 ? vane*w : 0) - (cone ? .24*head : 0);
        const p=i*stride+j*sides+k;
        position[p*3]=x+dx*across-dz*shift;
        position[p*3+1]=y-drop;
        position[p*3+2]=z+dz*across+dx*shift;
        const code=light?.charCodeAt(i*36+h*6+q) ?? 127;
        color[p*4]=17*(code>>4);
        color[p*4+1]=85*((code>>2)&3);
        color[p*4+2]=85*(code&3);
        color[p*4+3]=tint;
        const a=i*stride+j*sides+(k+1)%sides;
        if (j>0) {
          index[at++]=p-sides; index[at++]=p; index[at++]=a-sides;
          index[at++]=a-sides; index[at++]=p; index[at++]=a;
        }
        if (k>0 && k<sides-1 && (j===0 || j===rings-1)) {
          index[at++]=p-k;
          index[at++]=j===0?p:a;
          index[at++]=j===0?a:p;
        }
      }
    }
  }
  return { position, color, index };
}
