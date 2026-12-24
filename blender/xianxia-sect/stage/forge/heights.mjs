// Writes in/forge/ground.json: how high the rock stands between the terrace and the forge, for the posts of the plank
// road (way.py). From client/, after the rock changed:  node ../blender/xianxia-sect/stage/forge/heights.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const { landHeight } = await import(pathToFileURL(path.resolve("scripts/stage/plants/ground.mjs")).href);
const at = landHeight("public/sect/stage");
const [x, z, step, nx, nz] = [-90, -320, 2, 96, 66];
const h = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h.push(Number(at(x + i * step + 0.5, z + j * step + 0.5).toFixed(2)));
fs.mkdirSync("../blender/xianxia-sect/stage/in/forge", { recursive: true });
fs.writeFileSync("../blender/xianxia-sect/stage/in/forge/ground.json", JSON.stringify({ x, z, step, nx, nz, h }));
