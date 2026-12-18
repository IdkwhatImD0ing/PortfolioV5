import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Ray, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { describe, expect, it } from "vitest";
import geology from "@/lib/sect/causeway-rock-light.json";
import distance from "@/lib/sect/causeway-spire-light.json";
import divide from "@/lib/sect/causeway-divide-light.json";
import headwall from "@/lib/sect/causeway-headwall-light.json";
import hollow from "@/lib/sect/causeway-basin-light.json";
import ravines from "@/lib/sect/causeway-ravines-light.json";
import valley from "@/lib/sect/causeway-outer-light.json";
import east from "@/lib/sect/causeway-cleft-light.json";
import { STONES, crossedStone } from "@/lib/sect/causeway-stones";
import paths from "@/lib/sect/bridge-paths.json";
import measurements from "@/lib/sect/causeway-rims.json";
import { distantCliffs } from "./causeway-rims";
import { addCausewayRocksSliced } from "./causeway-rocks";
import { causewayBudget, causewayPlants } from "./causeway-plants";
import { farCardMeshes } from "./veg-mesh";
import { CROWN_URL } from "./causeway-canopy";
import { landingFootprint } from "./footgate-poses";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json", "utf8"));
const { shelf } = geology;

describe("the wooded shelf below the Cloud Bridge", () => {
  it("matches the two streamed cliffs and skips unrelated groups", async () => {
    expect(shelf.gate).toBe(rev["gate.glb.gz"]);
    expect(shelf.mirror).toBe(rev["mirror.glb.gz"]);
    expect(await addCausewayRocksSliced([new Group()], "mirror", false)).toBeUndefined();
    expect(await addCausewayRocksSliced([new Group()], "gate", true)).toBeUndefined();
    expect(causewayBudget("arena", false)).toBe(0);
  });

  it.each([false, true])("fits the chipped ledges, light bake and growth together on low=%s", async low => {
    const root = new Group(), rock = new Mesh();
    rock.name = low ? "baked.craft.gate.rock" : "bakedcraftgaterock";
    root.add(rock);
    const mesh = (await addCausewayRocksSliced([new Group(), root], "gate", low, null, { now: () => 0 }))!;
    const g = mesh.geometry;
    expect(mesh.material).toBe(rock.material);
    expect(root.children).toHaveLength(2);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
    expect(g.attributes.color.normalized).toBe(true);
    expect(g.index!.array.every(i => i < g.attributes.position.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(low ? 16_000 : 32_000);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThan(39);

    const tree = new MeshBVH(g), ray = new Ray(new Vector3(), new Vector3(0,-1,0));
    let rooted = 0;
    for (const [x, y, coarse, z] of [...shelf.trees, ...shelf.scrub]) {
      ray.origin.set(x, 38.5, z);
      const hit = tree.raycastFirst(ray, DoubleSide);
      if (!hit) continue; // A root on the old grass bench.
      const gap = (low ? coarse : y) - hit.point.y;
      expect(gap).toBeGreaterThan(-.006);
      if (gap < .006) rooted++;
    }
    expect(rooted).toBeGreaterThan(30);

    let tips = 0, roots = 0;
    const generator = causewayPlants(low, () => { roots++; }, () => { tips++; });
    while (!generator.next().done) { /* consume the same plant groups as streaming */ }
    expect(roots).toBeGreaterThan(100);
    expect(tips).toBe(causewayBudget("gate", low));
    expect(tips).toBeLessThan(low ? 1_800 : 5_500);
  });
});

describe("the mirror ascent", () => {
  it.each([false,true])("preserves the stair opening and measured roots, low=%s", async low => {
    const root = new Group(), rock = new Mesh();
    rock.name = "bakedcraftmirrorrock";
    root.add(rock);
    const backdrop = { rev, proxies: new Map<string, Mesh[]>() };
    const slice = { now: () => 0 };
    expect(await addCausewayRocksSliced([root],"mirror",low,null,slice)).toBeUndefined();
    const cliff = (await addCausewayRocksSliced([root],"mirror",low,null,slice,backdrop))!;
    expect(cliff.material).toBe(rock.material);
    const g = cliff.geometry, p = g.getAttribute("position");
    expect(g.index!.count / 3).toBeLessThan(low ? 11_000 : 24_000);
    expect(g.index!.array.every(i => i < p.count)).toBe(true);
    const stations = paths.gate.paths[0].slice(-26).map(([x,y,z]) => new Vector3(.01*x,.01*y,.01*z));
    const v = new Vector3();
    let clearance = Infinity;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p,i);
      for (const station of stations) clearance = Math.min(clearance,station.distanceToSquared(v));
    }
    expect(Math.sqrt(clearance)).toBeGreaterThan(6.9);
    const surface = new MeshBVH(g), ray = new Ray(v,new Vector3(0,-1,0));
    for (const [x,high,coarse,z] of [...headwall.ridge.trees,...headwall.ridge.scrub]) {
      ray.origin.set(x,(low ? coarse : high)+.023,z);
      expect(surface.raycastFirst(ray,DoubleSide,0,.049)).not.toBeNull();
    }
  });

  it("removes roots under both courts without stripping the borders or raised garden beds", () => {
    const scroll = landingFootprint("scroll")!, formation = landingFootprint("formation")!;
    expect(scroll(-130.29,204.6,-1036)).toBe(true);
    expect(scroll(-130.29,205.04,-1036)).toBe(false);
    expect(scroll(-96,204.6,-1032)).toBe(true); // approach
    expect(scroll(-95,204.6,-1023)).toBe(false);
    expect(formation(65,219.6,-1195)).toBe(true);
    expect(formation(65,220.04,-1195)).toBe(false);
    expect(formation(21,219.6,-1160)).toBe(true);
    expect(formation(109,219.6,-1230)).toBe(true);
    expect(formation(9,219.6,-1195)).toBe(false);
  });

  it("leaves the scroll exit open and shares the adjacent cliff treatment", async () => {
    const paved = landingFootprint("scroll")!;
    expect(paved(-87.6,204.6,-1074.8)).toBe(true);
    expect(paved(-95.7,204.6,-1064.2)).toBe(true);
    expect(paved(-91,204.6,-1064.2)).toBe(false);
    expect(paved(-87.6,203,-1074.8)).toBe(false);
    const root=new Group(), cliff=new Mesh();
    cliff.name="bakedcraftscrollrock";
    root.add(cliff);
    const backdrop={rev,proxies:new Map<string,Mesh[]>()};
    const ground=(await addCausewayRocksSliced([root],"scroll",false,null,{now:()=>0},backdrop))!;
    expect(ground.material).toBe(cliff.material);
    const p=ground.geometry.getAttribute("position");
    expect(p.count).toBeLessThan(4300);
    let distance=100;
    for (let i=0;i<p.count;i++) {
      distance=Math.min(distance,Math.abs(150*(p.getX(i)+125)+190*(p.getZ(i)+1045))/Math.hypot(190,150));
    }
    expect(distance).toBeGreaterThan(8);
  });

  it.each(["forge","mirror","library","scroll"])("keeps %s planting inside its shared needle allocation", id => {
    for (const low of [false,true]) {
      let count = 0;
      const grove = causewayPlants(low, () => {}, () => { count++; }, id);
      while (!grove.next().done) { /* same schedule as the streamed plants */ }
      expect(count).toBe(causewayBudget(id,low));
      expect(count).toBeGreaterThan(300);
      expect(count).toBeLessThan(low ? 2000 : 6600);
    }
  });
});

describe("the shrine skyline", () => {
  it("keeps the seven star drums clear of the Mission walk", async () => {
    const court = new Group(), proxies = new Map<string,Mesh[]>();
    const slice={ now:()=>0 };
    expect(await addCausewayRocksSliced([court],"mission",false,null,slice,{ proxies })).toBeUndefined();
    const walk=(await addCausewayRocksSliced([court],"mission",false,null,slice,{ proxies,rev }))!;
    expect(walk.parent).toBe(court);
    const p=walk.geometry.getAttribute("position");
    const len=Math.hypot(115,140);
    let min=1000,max=-1000;
    for (let i=0;i<p.count;i++) {
      const d=(115*(p.getX(i)+150)+140*(p.getZ(i)+625))/len;
      min=Math.min(min,d);
      max=Math.max(max,d);
    }
    expect(min).toBeGreaterThan(37.97);
    expect(max).toBeLessThan(58.32);
    expect(p.count).toBeLessThan(2_300);
    expect(walk.geometry.index!.array.every(i=>i<p.count)).toBe(true);
  });

  it("preserves open space under the suspended island in front of the opposing bank", async () => {
    const root = new Group(), map = new Texture(), leaves = new Group();
    leaves.add(new Mesh(undefined, new MeshBasicMaterial({ name: "trees.cards.backdrop", map })));
    const backdrop = { rev, proxies: new Map<string, Mesh[]>() };
    const skyline = (await addCausewayRocksSliced([root,leaves],"global",false,null,{ now: () => 0 },backdrop))!;
    const cliff = root.getObjectByName("sect.causeway.basin") as Mesh;
    expect(hollow.arena).toBe(rev["arena.glb.gz"]);
    expect(cliff.material).toBe(skyline.material);
    const geometry = cliff.geometry, p = geometry.getAttribute("position");
    expect(p.count).toBe(atob(hollow.light).length);
    expect(p.count).toBeLessThan(10_000);
    expect(geometry.index!.count / 3).toBeLessThan(19_000);
    expect(geometry.index!.array.every(i=>i<p.count)).toBe(true);
    expect(geometry.boundingSphere!.radius).toBeLessThan(201);
    const terrain = new MeshBVH(geometry);
    const ray = new Ray(new Vector3(-35,35,-485),new Vector3(0,-1,0));
    expect(terrain.raycastFirst(ray,DoubleSide,0,70)).toBeNull();
    ray.origin.z = -536;
    ray.origin.y = 88;
    expect(terrain.raycastFirst(ray,DoubleSide,0,73)).not.toBeNull();
    const scarp = root.getObjectByName("sect.causeway.ravines") as Mesh;
    expect(scarp.material).toBe(skyline.material);
    const v = scarp.geometry.getAttribute("position").count;
    expect(v).toBe(atob(ravines.light).length);
    expect(v).toBeLessThan(12_000);
    expect(scarp.geometry.index!.array.every(i=>i<v)).toBe(true);
    const bank = new MeshBVH(scarp.geometry);
    for (const [x,y,z] of STONES) {
      expect(crossedStone(x,y,z)).toBe(true);
      expect(crossedStone(x+1.8,y,z)).toBe(false);
      expect(crossedStone(x,y+.49,z)).toBe(false);
      for (const u of [-.24,.24]) {
        ray.origin.set(x+u,y+.21,z);
        const top = bank.raycastFirst(ray,DoubleSide,0,.22);
        if (top) expect(top.point.y).toBeLessThan(y+.197);
      }
    }
    for (const [x,z,h] of [[184,-567,104],[209,-562,111],[-77,-663,110],[-53,-689,111]]) {
      ray.origin.set(x,142,z);
      expect(bank.raycastFirst(ray,DoubleSide,0,142-h)).not.toBeNull();
    }
    const plants = root.children.at(-1) as Mesh;
    const cleft = root.getObjectByName("sect.causeway.cleft") as Mesh;
    expect(cleft.material).toBe(skyline.material);
    expect(cleft.geometry.getAttribute("position").count).toBe(atob(east.light).length);
    expect(cleft.geometry.index!.count / 3).toBeLessThan(10_000);
    const seam = new MeshBVH(cleft.geometry);
    for (const [y,z,x] of [[131,-50,231.8],[92,-51,230.9],[62,-63.5,229.7],[55,-87,238]]) {
      const gap = seam.raycastFirst(new Ray(new Vector3(0,y,z), new Vector3(1,0,0)), DoubleSide);
      expect(gap?.point.x).toBeLessThan(x);
    }
    expect(plants.geometry.index!.array).toBeInstanceOf(Uint16Array);
    // Upper groves join the same atlas draw. The foreground and ravine
    // canopies retain their original combined vertex budget.
    const count = plants.geometry.getAttribute("position").count;
    expect(count - atob(valley.roots).length/9*8).toBeLessThan(25_000);
    expect(count).toBeLessThan(29_000);
    expect(plants.geometry.index!.array.every(i=>i<count)).toBe(true);
    const ridge = root.getObjectByName("sect.causeway.outer") as Mesh;
    expect(ridge.material).toBe(skyline.material);
    // All outer scarps, including both sides of the final night climb.
    expect(atob(valley.light).length).toBeLessThan(20_500);
    expect(atob(valley.light).length).toBe(ridge.geometry.getAttribute("position").count);
    const fold = new MeshBVH(ridge.geometry);
    for (const [x,z,h] of [
      [292,-1012,151],[361,-839,127],[148,-905,215],[306,-1565,319],[281,-634,195],
      [-364,-1706,369],[122,-945,182],[-111,-1369,279],[-85,-1290,283],[-318,-1249,210],
    ]) {
      ray.origin.set(x,410,z);
      expect(fold.raycastFirst(ray,DoubleSide,0,410-h)).not.toBeNull();
    }
    ray.origin.set(297,190,-958.92);
    expect(fold.raycastFirst(ray,DoubleSide,0,60)).toBeNull();
  });

  it("matches the reduced escarpments to the detailed area's proxy list", () => {
    const root = new Group();
    const proxies = new Map<string, Mesh[]>();
    const { rims } = measurements;
    for (const id of Object.keys(rims)) proxies.set(id, []);
    const queue = distantCliffs(root, { proxies, rev });
    expect([...queue]).toHaveLength(7);
    expect(root.children).toHaveLength(7);
    let faces = 0;
    for (const [id, rim] of Object.entries(rims)) {
      const list = proxies.get(id)!;
      expect(list).toHaveLength(1);
      const [mesh] = list, { geometry } = mesh;
      expect(mesh.userData.proxyOf).toBe(id);
      expect(mesh.parent).toBe(root);
      const p = geometry.getAttribute("position");
      expect(p.array.every(Number.isFinite)).toBe(true);
      expect(p.count).toBe(rim.columns * rim.bands.length);
      expect(geometry.getAttribute("color").count).toBe(p.count);
      expect(geometry.index!.array.every(i => i < p.count)).toBe(true);
      expect(geometry.boundingBox!.max.y).toBeGreaterThan(rim.anchor[1] - 1);
      expect(geometry.boundingBox!.max.y).toBeLessThan(rim.anchor[1] + 6);
      faces += geometry.index!.count / 3;
    }
    expect(faces).toBeLessThan(25_000);
    expect([...distantCliffs(root, { proxies, rev: {} })]).toHaveLength(0);
    expect(root.children).toHaveLength(7);
  });

  it("fingerprints the authored pine profiles", () => {
    const [file, hash] = CROWN_URL.split("?v=");
    const bytes = readFileSync("public" + file);
    expect(hash).toBe(createHash("sha256").update(bytes).digest("hex").slice(0, 12));
    expect(bytes.byteLength).toBeLessThan(100_000);
  });

  it.each([false, true])("uses the backdrop atlas and the measured ledges, low=%s", async low => {
    expect(distance.revision).toBe(rev["backdrop.glb.gz"]);
    expect(divide.revision).toBe(rev["backdrop.glb.gz"]);
    const root = new Group(), trees = new Group(), map = new Texture();
    trees.add(new Mesh(undefined, new MeshBasicMaterial({ name: "trees.cards.backdrop", map })));
    let t = 0, pauses = 0;
    const cliff = (await addCausewayRocksSliced([root, trees], "global", low, null, {
      now: () => t++, budgetMs: 5, pause: async () => { pauses++; },
    }))!;
    expect(pauses).toBeGreaterThan(5);
    expect(root.children).toHaveLength(2);
    const leaves = root.children[1] as Mesh;
    const material = leaves.material as MeshBasicMaterial;
    expect(material.map).toBe(map);
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.uniforms.uCrowns.value).toBe(0);
    expect(shader.vertexShader).toContain("mix(vMapUv,crownUv,uCrowns)");
    const coords = leaves.geometry.getAttribute("crownUv");
    expect(coords.normalized).toBe(true);
    expect(coords.count).toEqual(leaves.geometry.getAttribute("position").count);
    expect(farCardMeshes([root], new Map())).toHaveLength(0);
    let faces = 0, bytes = 0;
    for (const g of [cliff.geometry, leaves.geometry]) {
      expect(g.index!.array).toBeInstanceOf(Uint16Array);
      expect(g.index!.array.every(i => i < g.attributes.position.count)).toBe(true);
      expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(g.attributes.color.count).toEqual(g.attributes.position.count);
      faces += g.index!.count / 3;
      bytes += g.index!.array.byteLength;
      for (const a of Object.values(g.attributes)) bytes += a.array.byteLength;
    }
    expect(faces).toBeLessThan(low ? 78_000 : 137_000);
    expect(bytes).toBeLessThan(low ? 1_490_000 : 2_420_000);
    // The eastern pagoda's terrace must not be pierced by the new summit.
    const p = cliff.geometry.getAttribute("position");
    let crown = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (Math.hypot(p.getX(i) - 234.54, p.getZ(i) + 681.65) < 9) crown = Math.max(crown, p.getY(i));
    }
    expect(crown).toBeGreaterThan(146);
    expect(crown).toBeLessThan(150);
    const tree = new MeshBVH(cliff.geometry);
    const ray = new Ray(new Vector3(), new Vector3(0,-1,0));
    // Four original crowns on a restored floating islet. Their roots
    // should be slightly buried, with small shrubs clear of the rock.
    for (const [x, y, z] of [
      [398.60,189.94,-1012.85], [395.28,189.80,-1005.26],
      [398.07,189.06,-1005.24], [395.72,189.99,-1007.80],
    ]) {
      ray.origin.set(x, y + .66, z);
      expect(tree.raycastFirst(ray, DoubleSide, 0, .66)).not.toBeNull();
    }
    const data = Buffer.from(distance.shrine.roots + divide.shrine.roots, "base64");
    let missing = 0, easternPines = 0;
    for (let i = 0; i < data.length; i += 9) {
      const dy = low ? data[i + 6] - 128 : 0;
      const x = data.readInt16LE(i) / 8;
      const y = (data.readInt16LE(i + 2) + dy) / 8;
      const z = data.readInt16LE(i + 4) / 8;
      if (x > 0 && data[i + 7] >= 128) easternPines++;
      ray.origin.set(x, y + .12, z);
      if (!tree.raycastFirst(ray, DoubleSide, 0, .24)) missing++;
    }
    expect(missing).toBe(0);
    expect(easternPines).toBeGreaterThan(10);
    // A line below the sword crossed two distant strips of turf hanging in
    // space without a base. Each east-facing edge should now sit in a scarp.
    for (const [x,y,z] of [[-602.7,75.7,-745.1],[-425.6,75.6,-661.2],[-464,134,-876]]) {
      ray.origin.set(x,y+86,z);
      expect(tree.raycastFirst(ray,DoubleSide,0,86)).not.toBeNull();
    }
    expect(leaves.geometry.getAttribute("position").count).toBe(data.length / 9 * 8);
  });

  it("cancels without leaving partial scenery attached", async () => {
    const root = new Group(), cancel = new AbortController();
    const mesh = await addCausewayRocksSliced([root], "global", false, null, {
      signal: cancel.signal, budgetMs: 0, pause: async () => { cancel.abort(); },
    });
    expect(mesh).toBeUndefined();
    expect(root.children).toHaveLength(0);
  });
});

describe("the forge suspension span", () => {
  it.each([true,false])("connects both terminals to the slatted walk, low=%s", async low => {
    const root = new Group(), tree = new Mesh();
    tree.name = "bakedcraftforge";
    root.add(tree);
    const proxy = new Map<string, Mesh[]>();
    const slice = { now: () => 0 };
    expect(await addCausewayRocksSliced([root], "forge", low)).toBeUndefined();
    const mesh = (await addCausewayRocksSliced([root],"forge",low,null,slice,{ proxies: proxy, rev }))!;
    expect(mesh.parent).toBe(root);
    expect(mesh.name).toBe("sect.causeway.chain");
    const g = mesh.geometry, p = g.getAttribute("position");
    expect(g.index!.array.every(i => i < p.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(low ? 14_000 : 54_000);
    expect(g.getAttribute("color").count).toBe(p.count);
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(g.boundingBox!.min.y).toBeGreaterThan(94);
    expect(g.boundingBox!.max.y).toBeGreaterThan(122.5);
    expect(g.boundingBox!.max.y).toBeLessThan(124.5);
    if (!low) {
      const metric = g.getAttribute("chainMetric");
      expect(metric.count).toBe(p.count);
      let tread = 0;
      for (let i = 0; i < metric.count; i++) {
        if (metric.getW(i) >> 8 === 2) tread++;
      }
      expect(tread).toBe(323*16);
    }
  });
});
