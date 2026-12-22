import { type BufferGeometry, Mesh, type Object3D } from "three";
import { cutJoinery } from "./joinery-cuts";

/** Four distant roofs in sect/life.py SHRINES survive in the web set
 * as a handful of unconnected triangles. The pairs of original lantern
 * hooks give their accurate location, height and yaw. The pose at the
 * summit of a hill generally differs from the centre of that hill. */
export const PEAK_SHRINES = [
  { name:"forge", x:234.037, y:153.8155, z:-680.235, yaw:-.340672,
    sides:8, tiers:3, green:false, tall:true, depth:12.2 },
  { name:"arena", x:-214.514, y:183.1005, z:-907.65, yaw:.438698,
    sides:8, tiers:5, green:true, tall:false, depth:3.49 },
  { name:"mission", x:-263.883, y:165.88, z:-776.645, yaw:-.12021,
    sides:8, tiers:2, green:false, tall:false, depth:1.81 },
  { name:"library", x:293.702, y:145.8015, z:-953.913, yaw:-.582437,
    sides:6, tiers:3, green:true, tall:false, depth:2.36 },
] as const;
export type Peak = typeof PEAK_SHRINES[number];

type Span = [vertices:number, indices:number, start:number, end:number, fingerprint:number];
const spans: Record<string, Span[]> = {
  // The high and low sets have the same topology at these sites. Only
  // the shrine and lantern charts are cut. Both versions of the terrain
  // and the rest of the distant scenery keep their original charts.
  global: [
    [21694,54837,36351,36519,2437504042],
    [11525,46143,45849,46143,403531008],
    [14256,57516,57318,57462,2690919768],
    [12843,55056,54888,55056,2765498354],
  ],
  library: [
    [21024,58695,58530,58695,2782270751],
    [116,168,0,168,3974350250],
    [14479,33624,33522,33528,57878496],
    [15028,37428,37242,37428,1710146615],
    [33320,64719,63819,64719,1971661967],
    [25775,74394,18588,18708,4007478456],
    [5871,14877,10674,10719,3648052238],
    [14992,37611,37425,37611,3763352386],
  ],
  mission: [
    [17892,41646,41505,41646,121621209],
    [118,240,156,240,2464243881],
    [27413,71637,71184,71187,1196905878],
    [13559,43596,43410,43596,2839082771],
    [20964,50433,49983,50433,2035853354],
  ],
  scroll: [
    [37826,110334,0,3648,3257869920],
    [264,708,0,636,1682089377],
    [6288,18600,0,2208,61280646],
    [23746,71469,0,216,2380737306],
    [18600,54579,52791,54579,2549298404],
    [24655,55230,54780,55230,872231985],
  ],
};

const editions: [file:string,revision:string][] = [
  ["backdrop","b9cf5644c6db8fb6"],
  ["library","e0867579eda9dd80"],["low/library","cfac6934441f2af7"],
  ["mission","7e7bfa0c6cbd3758"],["low/mission","74ae83d6de26bc5b"],
  ["scroll","279985d06dd3f666"],["low/scroll","a6cf8e1b441001d6"],
];

function valid(g: BufferGeometry, [,,start,end,key]: Span) {
  const p = g.attributes.position;
  if (!("isInterleavedBufferAttribute" in p) || p.offset || p.data.stride!==4 ||
      !p.normalized || !(p.array instanceof Int16Array)) return false;
  const ix = g.index!.array;
  let h = 0x811c9dc5;
  for (let i=start; i<end; i++) {
    const j = ix[i];
    h = Math.imul(h^j,0x1000193);
    h = Math.imul(h^p.array[4*j],0x1000193);
    h = Math.imul(h^p.array[4*j+1],0x1000193);
    h = Math.imul(h^p.array[4*j+2],0x1000193);
  }
  return (h>>>0)===key;
}

/** Validate the backdrop and all its streamed counterparts as one
 * edition. Then validate the actual indices of this set. Run before the
 * idle carve, while the indices are still in export order. */
export function shrineCuts(root: Object3D, id: string, rev?: Readonly<Record<string,string>>) {
  const source = spans[id];
  if (!source || !rev || !editions.every(([f,k])=>rev[f+".glb.gz"]===k)) return;
  const pending = new Map<Span, BufferGeometry>();
  root.traverse(o=>{
    if (!(o instanceof Mesh)) return;
    const g: BufferGeometry = o.geometry;
    const n = g.attributes.position?.count;
    const span = source.find(([v,i])=>n===v && g.index?.count===i);
    if (span && valid(g,span)) pending.set(span,g);
  });
  if (pending.size!==source.length) return;
  return ()=>{
    for (const [[,,start,end],g] of pending) {
      cutJoinery(g,start,end);
    }
  };
}
