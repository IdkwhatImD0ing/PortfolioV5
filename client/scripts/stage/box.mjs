// Heavy work runs on the rented box, not on the PC someone is using.
//
//   import "./box.mjs";                                  first line of a heavy script: it runs itself there instead
//   node scripts/stage/box.mjs python3 scripts/stage/textures.py paving      any other command
//
// On the PC this sends the files that changed (stage code, scripts, the scene, the out/ folders named in the
// command), runs the same command on the box, prints what it prints and brings back every file it wrote. It ends
// the PC's process with the same exit code. On the box, and with STAGE_LOCAL=1, it does nothing.
// GPU times printed there are for the box's card, not for this PC.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(HERE, "../..");
/** Several checkouts (git worktrees called stage-<something>) may work on one box: each has a folder of its own there. */
const NAME = /^stage-/.test(path.basename(path.dirname(CLIENT))) ? path.basename(path.dirname(CLIENT)) : "";
const REMOTE = NAME ? `/root/w/${NAME}` : "/root/client";
const STATE = path.join(CLIENT, `node_modules/.stage-box${NAME && `-${NAME}`}.json`);
const LOCK = path.join(CLIENT, `node_modules/.stage-box${NAME && `-${NAME}`}.lock`);
const SSH = ["-o", "BatchMode=yes", "-o", "LogLevel=ERROR", "-o", "StrictHostKeyChecking=accept-new", "-o", "ServerAliveInterval=30"];
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const quote = (s) => `'${String(s).replace(/\\/g, "/").replace(/'/g, `'\\''`)}'`;

function address() {
  const file = path.join(CLIENT, "../blender/xianxia-sect/tools/remote.json");
  if (!fs.existsSync(file)) return null;
  const { host, port } = JSON.parse(fs.readFileSync(file, "utf8"));
  return { host: `root@${host}`, port: String(port) };
}

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "__pycache__" || e.name === "shots") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

function withLock(work) {
  for (let i = 0; ; i++) {
    try {
      fs.writeFileSync(LOCK, String(process.pid), { flag: "wx" });
      break;
    } catch {
      let old = 0;
      try {
        old = Date.now() - fs.statSync(LOCK).mtimeMs;
      } catch {}
      if (old > 120000) fs.rmSync(LOCK, { force: true });
      if (i > 1200) throw new Error("the box is busy taking files");
      sleep(200);
    }
  }
  try {
    return work();
  } finally {
    fs.rmSync(LOCK, { force: true });
  }
}

/** Sends what changed since the last time. Folders under out/ go along only when the command names them. */
function send(box, words) {
  const dirs = ["src/stage", "src/lib/sect", "scripts/stage", "public/sect/stage", "public/sect/fx"];
  for (const w of words)
    for (const m of String(w).replace(/\\/g, "/").matchAll(/out\/([\w.-]+)/g)) if (m[1] !== "shots") dirs.push(`out/${m[1]}`);
  const files = ["package.json", "pnpm-lock.yaml", "tsconfig.json"].concat([...new Set(dirs)].flatMap((d) => [...walk(path.join(CLIENT, d))].map((f) => path.relative(CLIENT, f).replace(/\\/g, "/"))));
  withLock(() => {
    let state = {};
    try {
      state = JSON.parse(fs.readFileSync(STATE, "utf8"));
    } catch {}
    if (state.box !== `${box.host}:${box.port}`) state = { box: `${box.host}:${box.port}`, sent: {} };
    const now = {};
    const list = files.filter((f) => {
      try {
        const s = fs.statSync(path.join(CLIENT, f));
        now[f] = `${s.size}:${Math.round(s.mtimeMs)}`;
      } catch {
        return false;
      }
      return state.sent[f] !== now[f];
    });
    // Files deleted here go there too, so the scene index sees the same packs.
    const gone = Object.keys(state.sent).filter((f) => dirs.some((d) => f.startsWith(`${d}/`)) && !fs.existsSync(path.join(CLIENT, f)));
    if (list.length) {
      const names = `${STATE}.list`;
      fs.writeFileSync(names, list.join("\n"));
      const bash = `cd ${quote(CLIENT)} && tar czf - -T ${quote(names)} | ssh ${SSH.map(quote).join(" ")} -p ${box.port} ${box.host} 'mkdir -p ${REMOTE} && tar xzf - -C ${REMOTE}'`;
      const r = spawnSync("C:/Program Files/Git/bin/bash.exe", ["-c", bash.replace(/([A-Za-z]):\//g, (_, d) => `/${d.toLowerCase()}/`)], { stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
      if (r.status !== 0) throw new Error("could not send files to the box");
      for (const f of list) state.sent[f] = now[f];
    }
    if (gone.length) {
      spawnSync("ssh", [...SSH, "-p", box.port, box.host, `cd ${REMOTE} && rm -f ${gone.map(quote).join(" ")}`], { windowsHide: true });
      for (const f of gone) delete state.sent[f];
    }
    fs.writeFileSync(STATE, JSON.stringify(state));
  });
}

/**
 * Brings back what the run wrote, and remembers it so it is not sent straight back. Files that only arrived there
 * from this PC in the meantime (someone else's run) are left alone: the copy here may be newer by now.
 */
function fetchBack(box, mark) {
  const ask = `cd ${REMOTE} && find out public/sect/stage -type f -newer ${mark} ! -path '*/__pycache__/*' -printf '%s %T@ %p\\n' 2>/dev/null`;
  const found = spawnSync("ssh", [...SSH, "-p", box.port, box.host, ask], { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 });
  const sent = JSON.parse(fs.readFileSync(STATE, "utf8")).sent;
  const list = (found.stdout ?? "").split("\n").filter(Boolean).flatMap((line) => {
    const [, size, time, name] = /^(\d+) ([\d.]+) (.+)$/.exec(line) ?? [];
    if (!name) return [];
    const [s0, t0] = (sent[name] ?? "0:0").split(":").map(Number);
    return s0 === Number(size) && Math.abs(t0 / 1000 - Number(time)) < 1.5 ? [] : [name];
  });
  if (!list.length) return;
  const bash = `ssh ${SSH.map(quote).join(" ")} -p ${box.port} ${box.host} 'tar czf - -C ${REMOTE} -T -' | tar xzf - -C ${quote(CLIENT)}`;
  spawnSync("C:/Program Files/Git/bin/bash.exe", ["-c", bash.replace(/([A-Za-z]):\//g, (_, d) => `/${d.toLowerCase()}/`)], { input: list.join("\n"), windowsHide: true, stdio: ["pipe", "inherit", "inherit"] });
  withLock(() => {
    const state = JSON.parse(fs.readFileSync(STATE, "utf8"));
    for (const f of list) {
      try {
        const s = fs.statSync(path.join(CLIENT, f));
        state.sent[f] = `${s.size}:${Math.round(s.mtimeMs)}`;
      } catch {}
    }
    fs.writeFileSync(STATE, JSON.stringify(state));
  });
}

async function run(command) {
  const box = address();
  if (!box) return false;
  send(box, command);
  const mark = `/tmp/mark-${process.pid}-${Date.now()}`;
  // The first run installs the packages. "nice" keeps Blender's own work on the box smooth.
  const line =
    `cd ${REMOTE} && ([ -d node_modules/vitest ] || flock /tmp/pnpm.lock pnpm install --frozen-lockfile --silent >/tmp/pnpm.log 2>&1 || (tail -5 /tmp/pnpm.log; exit 1)) && (pgrep Xvfb >/dev/null || (nohup Xvfb :7 -screen 0 4096x2304x24 >/dev/null 2>&1 & sleep 1)) && touch ${mark} && sleep 0.05 && ` +
    // No more than six browsers draw at once, or the card's memory runs out.
    (command.some((c) => /lab\.mjs|bake|film/.test(c)) ? "while :; do for n in 1 2 3 4 5 6; do exec 9>/tmp/gpu.$n; flock -n 9 && break 2; done; sleep 0.3; done; " : "") +
    `DISPLAY=:7 PLAYWRIGHT_CORE=/root/node-v24.12.0-linux-x64/lib/node_modules/playwright-core nice -n 5 ${command.map(quote).join(" ")}`;
  const code = await new Promise((resolve) => {
    const p = spawn("ssh", [...SSH, "-tt", "-p", box.port, box.host, line], { stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
    p.stdout.on("data", (d) => process.stdout.write(String(d).replace(/\r/g, "")));
    p.on("close", (c) => resolve(c ?? 1));
  });
  fetchBack(box, mark);
  process.exit(code);
}

const main = path.resolve(process.argv[1] ?? "");
const itself = main === fileURLToPath(import.meta.url);
if (process.platform === "win32" && process.env.STAGE_LOCAL !== "1") {
  const words = itself ? process.argv.slice(2) : ["node", path.relative(CLIENT, main).replace(/\\/g, "/"), ...process.argv.slice(2)];
  if (itself && !words.length) {
    console.log("usage: node scripts/stage/box.mjs <command...>");
    process.exit(64);
  }
  // --keep opens a page to look at from this PC, so it stays here.
  if (!words.includes("--keep")) await run(words);
} else if (itself) {
  const r = spawnSync(process.argv[2], process.argv.slice(3), { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
/** Chrome on the box: only a window on a virtual display gets the graphics card (headless falls back to the CPU). */
const LINUX = process.platform === "linux";
export const HEADLESS = !LINUX;
export const GPU_FLAGS = LINUX ? ["--no-sandbox", "--enable-features=Vulkan", "--use-angle=vulkan", "--ignore-gpu-blocklist"] : [];
