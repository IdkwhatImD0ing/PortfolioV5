/**
 * Reproduce the High gate replacements before tracing light in Cycles.
 * Accepts the unmodified gate GLB loaded by gate-transport.mjs and a
 * fresh High bay. The two sets of indices change in place. Added pieces
 * keep their runtime vertex order and transforms for corner bakes.
 */
import { registerHooks } from "node:module";
import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshBasicMaterial } from "three";
import { architectureGeometry } from "../src/app/sect/experience/architecture-geometry.ts";
import { GATE_BAY_RETIRED } from "../src/app/sect/experience/gate-bay-geometry.ts";
import { gateScreenPairs } from "../src/app/sect/experience/gate-screen-geometry.ts";

// Use the same geometry, station matrices and guarded index cuts as
// addRoofCraft. Resolve only these builders' local extensionless imports.
async function roofBuilders() {
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      const builder = /^\.\/(?:gate-(?:screen-geometry|bay-geometry|finishing|member-layout)|(?:footgate|ridge)-\w+)$/.test(spec);
      return next(builder ? spec + ".ts" : spec, ctx);
    },
  });
  try {
    return {
      ...await import("../src/app/sect/experience/ridge-sites.ts"),
      ...await import("../src/app/sect/experience/gate-landscape.ts"),
      ...await import("../src/app/sect/experience/ridge-brackets.ts"),
      ...await import("../src/app/sect/experience/ridge-corners.ts"),
      ...await import("../src/app/sect/experience/ridge-moulds.ts"),
    };
  } finally {
    hook.deregister();
  }
}

// The GLB reader drops material bindings to skip browser-only image
// decoding. Restore their names on a temporary group. Picker hulls go on
// this group alone, never into the light transport scene.
function stock(scene) {
  const root = new Group();
  scene.updateMatrixWorld(true);
  let craft;
  scene.traverse(node => {
    if (!node.isMesh) return;
    const g = node.geometry, name = g.userData.material;
    const copy = new Mesh(g, new MeshBasicMaterial({ name }));
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(node.matrixWorld);
    root.add(copy);
    if (name === "baked.craft.gate") craft = g;
  });
  if (craft?.attributes.position.count !== 190084 || craft.index?.count !== 811851) {
    throw Error("Expected the original gate craft mesh before bay and roof replacement");
  }
  // addGateBay takes out the old pendants and applied work before
  // separateRidgeFigures and separateBrackets use the shifted ranges.
  const ix = craft.index.array;
  for (const [lo, hi, first, end] of GATE_BAY_RETIRED) {
    for (let i = first; i < end; i++) if (ix[i] < lo || ix[i] >= hi) {
      throw Error("Unrecognized gate bay indices");
    }
  }
  const kept = ix.filter((_, i) => !GATE_BAY_RETIRED.some(([,, a, b]) => i >= a && i < b));
  craft.setIndex(new BufferAttribute(kept, 1));
  root.updateMatrixWorld(true);
  return root;
}

function coping() {
  const { pos, rgb, index } = architectureGeometry("gate", false);
  if (pos.length !== 13632 * 3 || index.length !== 74592) throw Error("Check the stone chart");
  // Preserve the colour model and unshared corners used in gate-stone.mjs.
  const g = new BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new BufferAttribute(Float32Array.from(rgb, v => .187 + .623 * v / 65535), 3));
  g.setAttribute("bay", new BufferAttribute(new Uint8Array(pos.length / 3 * 4), 4));
  return g;
}

function castPaint(g) {
  // Clay tag 2 means a glazed tile. Bay tag 2 would light the tile
  // from within like a silk lantern. Only the metallic tags coincide.
  const clay = g.attributes.clay;
  const paint = new Uint8Array(clay.count * 4);
  for (let i = 0; i < clay.count; i++) {
    const tag = clay.getX(i);
    if (tag === 1 || tag === 12 || tag === 15) paint[4 * i + 2] = 1;
  }
  g.setAttribute("bay", new BufferAttribute(paint, 4));
}

export async function gateOccluders(scene, bay, { stone = true } = {}) {
  const {
    separateRidgeFigures, separateBrackets, separateCorners, separateLattice,
    gateBracketGeometry, gateCornerGeometry, ridgeMoulds,
    gateLandscapeGeometry, gateLandscapeStation,
  } = await roofBuilders();
  const root = stock(scene), picks = [];
  if (!separateRidgeFigures(root, picks)) throw Error("Check the gate roof islands");
  const plates = separateBrackets(root)?.plates;
  if (!plates) throw Error("Check the gate bracket indices");
  // Read the old rafter ends before cutting the corners of their mesh.
  const brackets = gateBracketGeometry(false, plates);
  if (!separateCorners(plates, bay, picks)) throw Error("Check the gate corner indices");
  if (!separateLattice(plates, picks)) throw Error("Check the gate screen openings");
  const additions = [{ g: brackets, transform: new Matrix4(), role: "brackets" }];
  const corners = gateCornerGeometry(false);
  for (const transform of corners.matrices) additions.push({ g: corners.g, transform, role: "corner" });
  for (const {g, matrices, role} of gateScreenPairs(false)) {
    for (const transform of matrices) additions.push({ g, transform, role });
  }
  additions.push({ g: gateLandscapeGeometry(false), transform: gateLandscapeStation(), role: "landscape" });
  const { figures, crests } = ridgeMoulds(false);
  for (const [i, { g, matrices, name }] of [...figures, ...crests].entries()) {
    castPaint(g);
    const role = name ?? ["immortal", "dragon", "lion"][i];
    for (const transform of matrices) additions.push({ g, transform, role });
  }
  // Omit only when a separate solver adds stone.bin to the same scene.
  if (stone) additions.push({ g: coping(), transform: new Matrix4(), role: "stone" });
  return additions;
}
