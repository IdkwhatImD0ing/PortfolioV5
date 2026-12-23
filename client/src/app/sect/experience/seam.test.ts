/**
 * The seam between the page and the two scenes: the page's own scripts hold no renderer, and neither scene
 * reaches the other. Walks the static imports from each entry; an import() starts another chunk and is
 * not followed.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../../..");

/** Every module `entry` pulls in with it: files under src by their path, packages by name. */
function reach(entry: string): Set<string> {
  const seen = new Set<string>();
  const todo = [path.join(SRC, entry)];
  while (todo.length > 0) {
    const file = todo.pop()!;
    const name = path.relative(SRC, file).replaceAll("\\", "/");
    if (seen.has(name)) continue;
    seen.add(name);
    const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of text.matchAll(/^\s*(?:import|export)\s+(?!type\b)([^"';]*?\sfrom\s+)?["']([^"']+)["']/gm)) {
      // import { type A, type B } brings nothing with it.
      const names = m[1]?.match(/^\{([\s\S]*)\}/)?.[1].split(",").map((s) => s.trim()).filter(Boolean);
      if (names && names.every((n) => n.startsWith("type "))) continue;
      const spec = m[2];
      const at = spec.startsWith("@/") ? path.join(SRC, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(file), spec) : null;
      if (!at) seen.add(spec);
      else {
        const found = [at, `${at}.ts`, `${at}.tsx`, path.join(at, "index.ts"), path.join(at, "index.tsx")].find((f) => existsSync(f) && /\.tsx?$/.test(f));
        if (found) todo.push(found);
      }
    }
  }
  return seen;
}
const RENDERERS = /^(three|three\/.*|@react-three\/.*|postprocessing|three-mesh-bvh)$/;
const OLD = /^app\/sect\/experience\/(old-scene|scene|assets|materials|streaming|prepare|look-switch)\.tsx?$|^lib\/sect\/(live|look|looks|quality|post|chunks)\.ts$/;
const NEW = /^stage\/|^app\/sect\/experience\/new-scene\.tsx$|^lib\/sect\/collision\.ts$/;
/** The one table both sides read: what answers a tap, and the words for it (lib/sect/tap-line.ts). It must bring nothing with it. */
const WORDS = "stage/scene/answers.ts";
const some = (set: Set<string>, re: RegExp) => [...set].filter((m) => re.test(m));

describe("the seam", () => {
  it("keeps every renderer and both scenes out of the page's own scripts", () => {
    for (const entry of ["app/sect/sect-client.tsx", "app/sect/experience/sect-experience.tsx", "app/sect/page-view.tsx"]) {
      const mods = reach(entry);
      expect(mods.size).toBeGreaterThan(8);
      mods.delete(WORDS);
      for (const re of [RENDERERS, OLD, NEW]) expect(some(mods, re), entry).toEqual([]);
    }
  });

  it("shares one table with the scene, and that is words and numbers alone", () => expect([...reach(WORDS)]).toEqual([WORDS]));

  it("keeps the old scene out of the new one's chunk, and the new one out of the old one's", () => {
    const fresh = reach("app/sect/experience/new-scene.tsx");
    expect(some(fresh, RENDERERS)).toEqual([]);
    expect(some(fresh, OLD)).toEqual([]);
    expect(some(fresh, NEW).length).toBeGreaterThan(10);
    const old = reach("app/sect/experience/old-scene.tsx");
    expect(some(old, RENDERERS)).toContain("three");
    expect(some(old, NEW)).toEqual([]);
  });

  it("gives both the same flight, pointer and drawing rule", () => {
    for (const shared of ["flight-rig", "look-input", "hotspot-pointer", "picking", "draw-rule"]) {
      for (const entry of ["app/sect/experience/new-scene.tsx", "app/sect/experience/old-scene.tsx"]) {
        expect(reach(entry).has(`app/sect/experience/${shared}.ts`), `${entry} ${shared}`).toBe(true);
      }
    }
  });
});
