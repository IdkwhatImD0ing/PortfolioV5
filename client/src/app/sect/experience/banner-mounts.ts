import { Matrix4, Vector3, type Mesh, type Object3D } from "three";
import { BAR_DROP, BAR_LEAN } from "@/lib/sect/banner-drape";
import { BANNER_HANGS, inHang, hotspotHang, type BannerHang } from "@/lib/sect/idle";

/**
 * The packed Wave deformed the gold rod along with the silk. In several
 * standards a 91 mm knob became more than 400 mm deep. The axial and
 * vertical coordinates survived. Centre its two halves on the bar passing
 * through the sleeve, keeping the baked UVs, pole, brackets and hook.
 */
function* fitBar(m: Mesh, hangs: readonly BannerHang[]) {
  const p = m.geometry.getAttribute("position");
  if (!p || Array.isArray(m.material) || m.material.name !== "baked.arena_A0.surface.metal") return;
  const local = new Matrix4().copy(m.matrixWorld).invert();
  const v = new Vector3();
  const rods = hangs.map(h => ({ h, lo: Infinity, hi: -Infinity, seats: [] as number[] }));
  // The four merged fittings share large buffers with the architecture.
  // On the translated, uniformly scaled packs most vertices can be
  // rejected from just their quantised height.
  const y0 = Math.min(...hangs.map(h => h.hook[1]))-BAR_DROP-.048;
  const y1 = Math.max(...hangs.map(h => h.hook[1]))-BAR_DROP+.048;
  const a = m.matrixWorld.elements;
  for (let i=0; i<p.count; ++i) {
    if ((i&2047)===2047) yield;
    if (a[1]===0 && a[9]===0) {
      const y = a[5]*p.getY(i)+a[13];
      if (y<y0 || y>y1) continue;
    }
    v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
    for (const r of rods) {
      const { hook, out } = r.h;
      if (Math.abs(hook[1]-v.y-BAR_DROP)>.048 || !inHang(r.h,v.x,v.y,v.z)) continue;
      const x = v.x-hook[0], z = v.z-hook[2];
      if (Math.abs(x*out[0]+z*out[1]) < .791) continue;
      const n = z*out[0]-x*out[1];
      r.lo = Math.min(r.lo,n);
      r.hi = Math.max(r.hi,n);
      r.seats.push(i);
      break;
    }
  }
  let changed = false;
  for (const rod of rods) {
    if (rod.hi-rod.lo<.079) continue;
    const { hook, out, width } = rod.h;
    for (const i of rod.seats) {
      v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
      const n = (v.z-hook[2])*out[0]-(v.x-hook[0])*out[1];
      const offset = BAR_LEAN + .07*width*((n-rod.lo)/(rod.hi-rod.lo)-.5) - n;
      v.x -= out[1]*offset;
      v.z += out[0]*offset;
      v.applyMatrix4(local);
      p.setXYZ(i,v.x,v.y,v.z);
    }
    changed = true;
  }
  if (changed) p.needsUpdate = true;
}

export function* fitBannerBars(root: Object3D | null, picks: Map<string, Mesh[]>) {
  const done = new Set<Mesh>();
  for (const [id, group] of picks) {
    const hang = hotspotHang(id);
    if (!hang) continue;
    for (const mesh of group) {
      yield* fitBar(mesh,[hang]);
      done.add(mesh);
    }
    yield;
  }
  const merged: Mesh[] = [];
  root?.traverse(o => {
    const m = o as Mesh;
    if (m.isMesh && !done.has(m) && !Array.isArray(m.material) &&
        m.material.name==="baked.arena_A0.surface.metal") merged.push(m);
  });
  for (const mesh of merged) yield* fitBar(mesh,BANNER_HANGS.arena);
}
