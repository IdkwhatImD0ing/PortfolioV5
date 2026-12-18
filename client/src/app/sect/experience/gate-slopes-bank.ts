type Rock = { position: Float32Array; color: Uint8Array; index: Uint16Array };
type Survey = (x: number, z: number) => number;

const margins = [10.57,10.77,11.38,12.14,12.67,13.47,14.6,16.25,18.52,21.49,25.5];
const rows = 56;
const clusters = 23;
const blocks = 5;

/**
 * Broken rock and soil in the narrow strip between the cliff and the
 * entrance stair. Every edge descends into the original slope. Leave the
 * old buttress roots and the scree planted in stair-bank.ts in place.
 * The offline pass samples the two actual mountain faces at these points.
 */
export function* gateBank(rock: Rock, ground: Survey) {
  const columns = margins.length, pieces = clusters*blocks;
  const n = rock.position.length/3 + 2*((rows+1)*columns + pieces*12);
  const position = new Float32Array(n*3), color = new Uint8Array(n*3);
  const index = new Uint16Array(rock.index.length+2*((columns-1)*rows*6 + pieces*60));
  position.set(rock.position);
  color.set(rock.color);
  index.set(rock.index);
  let v = rock.position.length/3, cursor = rock.index.length;
  let state = 95271;
  function sample(a: number, b: number) {
    state = (Math.imul(state,1664525)+1013904223)>>>0;
    return a+(b-a)*state/4294967296;
  }
  function put(x: number,y: number,z: number,shade: number,moss: number) {
    const i = 3*v++;
    position[i] = x;
    position[i+1] = y;
    position[i+2] = z;
    color[i] = (81-43*moss)*shade;
    color[i+1] = (73-17*moss)*shade;
    color[i+2] = (66-47*moss)*shade;
  }
  function face(a: number,b: number,c: number) {
    index[cursor++] = a;
    index[cursor++] = b;
    index[cursor++] = c;
  }
  for (const side of [-1,1]) {
    // Low points collect moss. A few ledges of the lighter rock emerge
    // through the soil. Soil thickness falls away near the stair footing.
    for (let j=0; j<=rows; j++) {
      const band = 46.28+j*1.418;
      for (let i=0; i<columns; i++) {
        const d = margins[i] + (i<2 ? 0 : sample(-.12,.12)*Math.min(5,i*.46));
        const x = side*d, z = band+sample(-.46,.46);
        const lip = j===0 || i===0 || j===rows || i===columns-1;
        const seep = Math.sin(z*.443+x*.66)*.27 + Math.sin(z*.18-x*.47)*.16;
        const light = sample(.56,1.09) + seep*.46;
        const moss = Math.min(.96,Math.max(.06,.59-seep+sample(-.15,.18)));
        const cover = side<0 && d>12.48 && d<18.8 && z<96 ? .046 : sample(.104,.38);
        const y = ground(x,z) + (lip ? -.42 : cover);
        const a = v;
        put(x,y,z,lip ? .57 : light,moss);
        if (i && j) {
          const b = a-1, c = a-columns, d0 = c-1;
          if (side>0) {
            face(d0,b,c);
            face(a,c,b);
          } else {
            face(d0,c,b);
            face(a,b,c);
          }
        }
      }
      if (j%9===0) yield;
    }
    // Disjoint falls of slate. Larger shattered plates sit high against
    // the slope. The smaller chips trail downhill between them.
    for (let j=0; j<clusters; j++) {
      const tz = 48.1 + (j+sample(-.4,.36))*2.92;
      const outer = j%4===3;
      const tx = side<0 && tz<95 ? (outer ? 18.38 : 11.83)
        : (outer ? sample(14.52,18.08) : sample(11.46,13.92));
      const size = sample(.49,1.04)*(outer ? 1.44 : 1);
      for (let k=0; k<blocks; k++) {
        const r = size*(k ? sample(.22,.74) : 1);
        const d = Math.max(10.65+r,tx+(k ? sample(-1.06,1.29) : 0));
        const x = side*d, z = tz + (k ? sample(-.76,1.84) : 0);
        const y = ground(x,z);
        const angle = sample(-1.34,1.58), rise = sample(.55,1.3)*r;
        const light = sample(.82,1.19), moss = sample(.04,.68);
        const r0 = v;
        put(x,y-.59-r*.58,z,.23,moss);
        for (let a=0; a<5; a++) {
          const t = angle+1.25663706*a+sample(-.18,.18);
          const dx = Math.cos(t)*r*sample(.68,.98), dz = Math.sin(t)*r*sample(.89,1.41);
          const grade = -.611*dz - side*dx*(d<12.42 ? .11 : d<15 ? 1.23 : 1.51);
          const u = sample(.55,.94);
          put(x+dx,y+grade-.31-r*.29,z+dz,.41*light,moss);
          put(x+dx*u,y+grade*u*.63+.19+rise*sample(.32,.87),z+dz*u,light*sample(.74,1.12),moss);
          const b = r0+1+2*a, c = a===4 ? r0+1 : b+2;
          face(r0,b,c);
          face(b,b+1,c);
          face(c,b+1,c+1);
          face(r0+11,c+1,b+1);
        }
        put(x,y+.21+rise,z,1.15*light,moss*.86);
      }
      if (j%5===0) yield;
    }
  }
  return { position, color, index };
}

export function* surveyedBank(rock: Rock, profile: string) {
  const heights = atob(profile);
  let i = 0;
  return yield* gateBank(rock,() => {
    const v = heights.charCodeAt(i++) | heights.charCodeAt(i++)<<8;
    return (v-8192)/100;
  });
}
