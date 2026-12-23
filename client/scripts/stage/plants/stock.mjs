// The nursery: builds each kind of plant once, when it is first asked for, and collects where they are set.
import { INSTANCE, writePack } from "../pack-lib.mjs";
import { CHERRIES, cherry, SPRIGS, sprig } from "./blossom.mjs";
import { farOf } from "./far.mjs";
import { FOREST, forestTree, GROVES, grove } from "./forest.mjs";
import { chain } from "./lib.mjs";
import { FANS, fan, pine, TREES } from "./pine.mjs";
import { smallPlants } from "./small.mjs";

const built = new Map();
const once = (key, make) => {
  if (!built.has(key)) built.set(key, make());
  return built.get(key);
};
let small;

/** The meshes of one bough end: needles or blossom, and its twigs. */
function end(kind) {
  return once(`end ${kind}`, () => {
    const f = FANS.find((k) => k.id === kind);
    const e = f ? fan(f, (id) => farOf("needles", id)) : sprig(SPRIGS.find((k) => k.id === kind), farOf);
    return [e.leaves.leaves(), e.wood.wood({ wind: true })];
  });
}
/** A tree's wood and where its bough ends sit. */
function tree(id) {
  return once(`tree ${id}`, () => {
    const p = TREES.find((t) => t.id === id);
    const t = p ? pine(p) : cherry(CHERRIES.find((c) => c.id === id));
    return { wood: t.wood.wood({ slack: /^(hero|cherry-old)/.test(id) ? 0.012 : /^mid/.test(id) ? 0.008 : 0.005 }), fans: t.fans };
  });
}
function plain(id) {
  return once(`plain ${id}`, () => {
    if (FOREST.some((f) => f.id === id)) return forestTree(FOREST.find((f) => f.id === id), farOf).leaves();
    if (GROVES.some((g) => g.id === id)) return grove(GROVES.find((g) => g.id === id), farOf).leaves();
    small ??= smallPlants();
    const s = small[id];
    if (!s) throw new Error(`no plant called ${id}`);
    return s.solid ? s.mesh.wood({ levels: 4 }) : s.mesh.leaves();
  });
}

/** One pack in the making. */
export class Bed {
  meshes = [];
  instances = [];
  #index = new Map();
  #mesh(m) {
    if (!this.#index.has(m)) this.#index.set(m, this.meshes.push(m) - 1);
    return this.#index.get(m);
  }
  put(mesh, matrix, o = {}) {
    // Four millimetres and a twentieth of a degree are enough, and round numbers pack to half the size.
    const at = matrix.map((v, i) => (i % 4 === 3 ? Math.round(v * 256) / 256 : Math.round(v * 1024) / 1024));
    this.instances.push({ mesh: this.#mesh(mesh), flags: INSTANCE.castShadow, ...o, matrix: at, phase: Math.round((o.phase ?? 0) * 8) / 8 });
  }
  /** A tree with everything on it. o: { tint, range, phase, bare (leave out the twigs inside the needles: too far to see) } */
  tree(id, matrix, o = {}) {
    const t = tree(id);
    const [r, g, b] = o.tint ?? [1, 1, 1];
    this.put(t.wood, matrix, { range: o.range });
    for (const f of t.fans) {
      if (o.bare && f.kind === "bare-a") continue;
      const at = chain(matrix, f.matrix);
      const [leaves, twigs] = end(f.kind);
      this.put(leaves, at, { range: o.range, phase: f.phase + (o.phase ?? 0), tint: [f.tint[0] * r, f.tint[1] * g, f.tint[2] * b], ...(f.clear ? { flags: 0 } : {}) });
      if (!o.bare) this.put(twigs, at, { range: o.range, phase: f.phase + (o.phase ?? 0) });
    }
  }
  plant(id, matrix, o = {}) {
    this.put(plain(id), matrix, o);
  }
  write(file) {
    // Neighbours in the list look alike, which packs better: by plant, then by place.
    const order = (i) => Math.round(i.matrix[3] / 24) * 1000 + Math.round(i.matrix[11] / 24);
    this.instances.sort((a, b) => a.mesh - b.mesh || order(a) - order(b));
    return writePack(file, this.meshes, this.instances);
  }
}
export const everything = () => ({ trees: [...TREES, ...CHERRIES], ends: [...FANS, ...SPRIGS], forest: [...FOREST, ...GROVES], small: Object.keys((small ??= smallPlants())) });
export { end, tree, plain };
