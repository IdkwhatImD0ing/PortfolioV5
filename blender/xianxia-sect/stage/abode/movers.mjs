// Puts the cranes' movements, as garden.py worked them out, into src/stage/scene/movers.ts: the block between the two
// abode marks is replaced, everything else stays. From client/: node ../blender/xianxia-sect/stage/abode/movers.mjs
import fs from "node:fs";

const file = "src/stage/scene/movers.ts";
const list = JSON.parse(fs.readFileSync("../blender/xianxia-sect/stage/out/abode/movers.json", "utf8"));
let text = fs.readFileSync(file, "utf8");
const nl = text.includes("\r\n") ? "\r\n" : "\n";
const say = (v) => (Array.isArray(v) ? `[${v.map(say).join(", ")}]` : typeof v === "string" ? JSON.stringify(v) : typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${say(x)}`).join(", ")} }` : String(v));
const [from, to] = ["  // The abode's cranes (blender/xianxia-sect/stage/abode/movers.mjs writes these lines).", "  // End of the abode's cranes."];
const block = [from, ...list.map((m) => `  ${say(m)},`), to].join(nl);
if (text.includes(from)) text = text.slice(0, text.indexOf(from)) + block + text.slice(text.indexOf(to) + to.length);
else {
  const at = text.indexOf("export const MOVERS: Mover[] = [");
  const end = text.startsWith("export const MOVERS: Mover[] = [];", at) ? text.indexOf("];", at) : text.indexOf(`${nl}];`, at) + nl.length;
  const empty = text.startsWith("export const MOVERS: Mover[] = [];", at);
  text = `${text.slice(0, end)}${empty ? nl : ""}${block}${nl}${text.slice(end)}`;
}
fs.writeFileSync(file, text);
console.log(`${list.length} movers in ${file}`);
