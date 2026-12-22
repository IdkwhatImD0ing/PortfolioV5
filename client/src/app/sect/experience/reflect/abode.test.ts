import {
  BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, OneMinusSrcAlphaFactor,
  Raycaster, ShaderLib, Vector3, ZeroFactor,
  type InstancedBufferGeometry, type ShaderMaterial, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { CASCADE_DROP, CASCADE_PROFILE, CASCADE_TIME, SPUR, STRIKE_TIME } from "@/lib/sect/cascade";
import { fallDistance } from "@/lib/sect/waterfall";
import { createWaterfallSheetMaterial, SECT_LOOK_GPU } from "../materials";
import { shadeHollows } from "./abode-face";
import { addGardenSliced } from "./garden";

it("cuts back both sides of a split UV seam only on the surveyed Abode ridge", () => {
  const ground = new MeshBasicMaterial({ name: "baked.abode_A0.detail.ground" });
  const shape = new BufferGeometry();
  const pos = new BufferAttribute(new Int16Array(12), 3, true);
  shape.setAttribute("position", pos);
  const ridge = new Mesh(shape,ground);
  ridge.scale.setScalar(200);
  ridge.position.set(300,285.577087,-1400);
  pos.setXYZ(0,.55,-.3,-.4875);
  for (const i of [1,2]) pos.setXYZ(i,.5875,(214.71-ridge.position.y)/200,-.4875);
  pos.setXYZ(3,.55,-.12,-.45);
  const height = (i:number) => pos.getY(i)*200+ridge.position.y;
  shadeHollows(ridge);
  expect(height(1)).toBeCloseTo(214.71,2);
  pos.setY(0,(230.97-ridge.position.y)/200);
  shadeHollows(ridge);
  expect(height(0)).toBeCloseTo(205,2);
  expect(height(1)).toBeCloseTo(192,2);
  expect(height(2)).toBe(height(1));
  expect(height(3)).toBeCloseTo(261.577087,2);
  shape.dispose();
  ground.dispose();
});

/** Recreate a grazing view of the rock from each side. The extremum
 * of each triangle on a horizontal line lies on one of its edges. */
function opening(g: BufferGeometry, side: number, rise: number, depth: number, range: number) {
  const p = g.attributes.position, indices = g.index!.array;
  const x = new Float64Array(p.count), h = new Float64Array(p.count), d = new Float64Array(p.count);
  const profile = new Float64Array(64).fill(-5);
  for (let i = 0; i < p.count; ++i) {
    const dx = p.getX(i)-214.082, dz = p.getZ(i)+1346.046;
    x[i] = side * (.75939988*dx + .65062418*dz);
    h[i] = p.getY(i)-296.005 - rise*x[i] + 55;
    d[i] = -.65062418*dx + .75939988*dz - depth*x[i];
  }
  for (let i = 0; i < indices.length; i += 3) for (let j = 0; j < 3; ++j) {
    const a = indices[i+j], b = indices[i+(j+1)%3];
    const first = Math.max(0, Math.ceil(Math.min(h[a],h[b])));
    const last = Math.min(profile.length-1, Math.floor(Math.max(h[a],h[b])));
    if (h[b] === h[a]) continue;
    for (let k = first; k <= last; ++k) {
      const t = (k-h[a]) / (h[b]-h[a]);
      const across = x[a] + (x[b]-x[a])*t;
      if (across < 1.91 || across > range) continue;
      profile[k] = Math.max(profile[k], d[a]+t*(d[b]-d[a]));
    }
  }
  return Array.from(profile, v => Math.round(v*100));
}

describe("the Cave Abode plunge pool", () => {
  it.each([false, true])("leaves the door, lettering and jet clear on low=%s", async low => {
    const main = new Group(), sheets = new Group(), crest = new Group();
    crest.name = "abode.waterfall.sheet.pour";
    sheets.add(crest);
    const time = { value: 0.82 };
    await addGardenSliced(main, "abode", time, low, { pause: async () => {} }, [main, sheets]);
    const cliff = main.getObjectByName("sect.abode.ledges") as Mesh<BufferGeometry, MeshBasicMaterial>;
    const g = cliff.geometry;
    if (!low) {
      const left = opening(g,-1,.54,.13,18), right = opening(g,1,.9,.5,16);
      const measured = left.flatMap((t, i) => [t,right[i]]);
      expect(measured).toEqual(Array.from(CASCADE_PROFILE, v => Math.round(v*100)));
    }
    const pos = g.attributes.position;
    for (const attr of Object.values(g.attributes)) {
      expect(attr.count).toBe(pos.count);
      expect(attr.array.every(Number.isFinite)).toBe(true);
    }
    expect(g.index!.array.every(i => i < pos.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(low ? 30000 : 61000);
    let door = -Infinity, lettering = -Infinity, slot = -Infinity;
    for (let i = 0; i < pos.count; ++i) {
      const x = pos.getX(i) - 214.082, h = pos.getY(i) - 296.005, z = pos.getZ(i) + 1346.046;
      const a = x * .75939988 + z * .65062418;
      const o = z * .75939988 - x * .65062418;
      if (Math.hypot(a + 22.89, h + 37) < 3.52) door = Math.max(door, o);
      if (Math.abs(a + 41.88) < 1.94 && Math.abs(h + 16.18) < 8.35)
        lettering = Math.max(lettering, o + .46 * (a + 41.88));
      if (Math.abs(a) < 1.85 && h < -.05 && h > -45) slot = Math.max(slot, o);
    }
    expect(door).toBeLessThan(0);
    expect(lettering).toBeLessThan(4.31);
    expect(slot).toBeLessThan(1.65);
    // The back curtain is intercepted just above the side jets.
    const launch = new Vector3(214.082 + SPUR.across*.75939988 - SPUR.out*.65062418,
      296.005 + SPUR.up, -1346.046 + SPUR.across*.65062418 + SPUR.out*.75939988);
    const ray = new Raycaster(launch.clone().add(new Vector3(0, 2, 0)), new Vector3(0, -1, 0));
    const impact = ray.intersectObject(cliff)[0]?.point;
    expect(impact).toBeDefined();
    expect(impact.distanceTo(launch)).toBeLessThan(.4);
    expect(fallDistance(STRIKE_TIME)).toBeCloseTo(.9 - SPUR.up);
    const mat = cliff.material;
    const shader = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
    mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as WebGLRenderer);
    expect(shader.fragmentShader).toContain("abodeFace(sectTexel");
    expect(shader.fragmentShader.includes("#define CLIFF_SCANS")).toBe(!low);
    const strands = main.getObjectByName("sect.abode.filaments") as Mesh<InstancedBufferGeometry, ShaderMaterial>;
    expect(strands.material.uniforms.uTime).toBe(time);
    expect(strands.material.uniforms.uSectLook).toBe(SECT_LOOK_GPU.uSectLook);
    const geo = strands.geometry;
    const seeds = geo.attributes.packet;
    expect(seeds.count).toBe(geo.instanceCount);
    expect(geo.index!.array.every(i => i < geo.attributes.position.count)).toBe(true);
    expect(geo.boundingSphere!.containsPoint(new Vector3(214.082, 296.905, -1346.046))).toBe(true);
    expect(geo.boundingSphere!.containsPoint(new Vector3(211.075, 249.82, -1342.047))).toBe(true);
    // Even the back of the slowest filament must be submerged before
    // its next release.
    expect(fallDistance(CASCADE_TIME)).toBeCloseTo(CASCADE_DROP);
    let last = Infinity;
    for (let j = 0; j < seeds.count; ++j) {
      const x = seeds.getX(j);
      const span = .036 + .214 * seeds.getZ(j) ** 2;
      if (x < 1.5) last = Math.min(last, 3.87 + 1.04 * seeds.getY(j) - span);
      else if (x < 4.5) {
        const t = 2.16 + .42 * seeds.getY(j) - span;
        const dropped = t*(5.34 + .5*9.81*t);
        expect(dropped).toBeGreaterThan(296.005 + SPUR.up - 249.82);
      }
    }
    expect(last).toBeGreaterThan(CASCADE_TIME);
    // The AO stage uses alpha as wall transmission.
    for (const m of [strands.material, createWaterfallSheetMaterial(time)]) {
      expect(m.uniforms.uCascadeProfile.value).toBe(CASCADE_PROFILE);
      expect(m.vertexShader).toContain("uCascadeProfile[64]");
      expect(m.fragmentShader).toContain("vCascadeLight");
      expect(m.blendSrcAlpha).toBe(ZeroFactor);
      expect(m.blendDstAlpha).toBe(OneMinusSrcAlphaFactor);
    }
  });

  it("retains the original ledges if an export moved a triangle", () => {
    const position = new BufferAttribute(new Float32Array(34163 * 3), 3);
    for (let j = 24233; j < position.count; j++) position.setY(j, 271);
    const index = new BufferAttribute(new Uint16Array(137172).fill(24233, 105312), 1);
    const g = new BufferGeometry().setIndex(index).setAttribute("position", position);
    const mesh = new Mesh(g, new MeshBasicMaterial({ name: "baked.craft.abode.rock" }));
    index.setX(105313, 105);
    shadeHollows(mesh);
    expect(g.drawRange.count).toBe(Infinity);
    index.setX(105313, 24234);
    position.setY(24234, 223);
    shadeHollows(mesh);
    expect(g.drawRange.count).toBe(Infinity);
    position.setY(24234, 271);
    shadeHollows(mesh);
    expect(g.drawRange.count).toBe(105312);
  });
});
