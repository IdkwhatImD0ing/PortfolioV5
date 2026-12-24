// Stands the finished sculptures in a row in a small scene of their own, to see them in the page's renderer.
//
//   cd client; node ../blender/xianxia-sect/stage/sculpt/shelf.mjs [piece,...]
//   then the printed lab command. Fronts look at the sun of frame 93.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const at = (f) => import(pathToFileURL(path.resolve(f)).href);
const { readRaw, rawToMeshes } = await at("scripts/stage/raw.mjs");
const { writePack } = await at("scripts/stage/pack-lib.mjs");
const from = "../blender/xianxia-sect/stage/out/sculpt";
const to = "out/sculpt-scene";
const want = process.argv[2]?.split(",");
fs.mkdirSync(to, { recursive: true });
fs.cpSync("public/sect/stage/tex", `${to}/tex`, { recursive: true });

const meshes = [];
const instances = [];
const shots = [];
const [Y, Z] = [90, 300];
let x = 300;
for (const f of fs.readdirSync(from).filter((f) => f.endsWith(".json")).sort()) {
  const name = f.slice(0, -5);
  if (want && !want.includes(name)) continue;
  const raw = readRaw(`${from}/${f}`);
  const p = raw.meshes[0].positions;
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i++) (lo[i % 3] = Math.min(lo[i % 3], p[i])), (hi[i % 3] = Math.max(hi[i % 3], p[i]));
  const size = Math.max(hi[1] - lo[1], Math.hypot(hi[0] - lo[0], hi[2] - lo[2]));
  x += size * 0.8;
  // Half a turn: the front (+z) looks towards -z, where the sun comes from.
  raw.instances = [{ ...raw.instances[0], matrix: [-1, 0, 0, x, 0, 1, 0, Y, 0, 0, -1, Z] }];
  const built = rawToMeshes(raw, { lit: false });
  for (const i of built.instances) instances.push({ ...i, mesh: i.mesh + meshes.length });
  meshes.push(...built.meshes);
  const mid = Y + (hi[1] + lo[1]) / 2;
  const d = size * 1.9;
  const eye = (turn, far) => {
    const a = (turn * Math.PI) / 180;
    return [x - Math.sin(a) * far, mid + far * 0.06, Z - Math.cos(a) * far].map((v) => v.toFixed(2)).join(":");
  };
  shots.push(`${name}-front:${eye(0, d)}:180:-3.4`, `${name}-quarter:${eye(38, d)}:${180 + 38}:-3.4`, `${name}-far:${eye(20, Math.max(18, size * 7))}:${180 + 20}:-3.4`);
  x += size * 0.8 + 6;
}
const done = writePack(`${to}/sculpt.spk`, meshes, instances);
const scene = JSON.parse(fs.readFileSync("public/sect/stage/scene.json", "utf8"));
const bytes = fs.statSync(`${to}/sculpt.spk`).size;
scene.packs = [{ id: "sculpt", file: "sculpt.spk", bytes, counts: done.counts ?? done, range: [0, 65535], first: true, rev: String(Date.now()) }];
scene.lamps = [];
delete scene.volume;
fs.writeFileSync(`${to}/scene.json`, JSON.stringify(scene));
console.log(`${meshes.length} pieces, ${(bytes / 1e6).toFixed(1)} MB`);
fs.writeFileSync(`${to}/shots.txt`, shots.join(","));
console.log(`node scripts/stage/lab.mjs --scene ${to} --at "$(cat ${to}/shots.txt)" --size 1000x1000 --label s --out out/shots/sculpt/lab`);
