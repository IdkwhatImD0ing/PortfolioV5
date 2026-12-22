/**
 * Keep the shape and baked light of scripts/escarpments.mjs at a distance.
 * The shipping proxies predate that pass. Reduce each ordered radial grid
 * to the principal ledges and overhangs and quantise it in its local frame.
 * Run after escarpments.mjs and install-craft.mjs. The source meshes stay
 * untouched. The optional path writes a candidate outside the source tree.
 */
import { readFileSync, writeFileSync } from "node:fs";

const source = new URL("../../blender/xianxia-sect/out/escarpments/", import.meta.url);
const pack = new URL("../public/sect/full/", import.meta.url);
const { areas } = JSON.parse(readFileSync(new URL("meta.json", pack)));
const { rev } = JSON.parse(readFileSync(new URL("manifest.json", pack)));
const strips = [0,2,3,4,5,7,8,10,11,12,14,15,16,17,19,21];
const stride = 22;
const counts = { arena:142, mission:111, library:142, steles:142, scroll:142, formation:71, abode:71 };

function gather({ id, anchor, footprint }) {
  const columns = counts[id], height = strips.length;
  const [x,y,z] = anchor;
  const sourceColumns = id === "mission" ? 444 : 284;
  const input = readFileSync(new URL(id+".rock.bin", source));
  const size = input.readUInt32LE(0);
  if (size < sourceColumns*stride) throw Error("Unexpected escarpment stride at "+id);
  const p = new Float32Array(input.buffer, input.byteOffset+8, 3*size);
  const c = new Float32Array(input.buffer, input.byteOffset+8+12*size, 3*size);
  const points = [], heights = new Float32Array(height);
  for (let i = 0; i < columns; i++) {
    const a = i * Math.PI * 2 / columns, si = Math.sin(a), co = Math.cos(a);
    for (const [j, band] of strips.entries()) {
      const k = 3*(i*sourceColumns/columns*stride+band);
      const dx = p[k]-x, dz = p[k+2]-z, drop = y-p[k+1];
      const r = co*dx + si*dz - footprint;
      const across = co*dz - si*dx;
      if (Math.abs(across) > 5) throw Error("Unexpected escarpment column at "+id);
      points.push({ r, across, drop, j, rgb: Array.from(c.subarray(k,k+3), v=>255*v) });
      heights[j] += drop/columns;
    }
  }
  return { id, anchor, columns, points, footprint, bands: Array.from(heights, y=>Math.round(y*8)) };
}

// Balanced cuts through the measured colours keep the green crest and
// the warm sun on the south face distinct at one byte per vertex.
function quantise(points, entries) {
  if (entries === 1) {
    const sum = [0,0,0];
    for (const { rgb } of points) for (let i=0;i<3;i++) sum[i]+=rgb[i];
    const value = sum.map(t => Math.round(t/points.length));
    return [{ points, value }];
  }
  const range = [0,1,2].map(i => {
    const v = points.map(p=>p.rgb[i]);
    return Math.max(...v)-Math.min(...v);
  });
  const k = range.indexOf(Math.max(...range));
  points.sort((a,b)=>a.rgb[k]-b.rgb[k]);
  const mid = points.length >> 1;
  return [...quantise(points.slice(0,mid),entries/2), ...quantise(points.slice(mid),entries/2)];
}

function encode({ id, anchor, columns, points, footprint, bands }) {
  const stride = id === "arena" ? -.83 : .314;
  const shift = id === "arena" ? 12 : 3;
  const byte = t => {
    const q = Math.round(t);
    if (!(q >= 0 && q < 256)) throw Error("Check rim bounds at "+id+" ("+q+")");
    return q;
  };
  const data = Buffer.alloc(points.length*4);
  points.forEach(({ r, across, drop, shade, j }, i) => {
    const d = byte(128 + drop*8 - bands[j]);
    const decoded = (bands[j] + d - 128) * .125;
    data[4*i] = byte(8*(r+shift-decoded*stride));
    data[4*i+1] = byte(128+across*24);
    data[4*i+2] = d;
    data[4*i+3] = shade;
  });
  return {
    revision: rev[id+".glb.gz"], anchor, columns, bands, stride, offset: footprint-shift,
    vertices: data.toString("base64"),
  };
}

const grids = areas.filter(a=>counts[a.id]).map(gather);
const palette = quantise(grids.flatMap(s => s.points),256);
const colours = Buffer.alloc(768);
palette.forEach(({ points, value }, i)=>{
  colours.set(value,i*3);
  for (const point of points) point.shade = i;
});
const rims = Object.fromEntries(grids.map(grid => [grid.id,encode(grid)]));
const value = JSON.stringify({ colours: colours.toString("base64"), rims }) + "\n";
const dest = new URL("../src/lib/sect/causeway-rims.json", import.meta.url);
writeFileSync(process.argv[2] ?? dest,value);
console.log(grids.length,"proxy rims,",value.length,"bytes");
