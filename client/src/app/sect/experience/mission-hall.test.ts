import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import {
  Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Texture, Vector3, type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it, vi } from "vitest";
import { WorkerBitmapLoader } from "./bitmap-decode";
import { disposeFinishMaps, finishScan } from "./finish-maps";
import { joineryFixture } from "./joinery.fixture";
import { liveClassOfMaterial, patchMaterial, setMaterialLive } from "./materials";
import { installRegistry, REGISTRY_URL } from "./mission-hall";
import type { HotspotEntry } from "./prepare";

async function registry() {
  const [path, rev] = REGISTRY_URL.split("?v=");
  const bytes = readFileSync("public" + path);
  expect(createHash("sha256").update(bytes).digest("hex").slice(0,12)).toBe(rev);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(new Uint8Array(gunzipSync(bytes)).buffer, "")).scene;
}

const extra: HotspotEntry = {
  id:"mission", label:"Mission Hall", center:[0,0,0], size:[0,0,0], uniform:{value:0},
};
const c = 140 / Math.hypot(140,115), s = 115 / Math.hypot(140,115);

it("requests one versioned jade chart, decodes it as linear data and releases it", () => {
  vi.stubGlobal("window", {});
  vi.stubGlobal("createImageBitmap", vi.fn());
  const loads = vi.spyOn(WorkerBitmapLoader.prototype,"load").mockImplementation(() => {});
  try {
    const { tFinishScan, uFinishScan } = finishScan("mission");
    expect(uFinishScan.value).toBe(0);
    expect(tFinishScan.value!.flipY).toBe(false);
    expect(tFinishScan.value!.colorSpace).toBe("");
    expect(finishScan("mission").tFinishScan).toBe(tFinishScan);
    expect(loads).toHaveBeenCalledTimes(1);
    const file = "/sect/fx/mission-jade.webp";
    const bytes = readFileSync("public"+file);
    const rev = createHash("sha256").update(bytes).digest("hex").slice(0,12);
    expect(loads.mock.calls[0][0]).toBe(file+"?v="+rev);
    expect(bytes.toString("ascii",8,16)).toBe("WEBPVP8 ");
    const shape = { width:bytes.readUInt16LE(26)&0x3fff, height:bytes.readUInt16LE(28)&0x3fff };
    expect(shape).toEqual({ width:4*448, height:2*208 });
    loads.mock.calls[0][1]?.(shape as ImageBitmap);
    expect(uFinishScan.value).toBe(1);
    disposeFinishMaps();
    expect(tFinishScan.value).toBeNull();
    expect(uFinishScan.value).toBe(0);
  } finally {
    disposeFinishMaps();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

describe.each(["","low/"])("Mission Hall %s", tier => {
  it.skipIf(statSync("public/sect/full/"+tier+"mission.glb.gz").size<1024)(
    "fits the seven real targets without covering a name or date", async () => {
      const { root, parts } = await joineryFixture(tier,"mission",(_name,_count,node) =>
        node==="hotspot.mission" || node.startsWith("hotspot.role:"));
      const targets = new Map<string,Mesh[]>();
      for(const {mesh} of parts) {
        const id = mesh.userData.hotspot;
        const pieces = targets.get(id) ?? [];
        pieces.push(mesh);
        targets.set(id,pieces);
        mesh.name = "hotspot"+id.replace(":","")+"_"+pieces.length;
      }
      const pack = await registry(), catalog = new Map([["mission",extra]]);
      const parent = root.children.length;
      const cuts = pack.getObjectByName("registry")!.userData.cuts;
      cuts[2].hash ^= 1;
      expect(installRegistry(root,pack,targets,catalog,{value:0})).toBe(false);
      expect(root.children.length).toBe(parent);
      expect(parts.every(({mesh,before})=>mesh.visible && mesh.geometry.index!.count===before.length)).toBe(true);
      cuts[2].hash ^= 1;
      expect(installRegistry(root,pack,targets,catalog,{value:0})).toBe(true);
      expect(root.children.length).toBe(parent+3);
      expect(installRegistry(root,pack,targets,catalog,{value:0})).toBe(false);
      const screen = root.getObjectByName("mission.accounts") as Mesh;
      expect(targets.get("mission")).not.toContain(screen);
      expect(targets.get("mission")).toContain(root.getObjectByName("mission.archive"));
      expect(targets.get("mission")).toContain(root.getObjectByName("mission.registry"));
      const p = screen.geometry.attributes.position;
      expect(p.count).toBeLessThan(65536);
      expect(screen.geometry.index!.array.every(i => i < p.count)).toBe(true);
      root.updateMatrixWorld(true);
      // The board ends at |x|=11.9, the columns start at |x|=12.08.
      // Check the jamb itself at both rows and between the crossbeams.
      for(const x of [-12.01,12.01]) {
        for(const z of [1.863,3.44,5.12,6.49]) {
          const origin = new Vector3(-150+x*c+31.1*s,140+z,-625-x*s+31.1*c);
          const ray = new Raycaster(origin,new Vector3(-s,0,-c),0,2);
          expect(ray.intersectObject(screen).length).toBeGreaterThan(0);
        }
      }
      const v = new Vector3();
      const { frames } = JSON.parse(readFileSync("public/sect/full/camera.json","utf8"));
      const front = Array.from({length:p.count},(_,i) => {
        v.fromBufferAttribute(p,i).applyMatrix4(screen.matrixWorld);
        return { x: (v.x+150)*c-(v.z+625)*s, y: (v.x+150)*s+(v.z+625)*c, z:v.y-140 };
      }).filter(v=>v.y>30.374);
      for(let i=0;i<7;i++) {
        const role = "role:"+i;
        const planar = (i<4 ? i-1.5 : i-5)*5.8, up = i<4 ? 5.75 : 2.84;
        const pieces = parts.filter(({mesh})=>mesh.userData.hotspot===role);
        expect(targets.get(role)).toHaveLength(3);
        for (const {mesh,before} of pieces) {
          expect(targets.get(role)).toContain(mesh);
          expect(mesh.geometry.index!.array.every((n,j)=>n===before[j])).toBe(true);
        }
        const bay = front.filter(({x,z})=>Math.abs(x-planar)<2.8 && Math.abs(z-up)<1.3);
        expect(bay.some(({y})=>y>30.53)).toBe(true);
        expect(bay.some(({x,z})=>Math.abs(x-planar)<2.16 && Math.abs(z-up)<.71)).toBe(false);
        // Orthographic clearance alone can miss a projecting clip. Cast
        // from the approach, the hold and the rising camera at both rows.
        for(const frame of [597,619,626]) {
          const origin = new Vector3().fromArray(frames[frame-1].p);
          for(const [x,h] of [[planar-2.15,.44],[planar,.2],[planar+2.15,.44],[planar,-.45]]) {
            const aim = new Vector3(-150+x*c+30.37*s,140+up+h,-625-x*s+30.37*c);
            const ray = new Raycaster(origin,aim.sub(origin).normalize());
            const hit = ray.intersectObjects([screen,...targets.get(role)!])[0];
            expect(hit?.object.userData.hotspot).toBe(role);
          }
        }
      }
    },
  );
});

describe.each([false,true])("jade shader with live lighting %s", live => {
  it.each(["", ".surface.metal", ".glow.rune_gold"])(
    "uses one chart alongside the original wave and highlight on %s", suffix => {
      const mat = new MeshBasicMaterial({ name:"baked.mission_A0"+suffix, map:new Texture() });
      mat.userData = { baked:true, sectSurface:suffix===".surface.metal" ? "metal" : undefined };
      const highlight = { value:0 };
      patchMaterial(mat,{ lit:true, exposure:2.2974, subject:"role:4", registry:true, highlight });
      if(live) setMaterialLive(mat,{atlas:"mission_A0",cls:liveClassOfMaterial(mat)});
      const shader = { ...ShaderLib.basic, uniforms:{} } as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.uniforms.tFinishScan).toBe(finishScan("mission").tFinishScan);
      expect(shader.uniforms.uSectHighlight).toBe(highlight);
      expect(shader.fragmentShader).toContain("hangingJade(outgoingLight,vSectWorld,");
      expect(shader.fragmentShader.match(/texture2D\(tFinishScan,/g)).toHaveLength(1);
      const names = [...shader.fragmentShader.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+(\w+)\s*;/g)].map(m=>m[1]);
      expect(names.length).toBe(new Set(names).size);
      expect(names.length+1).toBeLessThanOrEqual(16); // incl. Three's atlas sampler
      for(const name of names) expect(shader.uniforms[name]).toBeDefined();
    },
  );
});

it.each(["", "?registry=0", "?jade=0"])(
  "keeps Low free of chart samplers and the original ink available under %s", async search => {
    vi.stubGlobal("window", { location:{search} });
    vi.resetModules();
    try {
      const { carvedSurface } = await import("./carving-light");
      const source = carvedSurface("role:3","baked.mission_A0")!.glsl;
      expect(source).not.toContain("sampler");
      expect(source.includes("vec3 leaf")).toBe(!search);
      expect(source.includes("float panel")).toBe(!!search);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  },
);
