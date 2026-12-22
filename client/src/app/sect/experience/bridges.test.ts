import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Group, type Mesh, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import exposure from "@/lib/sect/causeway-flights.json";
import yubu from "@/lib/sect/causeway-yubu.json";
import { RAIL } from "@/lib/sect/causeway-stairs";
import { addBridgeTrim, addBridgeTrimSliced, bridgeTrim } from "./bridges";
import { createDetailUniforms } from "./materials";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json", "utf8"));
const { frames } = JSON.parse(readFileSync("public/sect/full/camera.json", "utf8")) as { frames: { p: number[] }[] };

describe("the carved stairways", () => {
  it("leaves unrelated packs and stops alone", () => {
    expect(bridgeTrim("gate")).toBeNull();
    expect(bridgeTrim("mirror", "old")).toBeNull();
    expect(bridgeTrim("arena", rev["arena.glb.gz"])).toBeNull();
  });

  it("registers a light stand-in only where a matching proxy is in the backdrop", () => {
    const root = new Group();
    const proxies = new Map<string, Mesh[]>([["gate", []], ["arena", []]]);
    addBridgeTrim(root, "global", rev, proxies);
    const [gate] = proxies.get("gate")!;
    expect(root.children).toEqual([gate]);
    expect(gate.userData.proxyOf).toBe("gate");
    expect(proxies.get("arena")).toEqual([]);
    const full = bridgeTrim("gate", rev["gate.glb.gz"])!;
    expect(gate.geometry.index!.count).toBeLessThan(full.geometry.index!.count / 8);
  });

  it("reserves the detailed carving for close geometry with detail enabled", () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const { material } = bridgeTrim("mirror", paths.mirror.rev, false, detail)!;
    const proxy = bridgeTrim("mirror", paths.mirror.rev, true, detail)!;
    const low = bridgeTrim("mirror", paths.mirror.rev)!;
    expect(material.customProgramCacheKey()).not.toBe(low.material.customProgramCacheKey());
    expect(proxy.material.customProgramCacheKey()).toBe(low.material.customProgramCacheKey());
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.uniforms.tSectDetail).toBe(detail.tSectDetail);
    expect(shader.uniforms.uSectSun).toBe(detail.uSectSun);
    expect(shader.vertexShader).toContain("attribute vec4 railMetric");
    expect(shader.fragmentShader).toContain("railing(outgoingLight)");
    expect(shader.uniforms.tRailCarving).toBeDefined();
    expect(shader.fragmentShader).toContain("varying vec3 vSectWorld");
    expect(shader.fragmentShader).toContain("cross( dFdx( vSectWorld ), dFdy( vSectWorld ) )");
  });

  it("registers the relief tiles under a content-derived URL", () => {
    const bytes = readFileSync("public/sect/fx/causeway-relief.webp");
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    expect(bytes.byteLength).toBeLessThan(65_536);
    expect(readFileSync("src/app/sect/experience/finish-maps.ts", "utf8")).toContain("causeway-relief.webp?v=" + hash);
  });

  it("fits each pair of displaced carvings to its original socket", () => {
    const bytes = readFileSync("public/sect/fx/causeway-flight.webp");
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    expect(bytes.byteLength).toBeLessThan(130_000);
    expect(hash).toBe(yubu.digest);
    expect(readFileSync("src/app/sect/experience/finish-maps.ts", "utf8")).toContain("causeway-flight.webp?v=" + hash);
    const { rows, exposure: lights, cols, bands } = yubu;
    expect(rows).toHaveLength(2);
    expect(lights).toHaveLength(8);
    const size = (cols + 1) * (bands + 1);
    for (const row of rows.concat(lights)) expect(atob(row)).toHaveLength(size);
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const g = bridgeTrim("gate", paths.gate.rev, false, detail)!.geometry;
    const v = g.getAttribute("position"), m = g.getAttribute("railMetric");
    let carved = 0, open = 0;
    for (let i = 0; i < m.count; i++) {
      if (Math.floor(m.getW(i) / 256) !== RAIL.relief) continue;
      // Each half starts at the same diameter, with opposite x winding.
      if (carved % (2 * size) === size) for (let j = 0; j <= cols; j++) {
        const k = i - size + cols - j;
        if (Math.abs(v.getX(i+j)-v.getX(k)) + Math.abs(v.getY(i+j)-v.getY(k)) > .0001) open++;
      }
      carved++;
    }
    expect(carved).toBe(24 * size);
    expect(open).toBe(0);
  });

  it("brings the tread number, lip and shelter data around the entire approach", () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const g = bridgeTrim("gate", paths.gate.rev, false, detail)!.geometry;
    const v = g.getAttribute("position"), m = g.getAttribute("railMetric");
    const sun = atob(exposure.aprons);
    let treads = 0, landings = 0, wings = 0, count = 0;
    const rows = new Set<number>();
    for (let i = 0; i < v.count; i++) {
      if (Math.floor(m.getW(i) / 256) !== RAIL.approach) continue;
      const row = m.getY(i) / 100;
      if (row < 0) {
        expect(m.getW(i) % 256).toBe(sun.charCodeAt(count++));
        if (row < -17) wings++;
        else landings++;
      } else if (m.getZ(i) / 256 < -.2) {
        rows.add(row);
        const h = 40 - .18 * row;
        const z = 46 + .22 * row + Math.floor(row / 24) * 2.2;
        expect(v.getY(i)).toBeCloseTo(h + .016, 4);
        expect(v.getZ(i)).toBeCloseTo(z, 4);
        treads++;
      }
    }
    expect(rows.size).toBe(288);
    expect(treads).toBe(12 * 24 * 2 * 7);
    expect(count).toBe(sun.length);
    expect(landings).toBe(11 * 3 * 17);
    expect(wings).toBe(12 * 2 * 13 * 4);
  });

  it("matches the measured flights to the packed stair cores", () => {
    let flights = 0, steps = 0;
    for (const id of Object.keys(paths) as (keyof typeof paths)[]) {
      const { stairs, revision, walls } = exposure.sections[id];
      expect(revision, "Run node scripts/causeway-flights.mjs after updating bridge paths").toBe(paths[id].rev);
      expect(walls).toHaveLength(paths[id].paths.length + (id === "gate" ? 2 : 0));
      for (const wall of walls) expect(atob(wall).length % 3).toBe(0);
      for (const { rows } of stairs) {
        const data = Buffer.from(rows, "base64");
        expect(data.length % 16).toBe(0);
        expect(data[8]).toBe(0);
        expect(data.at(-8)).toBe(0);
        flights++;
        let turn = 0;
        for (let i = 16; i < data.length; i += 16) {
          const rise = data[i + 8];
          const change = (data.readInt16LE(i + 2) - data.readInt16LE(i - 14)) * 10;
          expect(Math.abs(rise - change)).toBeLessThanOrEqual(11);
          // A triangle diagonal can be within the width tolerance but
          // rotates its neighbouring risers sharply across the walking line.
          const d = Math.hypot(data.readInt16LE(i) - data.readInt16LE(i - 16),
            data.readInt16LE(i + 4) - data.readInt16LE(i - 12)) * .01;
          const angle = (data.readInt16LE(i + 6) - data.readInt16LE(i - 10)) * Math.PI / 18000;
          turn = Math.max(turn, Math.abs(Math.sin(angle)) / d);
          if (rise > 20) steps++;
        }
        expect(turn).toBeLessThan(.1);
      }
    }
    expect(atob(exposure.entrance)).toHaveLength(12 * 24 * 2 * 7);
    expect(flights).toBe(8);
    expect(steps).toBeGreaterThan(1_300);
  });

  it("assembles the same surface in slices and leaves nothing attached on early cancellation", async () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const root = new Group(), stop = new AbortController();
    await addBridgeTrimSliced(root, "gate", rev, new Map(), detail, {
      budgetMs: 0, signal: stop.signal, pause: async () => stop.abort(),
    });
    expect(root.children).toHaveLength(0);
    let yields = 0;
    await addBridgeTrimSliced(root, "gate", rev, new Map(), detail, {
      budgetMs: 0, pause: async () => { yields++; },
    });
    expect(yields).toBeGreaterThan(24);
    expect(root.children).toHaveLength(1);
    const mesh = root.children[0] as Mesh;
    const all = bridgeTrim("gate", paths.gate.rev, false, detail)!.geometry;
    const digest = (a: ArrayBufferLike) => createHash("sha256").update(new Uint8Array(a)).digest("hex");
    for (const name of ["position", "color", "railMetric"]) {
      expect(digest(mesh.geometry.getAttribute(name).array.buffer)).toBe(digest(all.getAttribute(name).array.buffer));
    }
    expect(digest(mesh.geometry.index!.array.buffer)).toBe(digest(all.index!.array.buffer));
  });

  it("keeps the detailed stairs in one indexed mesh per set", () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    let triangles = 0, bytes = 0, least = Infinity;
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (const [id, section] of Object.entries(paths)) {
      const g = bridgeTrim(id, section.rev, false, detail)!.geometry;
      const v = g.getAttribute("position"), metric = g.getAttribute("railMetric");
      expect(metric.count).toBe(v.count);
      expect(metric.array).toBeInstanceOf(Int16Array);
      expect(v.count).toBeLessThan(56_000);
      expect(v.array.every(Number.isFinite)).toBe(true);
      const ix = g.index!.array;
      expect(ix).toBeInstanceOf(Uint16Array);
      expect(ix.every(i => i < v.count)).toBe(true);
      for (let i = 0; i < ix.length; i += 3) {
        a.fromBufferAttribute(v, ix[i]);
        b.fromBufferAttribute(v, ix[i + 1]).sub(a);
        c.fromBufferAttribute(v, ix[i + 2]).sub(a);
        least = Math.min(least, b.cross(c).lengthSq());
      }
      triangles += ix.length / 3;
      bytes += Object.values(g.attributes).reduce((sum, attr) => sum + attr.array.byteLength, ix.byteLength);
    }
    expect(least).toBeGreaterThan(1e-12);
    expect(triangles).toBeLessThan(332_000);
    expect(bytes).toBeLessThan(6_900_000);
  });

  it("holds each Library bearing and the lit railing when viewed across the arena", () => {
    const proxy = bridgeTrim("library", paths.library.rev, true)!;
    const pos = proxy.geometry.getAttribute("position"), colour = proxy.geometry.getAttribute("color");
    expect(proxy.geometry.index!.count/3).toBeLessThan(8_000);
    expect(proxy.geometry.index!.array.every(i => i < pos.count)).toBe(true);
    let lamps = 0;
    for (let i=0;i<pos.count;i++) if (colour.getX(i)>.6) lamps++;
    expect(lamps).toBeGreaterThan(80);
    for (const [x,y,z,angle,w,d,b,height] of paths.library.piers) {
      const c = Math.cos(angle*Math.PI/180), s = Math.sin(angle*Math.PI/180);
      let corners = 0;
      for (let i=0;i<pos.count;i++) {
        if (Math.abs(pos.getY(i)-(y-height)/100)>.0001) continue;
        const u = pos.getX(i)-x/100, v = pos.getZ(i)-z/100;
        const across = Math.abs(c*u+s*v)-b/200;
        const along = Math.abs(c*v-s*u)-d*b/(200*w);
        if (Math.abs(across+along-.22)<.001 &&
          Math.abs(Math.abs(across-along)-.14)<.001) corners++;
      }
      expect(corners).toBe(8);
    }
  });

  it("holds the moonlit Abode shaft colours on Low before the body arrives", () => {
    const { geometry } = bridgeTrim("abode", paths.abode.rev, true)!;
    expect(geometry.hasAttribute("bridgeFace")).toBe(false);
    const { position, color } = geometry.attributes;
    for (const [x,y,z,,,,,height] of paths.abode.piers) {
      let corners = 0;
      for (let i=0;i<position.count;i++) {
        if (Math.abs(position.getY(i)-(y-height)/100)>.0001) continue;
        if (Math.hypot(position.getX(i)-x*.01,position.getZ(i)-z*.01)>7) continue;
        expect(color.getZ(i)).toBeGreaterThan(color.getX(i));
        expect(color.getX(i)).toBeLessThan(.011);
        corners++;
      }
      expect(corners).toBe(8);
    }
  });

  it("keeps the distant viaducts inside the rail batches on the way to the summit", () => {
    let size = 0;
    for (const id of ["library","scroll","abode"] as const) {
      const section = paths[id], mesh = bridgeTrim(id,section.rev,true)!;
      const { index,attributes: { position, color } } = mesh.geometry;
      expect(mesh.material.vertexColors).toBe(true);
      size += index!.count/3;
      expect(index!.array.every(n=>n<position.count)).toBe(true);
      expect(position.array.every(Number.isFinite)).toBe(true);
      for (const [x,y,z,,,,,height] of section.piers) {
        const shades = new Set<number>();
        for (let i=0;i<position.count;i++) {
          const h = y*.01-position.getY(i);
          if (h < 7 || h > height*.01-.08) continue;
          if (Math.hypot(position.getX(i)-x*.01,position.getZ(i)-z*.01)<7) {
            shades.add(color.getY(i));
          }
        }
        expect(shades.size).toBeGreaterThan(8);
      }
    }
    expect(size).toBeLessThan(22_000);
  });

  it("samples the distant stone without uploading the close metric attributes", () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const keys = new Set<string>();
    let count = 0, bytes = 0;
    for (const id of ["library","scroll","abode"] as const) {
      const { geometry:g, material } = bridgeTrim(id,paths[id].rev,true,detail)!;
      keys.add(material.customProgramCacheKey());
      const faces = g.getAttribute("bridgeFace");
      expect(g.hasAttribute("railMetric")).toBe(false);
      expect(faces.count).toBe(g.getAttribute("position").count);
      expect(new Set(faces.array)).toEqual(new Set([0,1,2]));
      const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
      material.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.uniforms.tSectDetail).toBe(detail.tSectDetail);
      expect(shader.fragmentShader).toContain("varying vec3 vSectWorld");
      expect(shader.vertexShader).toContain("vBridgeFace = bridgeFace;");
      count += g.index!.count/3;
      bytes += Object.values(g.attributes).reduce((sum,v)=>sum+v.array.byteLength,g.index!.array.byteLength);
    }
    expect(keys.size).toBe(1);
    expect(count).toBeLessThan(22_000);
    expect(bytes).toBeLessThan(400_000);
  });

  it("keeps the pavilion's railing and post silhouettes through the opening gate", () => {
    for (const id of ["mirror", "forge"] as const) {
      const proxy = bridgeTrim(id, paths[id].rev, true)!;
      const positions = proxy.geometry.attributes.position;
      const [x, y, z] = paths[id].paths.find(path => path.length === 2)![0];
      let top = 0;
      for (let i = 0; i < positions.count; i++) {
        if (Math.hypot(positions.getX(i) - x/100, positions.getZ(i) - z/100) < 1) {
          top = Math.max(top, positions.getY(i) - y/100);
        }
      }
      expect(top).toBeGreaterThan(.35);
      expect(proxy.geometry.index!.count / 3).toBeLessThan(3_500);
    }
  });

  it("tracks the current pack, stays clear of the camera and fits the whole route in a small number of indexed meshes", () => {
    let triangles = 0, bytes = 0, minDistance = Infinity;
    for (const [id, section] of Object.entries(paths)) {
      expect(section.rev, "Re-extract the stairways with node scripts/bridge-paths.mjs").toBe(rev[id + ".glb.gz"]);
      const mesh = bridgeTrim(id, section.rev)!;
      const g = mesh.geometry;
      const vertices = g.getAttribute("position");
      const colour = g.getAttribute("color");
      expect(vertices.count).toBeGreaterThan(0);
      expect(vertices.count).toBe(colour.count);
      expect(colour.normalized).toBe(true);
      expect(g.index?.array).toBeInstanceOf(Uint16Array);
      expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
      expect(vertices.array.every(Number.isFinite)).toBe(true);
      expect(mesh.material.vertexColors && mesh.material.fog).toBe(true);
      expect(mesh.material.customProgramCacheKey()).toContain("grade");
      expect(mesh.material.map).toBeNull();
      triangles += g.index!.count / 3;
      bytes += vertices.array.byteLength + colour.array.byteLength + g.index!.array.byteLength;
      const positions = vertices.array;
      for (const { p: [x, y, z] } of frames) {
        if (z < g.boundingBox!.min.z - 10 || z > g.boundingBox!.max.z + 10) continue;
        for (let i = 0; i < positions.length; i += 3) {
          if (Math.abs(positions[i + 2] - z) > 10) continue;
          minDistance = Math.min(minDistance, Math.hypot(positions[i] - x, positions[i + 1] - y, positions[i + 2] - z));
        }
      }
    }
    expect(minDistance).toBeGreaterThan(6);
    expect(triangles).toBeLessThan(100_000);
    expect(bytes).toBeLessThan(2_000_000);
  });
});
