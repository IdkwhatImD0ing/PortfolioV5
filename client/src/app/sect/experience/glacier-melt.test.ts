import { readFileSync } from "node:fs";
import { Group, Mesh, MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";
import { fallSeconds } from "@/lib/sect/waterfall";
import { installMeltwater } from "./glacier-melt";
import { createWaterfallSheetMaterial } from "./materials";
import { disposeObjects } from "./prepare";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json", "utf8"));

describe("Ice-Fire Island meltwater", () => {
  it.each([false,true])("stays attached to the glacier on Low=%s", low => {
    const root = new Group();
    const sheet = createWaterfallSheetMaterial({value: 0});
    const mesh = installMeltwater("global", [root], root, sheet, low, rev)!;
    expect(mesh.material).toBe(sheet);
    expect(mesh.renderOrder).toBe(2);
    expect(installMeltwater("global", [root], root, sheet, low, rev)).toBeUndefined();
    const g = mesh.geometry;
    const {position:p, uv, color, aFall:fall, aPour} = g.attributes;
    expect(g.index!.count / 3).toBeLessThanOrEqual(low ? 864 : 3456);
    expect(g.index!.array.every(i => i < p.count)).toBe(true);
    let err = 0, min = Infinity, max = -Infinity, valid = true;
    const seeds = new Set<number>();
    for (let i = 0; i < p.count; i++) {
      const below = fall.getY(i), height = fall.getZ(i);
      const head = below === 0;
      seeds.add(color.getX(i));
      if (!(height > 386 && height < 387 && color.getX(i) > 1 &&
            aPour.getX(i) === 0 && uv.getX(i) >= 0 && uv.getX(i) <= 1)) valid = false;
      if (head && !(p.getX(i) > 354 && p.getX(i) < 357 && p.getZ(i) > -997 && p.getZ(i) < -983)) valid = false;
      err = Math.max(err, Math.abs(p.getY(i) + below - 282.91), Math.abs(uv.getY(i)*height - below));
      if (uv.getX(i) === 0 && !head) {
        const gap = fallSeconds(below) - fallSeconds(fall.getY(i-(low?4:7)));
        min = Math.min(min, gap);
        max = Math.max(max, gap);
      }
    }
    expect(valid).toBe(true);
    expect(seeds.size).toBe(4);
    expect(err).toBeLessThan(.0001);
    expect(min).toBeGreaterThan(0);
    expect(max-min).toBeLessThan(.00001);
    expect(sheet.vertexShader).toContain("iceOutflow(sectFallSeconds(aFall.y)");
    expect(sheet.fragmentShader).toContain("iceSheet(below,tau,ends,toward)");
    disposeObjects([root]);
  });

  it.each([true,false])("keeps a single meltwater draw across stream order, formation first=%s", first => {
    const global = new Group(), formation = new Group();
    const material = new MeshBasicMaterial();
    for (const name of ["waterformationsheetnear","scenery.island.fall.003.sheet",
      "scenery.island.fall.003.sheet.001","another.sheet"]) {
      const old = new Mesh(undefined, material);
      old.name = name;
      formation.add(old);
    }
    const draw = () => [...global.children,...formation.children].filter(m => m.visible).map(m => m.name);
    installMeltwater("formation", [formation], formation, material, false, {...rev, "formation_water.glb.gz":"next"});
    expect(draw()).toHaveLength(4);
    for (const id of first ? ["formation","global"] : ["global","formation"]) {
      const root = id === "global" ? global : formation;
      installMeltwater(id, [root], root, material, false, rev);
    }
    expect(draw()).toEqual(["sect.island.melt","another.sheet"]);
    disposeObjects([formation],new Set([material]));
    expect(global.getObjectByName("sect.island.melt")?.visible).toBe(true);
    disposeObjects([global]);
  });
});
