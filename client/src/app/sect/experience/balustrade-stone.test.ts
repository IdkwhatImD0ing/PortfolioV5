import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import {
  type InstancedMesh, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Texture, Vector3, type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { balustradeCell, balustrades, dressedStones } from "@/lib/sect/balustrade-layout";
import { createDetailUniforms } from "./materials";
import { balustradeMaterial } from "./balustrade-finish";
import { balustradePanel, balustradePost } from "./balustrade-profile";
import { addBalustrades } from "./balustrade-stone";
import { castsLiveShadow } from "./live-shadow";
import { planIdle } from "./idle";
import { hasFootgate, retireFootgate } from "./footgate-sites";
import { shrineCuts } from "./peak-shrine-sites";
import { finishBank } from "./reflect/bank";
import { GardenMesh } from "./reflect/garden-mesh";
import { pathSides, walks } from "./reflect/garden-path";
import { planting } from "./reflect/garden-planting";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });

// Decode the genuine quantised vertices and meshopt index layout without
// opening a browser or loading the unrelated baked texture images.
async function pack(path: string) {
  const data = gunzipSync(readFileSync(path));
  const len = data.readUInt32LE(12);
  const json = JSON.parse(data.toString("utf8",20,len+20));
  json.materials = json.materials.map(({ name }: { name: string }) => ({ name }));
  delete json.images;
  delete json.textures;
  data.write(JSON.stringify(json).padEnd(len),20,len);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(new Uint8Array(data).buffer,"")).scene;
}

describe.each([false,true])("open stone rails, detailed=%s", detailed => {
  it("seats the grip and leaves the three openings clear from both sides", () => {
    const a = balustradePost(detailed), b = balustradePanel(detailed);
    for (const g of [a,b]) {
      const p = g.attributes.position;
      expect(g.index!.array.every(i => i<p.count)).toBe(true);
      expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
      expect(g.attributes.stoneCut.count).toBe(p.count);
      const u = new Vector3(), v = new Vector3(), w = new Vector3();
      let min = Infinity;
      for (let i = 0; i < g.index!.count; i+=3) {
        u.fromBufferAttribute(p,g.index!.getX(i));
        v.fromBufferAttribute(p,g.index!.getX(i+1));
        w.fromBufferAttribute(p,g.index!.getX(i+2));
        min = Math.min(min,v.sub(u).cross(w.sub(u)).length());
      }
      expect(min).toBeGreaterThan(1.e-6);
    }
    const m = new Mesh(b);
    for (const s of [-1,1]) {
      const hit = (x: number, h: number) => new Raycaster(new Vector3(x,h,s),new Vector3(0,0,-s))
        .intersectObject(m).length;
      for (const x of [-.69,0,.69]) {
        expect(hit(x,.597)).toBe(0);
        expect(hit(x,.823)).toBeGreaterThan(0);
        expect(hit(x,.36)).toBeGreaterThan(0);
      }
      expect(hit(s*.352,.597)).toBeGreaterThan(0);
    }
    expect((a.index!.count*94 + b.index!.count*92)/3).toBeLessThan(detailed ? 86_000 : 27_000);
  });

  it("casts into the existing map and only samples surface textures on the upper tiers", () => {
    const mat = balustradeMaterial(detailed ? detail : null);
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(castsLiveShadow(mat)).toBe(true);
    expect(shader.vertexShader).toContain("dressStone();");
    expect(shader.vertexShader).toContain("instanceMatrix * sectWp");
    expect(shader.fragmentShader).toContain("stoneLight(vSectWorld)");
    expect(shader.fragmentShader).toContain("vec3 sectGrade(");
    expect(!!shader.uniforms.tVein).toBe(detailed);
    expect(!!shader.uniforms.tPanel).toBe(detailed);
    expect(!!shader.uniforms.tCragShadow).toBe(detailed);
  });

  const dir = "public/sect/full/"+(detailed ? "" : "low/");
  it.skipIf(statSync(dir+"mirror.glb.gz").size<1024)("leaves both lower flights clear of garden soil, chips and plants", async () => {
    const paths = walks(await pack(dir+"mirror.glb.gz"),"mirror");
    const length = Math.hypot(95,185);
    const inside = (u: number, v: number) => paths.inside(
      -95 + (185*u - 95*v)/length, -185 - (95*u + 185*v)/length);
    expect(inside(-1.85,-50.64)).toBe(false);
    expect(inside(47.14,10.06)).toBe(false);
    for (const x of [-2.48,0,2.48]) {
      expect(inside(-5+x,-50.64)).toBe(true);
      expect(inside(47.14,13+x)).toBe(true);
    }
    const border = new GardenMesh(), leaves = new GardenMesh();
    finishBank(pathSides(border,paths,"mirror",!detailed));
    finishBank(planting(border,leaves,paths,"mirror",!detailed));
    for (const mesh of [border,leaves]) {
      const g = finishBank(mesh.build("mirror",{ value:0 },!detailed,() => new MeshBasicMaterial()))!.geometry;
      const { position } = g.attributes;
      let blocked = 0;
      for (const i of g.index!.array) {
        const a = position.getX(i)+95, b = position.getZ(i)+185;
        const u = (185*a-95*b)/length, v = -(95*a+185*b)/length;
        if (Math.abs(u+5) < 2.2 && v < -50.40 && v > -51.48) blocked++;
        if (Math.abs(v-13) < 2.2 && u > 46.9 && u < 47.98) blocked++;
      }
      expect(blocked).toBe(0);
    }
  });

  for (const [id,plan] of Object.entries(balustrades)) {
    const path = dir+id+".glb.gz";
    it.skipIf(statSync(path).size<1024)("fits "+id+" in two batches and leaves no partial edit on cancellation or a bad panel", async () => {
      const root = await pack(path);
      // In loadSet a tiny shrine leaves the tail of two of Mission Hall's
      // cells first. The later portal is adjacent to our cuts at the pond
      // and at Mission Hall. Verify both integrations on the packed data.
      if (id === "mission") {
        const remove = shrineCuts(root,id,rev);
        expect(remove).toBeDefined();
        remove!();
      }
      const cells = plan.cuts.map(([cell]) => (root.getObjectByName(balustradeCell(id,cell)) as Mesh).geometry);
      const indices = cells.map(g => g.index!);
      const initial = indices.map(i => i.array.slice());
      const before = root.children.length;
      const controller = new AbortController();
      await addBalustrades(root,id,rev,null,{
        signal: controller.signal, budgetMs: 0, pause: async () => controller.abort(),
      });
      const target = indices.at(-1)!;
      const pos = 3*plan.cuts.at(-1)![4];
      target.array[pos] ^= 1;
      await addBalustrades(root,id,rev,null);
      target.array[pos] ^= 1;
      expect(root.children.length).toEqual(before);
      expect(cells.every((g,i) => g.index === indices[i])).toBe(true);
      await addBalustrades(root,id,rev,detailed ? detail : null);
      expect(root.children.length).toBe(before+2);
      for (let i = 0; i < cells.length; i++) {
        const [,,,,...spans] = plan.cuts[i];
        const keep = cells[i].index!.array;
        let dst = 0, cut = 0;
        for (let j = 0; j < initial[i].length; j++) {
          if (j === 3*spans[cut]) {
            j = 3*spans[cut+1]-1;
            cut += 2;
          } else if (initial[i][j] !== keep[dst++]) throw Error("Neighbouring geometry changed");
        }
        expect(dst).toBe(keep.length);
      }
      const survey = dressedStones(plan);
      for (const type of ["posts","panels"] as const) {
        const mesh = root.getObjectByName("sect.balustrade."+id+"."+type) as InstancedMesh;
        expect(mesh.count).toBe(survey[type].length);
        expect(mesh.geometry.attributes.stoneAccess.count).toBe(mesh.count);
        const paving = mesh.geometry.attributes.stonePaving;
        expect(paving.count).toBe(mesh.count);
        expect(paving.array.some(x => x>0)).toBe(id !== "gate");
        expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
        expect(mesh.boundingSphere!.radius).toBeGreaterThan(0);
      }
      await addBalustrades(root,id,rev,null);
      expect(root.children.length).toBe(before+2);
      const old = cells.map(g => g.index!.count);
      const idle = planIdle(id,root,new Map(),new Map());
      if (id === "gate") {
        // The cloth shares all eight cells, and comes out of their tail
        // after the terrace swap. Both operations must be able to run.
        expect(idle.sway).toBeGreaterThan(0);
        expect(cells.every((g,i) => g.index!.count < old[i])).toBe(true);
        expect(root.getObjectByName("sect.balustrade.gate.posts")).toBeDefined();
      }
      expect(hasFootgate(id) && retireFootgate(root,id)).toBe(true);
    });
  }
});
