// Bakes the light stop by stop, each under the sky of its own hour, and joins the probes of all of them.
//
//   node scripts/stage/bake-stop.mjs forge            a copy to look at: out/stops/forge/scene (lab.mjs --scene ...)
//   node scripts/stage/bake-stop.mjs --final [names]  public/sect/stage itself, all stops (or only these), then joins
//
// "first" is the first stretch (gate, bridge, terrace), "far" what lies between and around, seen from anywhere.
import "./box.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { saveLight } from "./pack-lib.mjs";

const { STOPS } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const STAGE = "public/sect/stage";
const final = process.argv.includes("--final");
const names = process.argv.slice(2).filter((a) => !a.startsWith("--"));

const grid = (min, size, cell) => ({ min, size, dim: size.map((s) => Math.max(2, Math.round(s / cell))) });
/** How far up something stands at a stop, metres over its ground. */
const TALL = { forge: 34, arena: 30, mission: 34, library: 58, steles: 26, scroll: 26, formation: 26, abode: 58, summit: 26 };
const parts = [
  {
    name: "first", from: 27, to: 217, sky: 110,
    only: "^(gate|bridge|terrace|water|rock-(first|later|far|loose)|plants-(all|first))",
    grids: [
      { min: [-32, 36, -46], size: [64, 34, 106], dim: [32, 17, 53] },
      { min: [-142, 66, -232], size: [94, 28, 94], dim: [47, 14, 47] },
      { min: [-160, 25, -250], size: [230, 85, 320], dim: [46, 17, 64] },
    ],
  },
  ...STOPS.map((s, i) => {
    const r = s.radius + 9;
    const before = i ? STOPS[i - 1].hold : 217;
    const after = STOPS[i + 1]?.hold ?? 1729;
    return {
      name: s.id, from: Math.round((before + s.hold) / 2), to: Math.round((s.hold + after) / 2), sky: s.hold,
      only: `^(${s.id}|(rock|plants)-${s.id})(-|$)`,
      grids: [grid([s.at[0] - r, s.at[1] - 16, s.at[2] - r], [r * 2, TALL[s.id] + 16, r * 2], 2.8)],
    };
  }),
  { name: "far", from: 217, to: 1729, sky: 619, only: "^(rock|plants)-(range|far-later)", grids: [grid([-420, 10, -1620], [900, 420, 1830], 27)] },
];
const all = parts.map((p) => p.name);
for (const n of names) if (!all.includes(n)) throw new Error(`no stop called ${n}; there are ${all.join(", ")}`);
const want = parts.filter((p) => (names.length ? names.includes(p.name) : final));
if (!want.length) throw new Error("which stop?");

/** Buildings and plants of other stops neither shade nor light this one, and cost most of the time. */
const others = (p) => {
  const i = all.indexOf(p.name);
  const far = STOPS.map((s) => s.id).filter((id) => id !== p.name && Math.abs(all.indexOf(id) - i) > 1);
  // The crowns of the far woods shade no stop; the hills under them may.
  const skip = ["plants-green", "plants-cling", ...far.map((id) => `${id}-|plants-${id}`), ...(i > 1 ? ["gate-", "bridge-", "terrace-", "plants-all"] : [])];
  return p.name === "far" ? "^(?!rock)" : `^(${skip.join("|")})`;
};
const bake = (p, scene, more) =>
  execFileSync(process.execPath, ["scripts/stage/bake.mjs", "--scene", scene, "--only", p.only, "--skip", others(p), "--range", `${p.from}:${p.to}`, "--sky-at", String(p.sky), ...more], { stdio: "inherit" });

if (!final) {
  for (const p of want) {
    const dir = `out/stops/${p.name}/scene`;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    // Everything is linked but what the bake writes. On the machine the links are enough: the lab runs there too.
    const own = new RegExp(p.only);
    for (const f of fs.readdirSync(STAGE)) {
      const from = path.resolve(STAGE, f);
      if (f === "scene.json" || f.endsWith(".vol") || f === "volume.json" || (f.endsWith(".spk") && own.test(f.slice(0, -4)))) fs.copyFileSync(from, path.join(dir, f));
      else fs.symlinkSync(from, path.join(dir, f), fs.statSync(from).isDirectory() ? "dir" : "file");
    }
    bake(p, dir, ["--grids", JSON.stringify([...p.grids, grid([p.grids[0].min[0] - 120, 20, p.grids[0].min[2] - 120], [p.grids[0].size[0] + 240, 400, p.grids[0].size[2] + 240], 20)])]);
    console.log(`look: node scripts/stage/lab.mjs --scene ${dir} --shots ${p.sky}`);
  }
} else {
  const file = (n) => `out/bake/${n}.vol`;
  // --final --join only puts together what is baked.
  for (const p of process.argv.includes("--join") ? [] : want) {
    console.log(`\n== ${p.name}`);
    bake(p, STAGE, ["--grids", JSON.stringify(p.grids), "--part", file(p.name)]);
  }
  const have = parts.filter((p) => fs.existsSync(file(p.name)));
  // A fresh machine has only what was baked on it: joined from that alone, the other stops would lose their light.
  if (have.length < parts.length) throw new Error(`no light part of ${parts.filter((p) => !have.includes(p)).map((p) => p.name).join(", ")} here. Send them (node scripts/stage/box.mjs ls out/bake), then --final --join`);
  const raw = Buffer.concat(have.map((p) => fs.readFileSync(file(p.name))));
  const grids = have.flatMap((p) => JSON.parse(fs.readFileSync(`${file(p.name)}.json`, "utf8")));
  // One piece a stop. The coarse one that covers everything comes with the first, since nothing looks right without it.
  const pieces = {};
  let at = 0;
  for (const p of have) {
    const own = p.grids.map(() => at++);
    (pieces[p.name === "far" ? "first" : p.name] ??= []).push(...own);
  }
  const { parts: light } = saveLight(STAGE, raw, grids, pieces);
  console.log(`\nlight zones: ${grids.length} from ${have.map((p) => p.name).join(", ")}, ${raw.length / 28} probes, ${light.length} files`);
  execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", STAGE], { stdio: "inherit" });
}
