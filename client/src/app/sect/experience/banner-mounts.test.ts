import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import { BufferAttribute, Group, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { BAR_DROP, BAR_LEAN, FAN_MOUNTS, FAN_SURFACE } from "@/lib/sect/banner-drape";
import { ARENA_HANGS, inHang } from "@/lib/sect/idle";
import { installDuelCourt } from "./arena-inlay";
import { bannerHits, bannerPickBox } from "./banner-pick";
import { IDLE_ON, IDLE_TIME, planIdle } from "./idle";
import { patchMaterial } from "./materials";

it("expands the banner query only in plan and leaves the source and non-banner boxes untouched", () => {
  const box = { id: "hackathon:0", center: ARENA_HANGS[0].hook, size: [2,9,2] as [number,number,number] };
  const broad = bannerPickBox(box);
  expect(broad.center).toBe(box.center);
  expect(broad.size[1]).toBe(box.size[1]);
  expect(broad.size[0]).toBeGreaterThan(3);
  expect(broad.size[2]).toBeGreaterThan(3);
  expect(box.size).toEqual([2,9,2]);
  const other = { ...box, id:"project:1" };
  expect(bannerPickBox(other)).toBe(other);
});

it("recovers every hook and cut length, including the shifted ninth interval and the four decorative panels", () => {
  expect(FAN_MOUNTS.length).toBe(4*40);
  for (const [i,h] of ARENA_HANGS.entries()) {
    const [x,z,y,pitch] = FAN_MOUNTS.subarray(i*4,i*4+4);
    expect(-35+1.53*x+32.2*z).toBeCloseTo(h.hook[0],5);
    expect(120+y).toBeCloseTo(h.hook[1],5);
    expect(-485+1.53*z-32.2*x).toBeCloseTo(h.hook[2],5);
    expect(BAR_DROP+1.3*1.26*(3*pitch+.07)).toBeCloseTo(h.length,5);
  }
});

it("uses the same drape, support and reduced-motion clock on the existing court draw", () => {
  const scene = new Group(), pack = new Group(), bed = new Mesh(), court = new Mesh();
  bed.name = "arenabakedA0detailpavingc0";
  court.name = "duel";
  court.userData.posts = 40;
  for (const attr of ["_stone","_wear"]) {
    court.geometry.setAttribute(attr,new BufferAttribute(new Uint8Array(4),4,true));
  }
  scene.add(bed);
  pack.add(court);
  expect(installDuelCourt(scene,pack)).toBe(true);
  expect(scene.children).toHaveLength(2);
  const mat = court.material;
  if (Array.isArray(mat)) throw Error("Expected one court material");
  const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as WebGLRenderer);
  expect(shader.uniforms.uSectTime).toBe(IDLE_TIME);
  expect(shader.uniforms.uSectSwayOn).toBe(IDLE_ON);
  expect(shader.uniforms.uFanMounts.value).toBe(FAN_MOUNTS);
  expect(shader.uniforms.uDuelLight.value).toBe(0);
  expect(shader.fragmentShader).toContain(FAN_SURFACE);
  expect(shader.fragmentShader).toContain("if(useMap*uFanShadow>.0)");
  const light = readFileSync("public/sect/fx/duel-light.webp");
  const revision = createHash("sha256").update(light).digest("hex").slice(0,12);
  expect(light.length).toBeLessThanOrEqual(267724);
  expect(readFileSync("src/app/sect/experience/finish-maps.ts","utf8")).toContain("duel-light.webp?v="+revision);
});

async function readArena(path: string) {
  const data = gunzipSync(readFileSync(path));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(({ json }) => {
    // Keep the rigid and cloth classification. Omit the atlas in Node.
    json.materials = json.materials.map(({ name, extras }: { name: string; extras?: unknown }) => ({ name, extras }));
    return { name: "testBannerGeometry" };
  });
  const { scene } = await loader.parseAsync(new Uint8Array(data).buffer,"");
  scene.updateMatrixWorld(true);
  return scene;
}

for (const low of [false,true]) {
  const path = "public/sect/full/"+(low ? "low/" : "")+"arena.glb.gz";
  it.skipIf((statSync(path,{throwIfNoEntry:false})?.size ?? 0)<1024)(
    "seats all forty sleeves without disturbing the pick nodes or their brackets in "+path, async () => {
      const scene = await readArena(path);
      const picks = new Map<string,Mesh[]>(), parts: Mesh[] = [];
      scene.traverse(o => {
        if (o.userData.hotspot?.startsWith("hackathon:")) {
          const group: Mesh[] = [];
          o.traverse(m => { if ((m as Mesh).isMesh) group.push(m as Mesh); });
          picks.set(o.userData.hotspot,group);
        }
        const m = o as Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        if (m.material.name==="baked.arena_A0.surface.metal") parts.push(m);
        if (m.material.name!=="baked.arena_A0") return;
        const cloth = new MeshBasicMaterial({name:m.material.name});
        patchMaterial(cloth,{lit:true,exposure:1});
        m.material = cloth;
      });
      expect(picks.size).toBe(36);
      const old = parts.map(m => {
        const p = m.geometry.getAttribute("position");
        const saved = new BufferAttribute(new Float64Array(3*p.count),3);
        for (let i=0; i<p.count; ++i) saved.setXYZ(i,p.getX(i),p.getY(i),p.getZ(i));
        return saved;
      });
      planIdle("arena",scene,picks,new Map());
      const v = new Vector3();
      const sleeves = ARENA_HANGS.map(() => ({ min:Infinity, max:-Infinity }));
      let others = 0;
      parts.forEach((mesh,j) => {
        const p = mesh.geometry.getAttribute("position");
        for (let i=0; i<p.count; ++i) {
          v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
          if (v.y>127.1 && v.y<128.2) {
            const k = ARENA_HANGS.findIndex(h => Math.abs(h.hook[1]-v.y-BAR_DROP)<.052 && inHang(h,v.x,v.y,v.z));
            if (k>=0) {
              const { hook,out } = ARENA_HANGS[k];
              const z = (v.z-hook[2])*out[0]-(v.x-hook[0])*out[1];
              sleeves[k].min = Math.min(sleeves[k].min,z);
              sleeves[k].max = Math.max(sleeves[k].max,z);
              continue;
            }
          }
          if (p.getX(i)!==old[j].getX(i) || p.getY(i)!==old[j].getY(i) || p.getZ(i)!==old[j].getZ(i)) others++;
        }
      });
      expect(others).toBe(0);
      for (const { min,max } of sleeves) {
        expect(min).toBeCloseTo(BAR_LEAN-.0455,2);
        expect(max).toBeCloseTo(BAR_LEAN+.0455,2);
      }
      const slots = new Set<number>();
      let mixed = 0;
      scene.traverse(o => {
        const m = o as Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        const uv = m.geometry.getAttribute("sectBrocade");
        if (!uv) return;
        const sway = m.geometry.getAttribute("sectSway");
        for (let j=0; j<uv.count; ++j) {
          if (uv.getW(j)<.5) continue;
          const slot = sway.getW(j);
          slots.add(slot);
          v.fromBufferAttribute(m.geometry.getAttribute("position"),j).applyMatrix4(m.matrixWorld);
          if (!inHang(ARENA_HANGS[slot],v.x,v.y,v.z)) mixed++;
        }
        const mat = m.material;
        const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
        mat.onBeforeCompile(shader,{} as WebGLRenderer);
        expect(shader.uniforms.uSectTime).toBe(IDLE_TIME);
        expect(shader.uniforms.uSectSwayOn).toBe(IDLE_ON);
        expect(shader.uniforms.uFanMounts.value).toBe(FAN_MOUNTS);
        expect(shader.uniforms.uBrocade.value).toBe(0);
        expect(shader.vertexShader).toContain(FAN_SURFACE);
        expect(shader.fragmentShader).toContain("vec3 eye = normalize(cameraPosition-vSectWorld)");
        expect(shader.fragmentShader).toContain("float flower =");
      });
      expect(slots.size).toBe(40);
      expect(mixed).toBe(0);

      // Lens from frame 526, yaw −37°, pitch −27°. This point on the
      // central tip clears every triangle in the packed rest position.
      const id = "hackathon:0", first = picks.get(id)!;
      const eye = new Vector3(-5.501,134.957,-451.284);
      const target = new Vector3(-8.43047,123.27042,-466.57344);
      const ray = new Raycaster(eye,target.clone().sub(eye).normalize());
      expect(ray.intersectObjects(first,false)).toHaveLength(0);
      const read = (time: number, on = 1) => bannerHits(id,first,ray,time,on);
      expect(read(3.35)[0].point.distanceTo(target)).toBeLessThan(.035);
      expect(read(1.75)).toHaveLength(0);
      expect(read(3.35,0)).toHaveLength(0);
      ray.far = 10;
      expect(read(3.35)).toHaveLength(0);
      ray.far = Infinity;
      ray.ray.direction.set(-8.61233,123.31638,-466.65191).sub(eye).normalize();
      expect(read(1.75,0)[0].point).toEqual(read(39.41,0)[0].point);
      ray.ray.direction.set(...ARENA_HANGS[0].hook).sub(eye).normalize();
      const hook = ray.intersectObjects(first,false)[0].distance;
      expect(read(1.75)[0].distance).toBeCloseTo(hook,4);
      expect(read(3.35)[0].distance).toBeCloseTo(hook,4);
    });
}
