import { MESH } from "../geo/layout";
import { moverId, MOVERS } from "./movers";

/**
 * What some meshes join when their pack comes up, by their names in it: a mover they were not built with, or the chains
 * that shiver (wgsl/answers.ts). Said here and not in the packs, so that no file has to be made and sent again for it.
 */
export const JOINS: readonly { pack: string; mesh: RegExp; mover?: string; hang?: string; chain?: true }[] = [
  { pack: "mission-site", mesh: /^bell\.log$/, mover: "mission-log" },
  { pack: "arena-sword", mesh: /^arena\.link\d$/, chain: true },
  { pack: "gate-monuments", mesh: /^chain$/, chain: true },
  // One shape hangs in several places: each takes the mover whose hook it hangs on, of those whose names begin so.
  { pack: "gate-paifang", mesh: /^lantern\./, hang: "gate-lantern-" },
  { pack: "gate-court", mesh: /^foot\.lantern/, hang: "gate-lantern-" },
];

/** The mover whose hook is within half a metre of p. */
function hookAt(names: string, p: readonly number[]): string | undefined {
  return MOVERS.find((m) => m.hang && m.name.startsWith(names) && Math.hypot(...m.hang.at.map((v, k) => v - p[k])) < 0.5)?.name;
}

/** Words of a mesh and of an instance on the card (geo/layout.ts). */
const [MESH_WORDS, INSTANCE_WORDS] = [44, 20];

/** Writes it into a pack's records just before they go to the card. `first`: where its meshes lie there. */
export function joinUp(id: string, names: readonly string[], pack: { meshes: Uint8Array<ArrayBuffer>; instances: Uint8Array<ArrayBuffer> }, first: number): void {
  const joins = JOINS.filter((j) => j.pack === id);
  if (!joins.length) return;
  const meshes = new Uint32Array(pack.meshes.buffer, pack.meshes.byteOffset, pack.meshes.byteLength >> 2);
  const instances = new Uint32Array(pack.instances.buffer, pack.instances.byteOffset, pack.instances.byteLength >> 2);
  const numbers = new Float32Array(pack.instances.buffer, pack.instances.byteOffset, pack.instances.byteLength >> 2);
  const of = names.map((n) => joins.find((j) => j.mesh.test(n)));
  of.forEach((j, i) => {
    if (j?.chain) meshes[i * MESH_WORDS + 13] |= MESH.chain;
  });
  for (let i = 0; i < instances.length; i += INSTANCE_WORDS) {
    const join = of[instances[i + 12] - first];
    const mover = join?.hang ? hookAt(join.hang, [numbers[i + 3], numbers[i + 7], numbers[i + 11]]) : join?.mover;
    if (mover) numbers[i + 19] = 1 + moverId(mover);
  }
}
