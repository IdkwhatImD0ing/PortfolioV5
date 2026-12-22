import { Vector3, type BufferAttribute, type InterleavedBufferAttribute, type Mesh, type Raycaster } from "three";
import { BAR_LEAN } from "@/lib/sect/banner-drape";
import { ARENA_HANGS, hotspotHang } from "@/lib/sect/idle";
import type { PickBox } from "@/lib/sect/pick";
import { WIND_PERIOD } from "@/lib/sect/wind";

const saturate = (v: number) => Math.min(1,Math.max(0,v));
// Keep the metadata centre and height for labels and keyboard focus.
// A pressure-loaded side tape can clear the packed horizontal interval.
export function bannerPickBox(box: PickBox): PickBox {
  const hang = hotspotHang(box.id);
  if (!hang) return box;
  const extent = (i: 0 | 2) => Math.max(box.size[i],2*(Math.abs(box.center[i]-hang.hook[i])+1.54));
  return { ...box, size:[extent(0),box.size[1],extent(2)] };
}

function smooth(a: number, b: number, x: number) {
  const t = saturate((x-a)/(b-a));
  return (3-2*t)*t*t;
}

// An off-axis view can put most of the visible tips outside the old
// triangles. Evaluate just the banner behind the pointer. Match fanPoint
// in banner-drape.ts, omitting shading, derivatives and the tangent.
type Attribute = BufferAttribute | InterleavedBufferAttribute;
function pickSurface(uv: Attribute, slot: number, seconds: number, moving: number, picker: Raycaster, out: Float64Array) {
  const { hook:[X,Y,Z], out:[ux,uz], length } = ARENA_HANGS[slot];
  const len = (length/1.3-.42)/1.26;
  const along = -.099504*ux+.995037*uz, across = .099504*uz+.995037*ux;
  const seed = slot*2.39996323+.73, time = seconds*moving;
  const phase0 = seed+time*(1.63+.148*Math.sin(seed*1.37));
  const wind = time-.22-((Z+221)-.1*(X+90))/8.25;
  // Along the ray, only the band crossing the 1.8 m cylinder around
  // the hook can be hit. Include up to .23 m of lift and one full
  // triangle (the largest vertical span in either pack is < .32 m).
  const { origin:o, direction:dir } = picker.ray;
  const horizontal = Math.max(.000001,dir.x*dir.x+dir.z*dir.z);
  const depth = Y-o.y-dir.y*((X-o.x)*dir.x+(Z-o.z)*dir.z)/horizontal;
  const margin = .6+1.8*Math.abs(dir.y)/Math.sqrt(horizontal);
  const { sin, cos } = Math;
  for (let i=0; i<uv.count; i++) {
    const d = uv.getY(i)/4096+.035;
    if (uv.getW(i)<.5 || Math.abs(1.3*(d+.42)-depth)>margin) {
      out[3*i] = NaN;
      continue;
    }
    const x = uv.getX(i)/16384;
    let u: number, n: number, lift = 0;
    if (d<=.001) {
      const h = saturate(1+d/.42);
      u = 1.3*x*(1-.53*(1-smooth(0,.29,h)));
      n = BAR_LEAN*h+.016*h*(1-h);
    } else {
      const tape = Math.abs(x)>.524;
      const drape = tape ? 0 : Math.min(d,len-.01);
      const v = drape/(1.26*len), t = drape/len;
      const gustTime = wind-.84*v;
      const g = gustTime-Math.floor(gustTime/WIND_PERIOD)*WIND_PERIOD;
      const gust = moving*smooth(.1,1,g)*(1-smooth(1,2.7,g));
      const phase = phase0-2.47*v;
      const drive = .71*sin(phase)+.29*sin(1.71*phase-2.17*v+.4);
      const k = v*(.67+.33*v);
      const a = k*((.117+.158*gust)*along+.091*cos(.77*phase+seed));
      const b = k*((.154+.228*gust)*across+(.164+.118*gust)*drive);
      const free = smooth(0,.334,t);
      const turn = free*(.38+.62*smooth(0,.97,t))*(.34*sin(phase+.54)+.239*sin(seed*1.21+1.34*t)+.32*gust*along);
      const bend = free*(-.67-.57*cos(seed+2.32*t)-.49*gust*across);
      const seat = seed*.77+1.22*t+.52*sin(phase-.62*t);
      const roll = free*(.285+.073*cos(phase))*(1-.57*smooth(.76,.995,t));
      const left = turn+bend*x*.0694318442+roll*sin(9.83*x*.0694318442+seat);
      const l = turn+bend*x*.3300094782+roll*sin(9.83*x*.3300094782+seat);
      const r = turn+bend*x*.6699905218+roll*sin(9.83*x*.6699905218+seat);
      const right = turn+bend*x*.9305681558+roll*sin(9.83*x*.9305681558+seat);
      u = a+1.3*x*((cos(left)+cos(right))*.17392742+(cos(l)+cos(r))*.32607258);
      n = b+1.3*x*((sin(left)+sin(right))*.17392742+(sin(l)+sin(r))*.32607258);
      const delta = (u-1.3*x)**2+n*n, span = Math.max(.1,1.3*drape);
      lift = .22*(a*a+b*b)/span+.408*delta/(span+1.71*delta)+.009*free*(.5-x)*(.5-x);
      n += BAR_LEAN;
      if (d>drape) {
        const side = Math.sign(x), point = Math.round(x/.342);
        const length = tape ? .62*len+.02 : .26*len*(1-.14*Math.abs(point));
        const f = Math.min(1,(d-drape)/length);
        const start = tape ? time*2.7+seed+side*1.6 : time*2.13+seed*1.31+point*2.09;
        const spread = tape ? .088*side+.087*along : .106*point+.154*along;
        const breeze = tape ? (.132+.156*gust)*across+.144*drive : (.086+.124*gust)*across+.181*drive;
        for (let j=0; j<3; ++j) {
          const knot = f*(j===0 ? .1127016654 : j===1 ? .5 : .8872983346);
          const w = 1.3*length*f*(j===1 ? .44444444 : .27777778);
          const q = start-(tape ? 3.1 : 2.7)*knot;
          const dx = knot*(spread+(tape ? .068 : .136)*cos(q));
          const dz = knot*(breeze+(tape ? .171+.146*gust : .302+.241*gust)*sin(q));
          u += w*dx;
          n += w*dz;
          lift += w*(1-Math.sqrt(Math.max(0,1-dx*dx-dz*dz)));
        }
      }
    }
    out[3*i] = X+ux*u-uz*n;
    out[3*i+1] = Y-1.3*(d+.42)+lift;
    out[3*i+2] = Z+uz*u+ux*n;
  }
}

// One shared work buffer for synchronous pointer queries. It never goes
// to the GPU and neither the packed attributes nor the BVH are mutated.
let world = new Float64Array(0);
const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3(), nearest = new Vector3();
type Hit = { point: Vector3; distance: number };

export function bannerHits(id: string, meshes: Mesh[], picker: Raycaster, seconds: number, moving: number): Hit[] {
  const rigid = picker.intersectObjects<Mesh>(meshes,false);
  const hang = hotspotHang(id);
  if (!hang) return rigid;
  const slot = ARENA_HANGS.indexOf(hang);
  let distance = Infinity;
  for (const mesh of meshes) {
    const uv = mesh.geometry.getAttribute("sectBrocade"), index = mesh.geometry.index;
    if (!uv || !index || !mesh.layers.test(picker.layers)) continue;
    if (world.length<3*uv.count) world = new Float64Array(3*uv.count);
    pickSurface(uv,slot,seconds,moving,picker,world);
    for (let j=0; j<index.count; j+=3) {
      const i0 = index.getX(j);
      if (!Number.isFinite(world[3*i0])) continue;
      const i1 = index.getX(j+1), i2 = index.getX(j+2);
      if (!Number.isFinite(world[3*i1]) || !Number.isFinite(world[3*i2])) continue;
      a.fromArray(world,3*i0);
      b.fromArray(world,3*i1);
      c.fromArray(world,3*i2);
      if (!picker.ray.intersectTriangle(a,b,c,false,hit)) continue;
      const d = picker.ray.origin.distanceTo(hit);
      if (d>=picker.near && d<=picker.far && d<distance) {
        distance = d;
        nearest.copy(hit);
      }
    }
  }
  // Ignore the superseded cloth triangles only. An exposed pole, hook,
  // foot or bracket behind a fold remains a valid hit.
  const fixed = rigid.find(({ object,face }) => {
    const g = object.geometry;
    return !face || !g.index || !(g.getAttribute("sectBrocade")?.getW(face.a)>.5);
  });
  if (fixed && fixed.distance<=distance) return [fixed];
  return distance<Infinity ? [{ distance,point:nearest.clone() }] : [];
}
