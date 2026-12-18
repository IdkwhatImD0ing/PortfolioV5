import { KIND, sizeByte, sizeOf, type GrassInstances } from "./grass";
import { BED_FIELDS, understoryBed, vergeDistance } from "./understory-field";

function ramp(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

/** Linear filtering and RepeatWrapping as used by getGroundNoiseTexture.
 * Fetch both smooth channels together, in place, without creating garbage
 * per root. The two grit channels only matter at fragment resolution. */
function readBed(noise: Uint8Array, size: number, x: number, z: number, field: Float32Array) {
  const mask = size-1;
  for (let i = 0; i < BED_FIELDS.length; i++) {
    const m = BED_FIELDS[i];
    const a = (m[0]*x+m[2]*z)*size-.5, b = (m[1]*x+m[3]*z)*size-.5;
    const u = Math.floor(a), v = Math.floor(b);
    const fx = a-u, fy = b-v;
    const j = (v&mask)*size, k = ((v+1)&mask)*size;
    const l = u&mask, r = (u+1)&mask;
    for (let t = 2; t < 4; t++) {
      const top = (1-fx)*noise[4*(j+l)+t]+fx*noise[4*(j+r)+t];
      const bottom = (1-fx)*noise[4*(k+l)+t]+fx*noise[4*(k+r)+t];
      field[2*i+t-2] = ((1-fy)*top+fy*bottom)/255;
    }
  }
}

/**
 * Reuse the ordinary tuft records. For KIND.tuft only, b[2] was always
 * zero (flowers have a separate kind). Its upper two bits now identify
 * short grass, arching sedge, broad leaves and slate. The low six encode
 * the local shift from cool green to straw. Zero keeps the old geometry.
 * Rank still runs the usual density, fade and budget tests on all tiers.
 */
export function* understorySteps(tufts: GrassInstances, id: string, noise: Uint8Array) {
  const bed = understoryBed(id);
  if (!bed) return;
  const size = Math.sqrt(noise.length/4);
  if (!Number.isInteger(size) || !size || (size & (size-1))) return;
  const { pos, a, b, count } = tufts;
  const field = new Float32Array(6);
  for (let i=0; i<count; i++) {
    if ((i & 1023) === 1023) yield;
    const j = i*4, k = i*3;
    const x = pos[k], z = pos[k+2];
    if (Math.abs(pos[k+1]-bed.y)>=.58 || (x-bed.x)**2+(z-bed.z)**2>=bed.radius**2) continue;
    const d = vergeDistance(bed,x,z);
    // The baked atlas is softer than the edge on the stone. Suppress
    // its few false positives before a tip can grow through the paving.
    if (d < .035) {
      a[j] = 255;
      continue;
    }
    if (a[j+3] !== KIND.tuft) continue;
    readBed(noise,size,x,z,field);
    const edge = 1-ramp(.05,.43+.87*field[3]+.36*field[5],d);
    const dry = .33*field[0]+.32*field[2]+.35*field[4];
    const rise = .28*field[1]+.34*field[3]+.38*field[5];
    const soil = ramp(.62,.84,dry+.36*edge);
    const tall = ramp(.32,.78,rise)*(1-.74*soil);
    const chance = a[j+1]/256;
    const stone = chance < soil*(.11+.39*edge+.25*field[3]**3)+.027*dry;
    const form = stone ? 3 : chance < .66*tall ? (field[1]+.35*field[4] > .93 ? 2 : 1) : 0;
    // Thin the mown gaps and the patches grazed down to moss, keeping
    // the backed-up courses of taller herbs by the damp stones.
    const keep = stone ? .93 : (.88+.12*tall)*(1-.68*soil);
    a[j] = Math.min(255, Math.floor((a[j]+.5)/keep));
    const colour = ramp(.35,.77,dry+.13*edge+.12*(chance-.5));
    b[j+2] = form*64+1+Math.round(62*colour);
    const old = sizeOf(a[j+2]);
    const h = stone ? .25+1.10*(old-.30) : old*(.91+.51*tall)*(1-.34*soil);
    a[j+2] = sizeByte(h);
  }
}
