import { Mesh, type Object3D } from "three";
import type { Bed } from "@/lib/sect/causeway-beds";

// The pavilion at the west end of the suspension bridge stands on a
// separate peak, 280 m from the Mission Hall. The complete rounded crown
// is in far.c12. Two disconnected strips of simplified ground hover over
// it, peaking at 186 m in the area and at 187.5 m in its stand-in.
const cuts = {
  mission: { name: "mission.baked.A0.detail.ground.c0", vertices: 15508, indices: 64821,
    start: 1542, end: 1560, hash: 1606235623 },
  global: { name: "proxy.mission.c7", vertices: 24139, indices: 58026,
    start: 15498, end: 15510, hash: 4165335475 },
};

export function mesaCut(
  root: Object3D, id: "mission" | "global", rev?: Readonly<Record<string, string>>,
) {
  // Arena owns the bridge. Remeasure the bearing if either deck changes.
  if (rev?.["backdrop.glb.gz"] !== "b9cf5644c6db8fb6" ||
      rev["mission.glb.gz"] !== "7e7bfa0c6cbd3758" || rev["low/mission.glb.gz"] !== "74ae83d6de26bc5b" ||
      rev["arena.glb.gz"] !== "4e9ebc053dc0e7c1" || rev["low/arena.glb.gz"] !== "fefe0e30782d3e6c" ||
      (typeof window !== "undefined" && /[?&]mesa=0\b/.test(window.location?.search ?? ""))) return;
  const { name, vertices, indices, start, end, hash } = cuts[id];
  const mesh = root.getObjectByName(name.replaceAll(".", "")) ?? root.getObjectByName(name);
  if (!(mesh instanceof Mesh)) return;
  const index = mesh.geometry.index, p = mesh.geometry.attributes.position;
  if (index?.count !== indices || p?.count !== vertices || !p.normalized ||
      !("isInterleavedBufferAttribute" in p) || p.offset !== 0 || p.data.stride !== 4 ||
      !(p.array instanceof Int16Array)) return;
  let h = 0x811c9dc5;
  for (let i = start; i < end; i++) {
    const j = index.array[i];
    h = Math.imul(h ^ j, 0x1000193);
    for (let k = 0; k < 3; k++) h = Math.imul(h ^ p.array[j * 4 + k], 0x1000193);
  }
  if ((h >>> 0) !== hash) return;
  // Do this at installation, after the last yield. Other treatments that
  // share these charts still see their original index offsets.
  return () => {
    index.array.fill(0, start, end);
    index.needsUpdate = true;
  };
}

// Surveyed from the cross-sections at 176, 168, 158 and 138 m. The two
// crests sit behind the lantern. Stagger the rakes below them as the wall
// turns east, ending in the narrow drop below the first bridge plank.
export const MESA: readonly Bed[] = [
  [-371.6,181.7,-447.1,4.8,5.2,17,-111,2.6,2,3],
  [-367.1,185.1,-453.4,5.4,4.1,18,-151,1.6,2,3],
  [-372.2,182.9,-455.5,3.2,3.7,26,-118,2.15,1,4,0.22],
  [-364.9,182.2,-458.6,4.7,4.6,23,170,3.1,2,3,0.43],
  [-359.9,179.2,-460.2,3.9,4.1,28,153,2.45,2,3,0.31],
  [-362.2,180.9,-449.9,3.8,3.2,9,124,0.74,2,2],
  [-371.4,180.1,-437.3,4.3,4.1,9,-78,1.5,2,2],
  [-374.2,180.3,-428.8,5.3,4.6,27,-61,0.6,2,3,0.31],
  [-368.4,178.8,-424.3,3.9,3.1,13,-29,0.8,1,2],
  [-365.6,175.8,-420.2,5.3,4.4,31,-31,2.35,2,5,0.43],
  [-358.2,177.4,-419.2,4.3,3.3,22,14,1.65,2,3,0.31],
  [-353.5,175.4,-419.4,3.9,4.4,18,-11,2.45,2,3,0.54],
  [-345.3,173.7,-423.5,5.4,3.9,23,42,-0.1,2,3,0.22],
  [-339.8,175.3,-428.9,3.4,4.6,22,76,-1.9,2,3,0.43],
  [-336.7,174.4,-434.4,4.2,3.4,21,68,-2.65,1,3,0.22],
  [-336.5,176.7,-441.6,5.3,4.5,29,93,1.8,2,4,0.43],
  [-337.3,177.2,-449.3,4.2,4.8,23,113,1.15,2,3,0.54],
  [-342.8,175.7,-454.3,3.7,4.4,26,156,2.6,2,3,0.54],
  [-348.7,177.1,-457.6,4.3,4.8,31,155,3.5,2,5,0.13],
  [-353.9,178.7,-459.5,4.1,4.4,24,182,1.4,2,4,0.31],

  // The two weak seams dip into longer exposed columns to the north.
  [-377.1,167.4,-453.7,3.1,4.9,16,-99,-0.25,1,3,0.54],
  [-371.5,170.6,-461.1,3.8,3.1,26,-142,-0.85,2,3,0.22],
  [-367.2,159.4,-465.7,4.8,3.7,22,-159,-2.85,1,4,0.43],
  [-360.1,171.1,-464.1,3.8,3.1,28,174,-0.7,1,3,0.22],
  [-355.7,163.4,-465.8,5.8,4.9,41,158,-1.45,2,5,0.54],
  [-348.3,156.1,-465.9,5.5,4.3,46,164,1.2,2,5],
  [-345.8,168.9,-460.3,5.1,4.2,35,125,4.7,2,4,0.54],
  [-338.2,161.6,-456.5,5.1,4.4,34,96,-0.2,2,4,0.22],
  [-333.7,167.7,-448.8,3.1,3.5,28,122,-0.95,1,3,0.43],
  [-333.4,161.8,-439.3,4.2,3.2,23,83,-0.25,1,3,0.22],
  [-340.1,164.3,-423.7,4.6,4.9,26,42,-1.15,2,4,0.54],
  [-349.4,166.5,-416.9,4.5,3.2,26,17,-1.95,1,3,0.22],
  [-359.7,164.3,-415.8,3.6,2.9,32,-16,1.3,1,4,0.31],
  [-371.1,165.7,-420.9,5.4,3.7,31,-34,2.6,2,4,0.22],
];

type Bedrock = { position: Float32Array; color: Uint8Array; index: Uint16Array };

// Low omits the full scan. Use its broad joints once at the existing
// vertices, on the two projections used by bedding() on the High cliff.
function weather(rock: Bedrock, color: Uint8Array, grain: string) {
  const field = atob(grain);
  const value = (u: number, v: number) =>
    field.charCodeAt((Math.floor(u*16)&15) + 16*(Math.floor(v*16)&15)) - 128;
  for (let i=0; i<rock.position.length; i+=3) {
    const x = rock.position[i], y = rock.position[i+1], z = rock.position[i+2];
    const layer = value((.87*x-.49*z)*.036,(y+.053*x-.019*z)*-.135);
    const split = value(.112*x+.049*z,-.019*y);
    const shade = Math.max(.46,Math.min(1.52,1+(1.61*layer+split)/105));
    color[i] *= shade*(1+.0021*layer);
    color[i+1] *= shade;
    color[i+2] *= shade*(1-.0017*layer);
  }
}

/** Close the 2.4 m gap under the east corners. Coordinates run along and
 * across the measured deck. The projecting stone tongue bears the end of
 * the bridge at 178.44 m, between the two 1.6 m offsets of the parapet. */
export function seatLanding(rock: Bedrock, grain?: string): Bedrock {
  const outline = [
    [-6.04,-5.55], [6.02,-5.55], [6.02,-1.59], [6.68,-1.28],
    [6.68,1.28], [6.02,1.59], [6.02,5.55], [-6.04,5.55],
  ];
  const rings = [
    [178.642,.99,.9], [178.536,1,.78], [178.39,1,.55],
    [178.31,.97,.34], [178.22,1.02,.89], [177.08,1.04,.63],
    [176.98,1.01,.42], [176.83,1.06,.81], [173.12,1.12,.5],
  ];
  const n = outline.length, start = rock.color.length / 3, end = start + n * rings.length + 1;
  const position = new Float32Array(3 * (end + 1));
  const color = new Uint8Array(position.length);
  const index = new Uint16Array(rock.index.length + 6 * n * rings.length);
  position.set(rock.position);
  color.set(rock.color);
  if (grain && (typeof window === "undefined" || !/[?&]mesaGrain=0\b/.test(window.location?.search ?? ""))) {
    weather(rock,color,grain);
  }
  index.set(rock.index);
  let v = start, i = rock.index.length;
  function point(d: number, h: number, u: number, value: number) {
    position[3*v] = -348.097 + .95437658*d - .29860567*u;
    position[3*v+1] = h;
    position[3*v+2] = -435.49 + .29860567*d + .95437658*u;
    color[3*v] = 111*value;
    color[3*v+1] = 106*value;
    color[3*v+2] = 98*value;
    v++;
  }
  point(0,178.656,0,1);
  for (let j = 0; j < rings.length; j++) {
    const [y, scale, value] = rings[j];
    for (let k = 0; k < n; k++) {
      const [d, u] = outline[k];
      const a = v, b = k + 1 === n ? a - n + 1 : a + 1;
      const drop = Math.abs(u) < 1.6 ? Math.max(0,(y - 177.10) * .11) : 0;
      point(d*scale,y-drop,u*scale,value);
      if (!j) {
        index[i++] = start; index[i++] = b; index[i++] = a;
      } else {
        index[i++] = a-n; index[i++] = b-n; index[i++] = b;
        index[i++] = a-n; index[i++] = b; index[i++] = a;
      }
      if (j === rings.length - 1) {
        index[i++] = end; index[i++] = a; index[i++] = b;
      }
    }
  }
  point(0,173.12,0,.32);
  return { position, color, index };
}
