// One of each plant on a plain floor high above the clouds, to judge them by themselves in the lab.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildMesh, placement } from "../pack-lib.mjs";
import { LaterBed } from "./beds.mjs";
import { materialId } from "./lib.mjs";
import { Bed, end, everything, plain, tree } from "./stock.mjs";

const LIFT = 300;
export async function show(say) {
  const OUT = "out/plants/show";
  fs.mkdirSync(OUT, { recursive: true });
  const bed = new Bed();
  const floor = { name: "floor", positions: Float32Array.from([-200, 0, -200, 400, 0, -200, 400, 0, 200, -200, 0, 200]), normals: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), materials: materialId("gravel"), indices: Uint32Array.from([0, 2, 1, 0, 3, 2]) };
  bed.put(buildMesh(floor), placement([0, LIFT, 0]));
  const wall = { name: "wall", positions: Float32Array.from([-20, 0, 0, 20, 0, 0, 20, 4, 0, -20, 4, 0]), normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), materials: materialId("ashlar"), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) };
  bed.put(buildMesh(wall), placement([-20, LIFT, 20]));
  const all = everything();
  const where = {};
  let x = 0;
  for (const t of all.trees) {
    x += t.spread + 1.5;
    where[t.id] = x;
    bed.tree(t.id, placement([x, LIFT, 0]));
    x += t.spread + 2 + (t.reach ? 4 : 0);
    const w = tree(t.id);
    say(t.id, w.fans.length, "ends, wood", w.wood.lods.map((l) => l.tris).join(" "));
  }
  all.ends.forEach((k, i) => {
    where[k.id] = i * 2.4;
    for (const m of end(k.id)) bed.put(m, placement([i * 2.4, LIFT + 1.4, 14]));
    say(k.id, end(k.id).map((m) => m.lods.map((l) => l.tris).join(" ")).join(" | "));
  });
  all.forest.forEach((k, i) => {
    where[k.id] = i * 12;
    bed.plant(k.id, placement([i * 12, LIFT, -60]));
    say(k.id, plain(k.id).lods.map((l) => l.tris).join(" "));
  });
  all.small.forEach((id, i) => {
    const onWall = /ivy|hang|wall/.test(id);
    where[id] = onWall ? -36 + (i % 16) * 2.2 : i * 2.2;
    bed.plant(id, placement(onWall ? [where[id], LIFT + (/hang/.test(id) ? 2.6 : 1.5), 20] : [where[id], LIFT, 26]));
  });
  const { MATERIALS } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
  const e = bed.write(`${OUT}/plants.spk`);
  const tex = JSON.parse(fs.readFileSync("public/sect/stage/textures.json", "utf8"));
  const up = (t) => ({ ...t, color: `../../../public/sect/stage/${t.color}`, normal: `../../../public/sect/stage/${t.normal}` });
  fs.writeFileSync(`${OUT}/scene.json`, JSON.stringify({ version: 1, packs: [{ ...e, id: "plants", range: [0, 65535], first: true }], textures: tex.textures.map(up), sizes: tex.sizes, materials: MATERIALS, lamps: [] }));
  say("pack", (e.bytes / 1e6).toFixed(2), "MB,", bed.instances.length, "instances", JSON.stringify(where));
}

/** The kinds of the later stops: near ones along z = 0, far trees along z = -40 (each three times), ivy on a wall at z = 20. */
export async function showLater(say, ids) {
  const OUT = "out/plants3/show";
  fs.mkdirSync(OUT, { recursive: true });
  const bed = new LaterBed();
  const quad = (name, p, n, material) => ({ name, positions: Float32Array.from(p), normals: Float32Array.from([...n, ...n, ...n, ...n]), materials: materialId(material), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) });
  bed.put(buildMesh(quad("floor", [-200, 0, 200, 400, 0, 200, 400, 0, -200, -200, 0, -200], [0, 1, 0], "gravel")), placement([0, LIFT, 0]));
  bed.put(buildMesh(quad("wall", [-20, 0, 0, 120, 0, 0, 120, 12, 0, -20, 12, 0], [0, 0, 1], "cliff")), placement([0, LIFT, 20]));
  const where = {};
  let [x, w, f] = [0, 0, 0];
  for (const id of ids) {
    if (/^(cyp|mid|cliff|cherry|hero|snag)/.test(id) && !/^cyp-/.test(id)) {
      where[id] = x;
      bed.tree(id, placement([x, LIFT, 0]));
      x += 11;
    } else if (/vine|climb|ivy/.test(id)) {
      where[id] = w;
      bed.plant(id, placement([w, LIFT + (/climb/.test(id) ? 3 : 8.5), 20.1]));
      w += 6;
    } else if (/^cyp-|carpet/.test(id)) {
      where[id] = x;
      bed.plant(id, placement([x, LIFT, 0]));
      x += 4;
    } else {
      where[id] = f;
      for (let k = 0; k < 3; k++) bed.plant(id, placement([f + k * 2.2, LIFT, -40], k * 2, 0.3));
      f += 9;
    }
  }
  for (const m of bed.meshes) say(m.name, m.lods.map((l) => l.tris).join(" "));
  const { MATERIALS } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
  const e = bed.write(`${OUT}/plants.spk`);
  const tex = JSON.parse(fs.readFileSync("public/sect/stage/textures.json", "utf8"));
  const up = (t) => ({ ...t, color: `../../../public/sect/stage/${t.color}`, normal: `../../../public/sect/stage/${t.normal}` });
  fs.writeFileSync(`${OUT}/scene.json`, JSON.stringify({ version: 1, packs: [{ ...e, id: "plants", range: [0, 65535], first: true }], textures: tex.textures.map(up), sizes: tex.sizes, materials: MATERIALS, lamps: [] }));
  say("pack", (e.bytes / 1e6).toFixed(2), "MB,", bed.instances.length, "instances", JSON.stringify(where));
}
