// What a visit costs Safari itself, on a Mac: opens the page in the real Safari, lets it fly by itself and writes down how
// much memory each of Safari's processes holds. An iPhone ends the page at about 2 GB and the graphics process
// (com.apple.WebKit.GPU) at about 300 MB. docs/scene/phone-memory.md says how to read it.
//
//   node scripts/safari-memory.mjs --check                                  can this Mac's Safari use WebGPU at all?
//   node scripts/safari-memory.mjs --base http://127.0.0.1:3000 --label x   a whole visit
//
//   --query Q     the page's options (default "tier=low&debug=1")
//   --seconds N   how long the scroll takes (default 40)
//   --out DIR     where the JSON goes (default out/safari)
//
// A small server stands before the page and adds a script to it: Safari's own driver is not needed, and the page is not
// changed. The site is muted before its first script.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const run = promisify(execFile);
const flag = (n) => process.argv.includes(`--${n}`);
const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const base = new URL(arg("base", "http://127.0.0.1:3000"));
const label = arg("label", flag("check") ? "check" : "visit");
const query = arg("query", "tier=low&debug=1");
const seconds = Number(arg("seconds", "40"));
const out = arg("out", "out/safari");
const PORT = Number(arg("port", "3199"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page before anything else. */
const PILOT = (secs) => {
  localStorage.setItem("sect.music.muted", "1");
  const note = (kind, more) => fetch("/__note", { method: "POST", keepalive: true, body: JSON.stringify({ kind, ...more }) }).catch(() => {});
  note("load", { gpu: !!navigator.gpu, agent: navigator.userAgent });
  addEventListener("error", (e) => note("error", { text: String(e.message).slice(0, 300) }));
  addEventListener("unhandledrejection", (e) => note("error", { text: String(e.reason).slice(0, 300) }));
  const say = console.error.bind(console);
  console.error = (...a) => (note("console", { text: a.map(String).join(" ").slice(0, 300) }), say(...a));
  const card = () => {
    const s = window.__sect && typeof window.__sect.scene === "function" ? window.__sect.scene() : null;
    return { card: s?.stage?.gpu?.memory?.bytes ?? 0, frame: window.__sect?.store?.frame ?? 0, scale: s?.debug().scale, lost: s?.stage?.loader?.lost, failed: s?.stage?.loader?.errors };
  };
  setInterval(() => note("tick", { ...card(), text: document.querySelector("[role=alert]")?.textContent?.slice(0, 200) }), 1000);
  const wait = setInterval(() => {
    const enter = document.querySelector("button[data-sect-enter]:not([disabled])");
    if (!enter) return;
    clearInterval(wait);
    note("ready");
    setTimeout(() => {
      enter.click();
      note("entered");
      const from = performance.now() + 2000;
      const step = () => {
        const k = (performance.now() - from) / (secs * 1000);
        if (k > 0) scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * Math.min(1, k));
        if (k < 1) return setTimeout(step, 60);
        setTimeout(() => note("done", card()), 3000);
      };
      step();
    }, 2000);
  }, 250);
};
/** The scene's own pixels, off the card: a virtual Mac does not show on its screen what Safari draws. Runs in the page. */
const CAMERA = (places) => {
  if (!navigator.gpu) return;
  const { configure, getCurrentTexture } = GPUCanvasContext.prototype;
  const { submit } = GPUQueue.prototype;
  let device = null;
  let drawn = null;
  GPUCanvasContext.prototype.configure = function (c) {
    device = c.device;
    return configure.call(this, { ...c, usage: (c.usage ?? GPUTextureUsage.RENDER_ATTACHMENT) | GPUTextureUsage.COPY_SRC });
  };
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    return (drawn = getCurrentTexture.call(this));
  };
  GPUQueue.prototype.submit = function (list) {
    submit.call(this, list);
    const t = drawn;
    drawn = null;
    const frame = window.__sect?.store?.frame ?? 0;
    if (!t || !places.length || frame < places[0] || document.querySelector(".sect-veil")) return;
    while (places.length && frame >= places[0]) places.shift();
    const { width, height, format } = t;
    const row = Math.ceil((width * 4) / 256) * 256;
    const back = device.createBuffer({ size: row * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: t }, { buffer: back, bytesPerRow: row }, [width, height]);
    submit.call(this, [enc.finish()]);
    back.mapAsync(GPUMapMode.READ).then(() => {
      const body = back.getMappedRange().slice(0);
      back.destroy();
      return fetch(`/__shot?${new URLSearchParams({ frame: Math.round(frame), width, height, row, format })}`, { method: "POST", body });
    });
  };
};
/** Plain things this Safari should be able to do: text on the screen, and pictures sent from a worker to the page. */
const CHECK = `<!doctype html><title>check</title><body style="background:#fff;font:40px sans-serif"><p>Plain text</p><div style="width:200px;height:80px;background:#c00"></div><canvas width="200" height="80"></canvas><script type="module">
const say = (o) => fetch("/__note", { method: "POST", body: JSON.stringify({ kind: "done", ...o }) });
const onScreen = document.querySelector("canvas").getContext("2d"); onScreen.fillStyle = "#0a0"; onScreen.fillRect(0, 0, 200, 80);
// "none": a canvas gives no picture at all. "lost": it does not come through from a worker. Then what the visit draws has no pictures either.
const blob = await new Promise((r) => document.querySelector("canvas").toBlob(r, "image/png"));
const worker = new Worker(URL.createObjectURL(new Blob(["onmessage = async (e) => { const b = await createImageBitmap(e.data); postMessage({ b }, [b]); }"], { type: "text/javascript" })));
const pictures = !blob ? "none" : await Promise.race([new Promise((r) => { worker.onmessage = (e) => r(e.data.b ? "fine" : "lost"); worker.postMessage(blob); }), new Promise((r) => setTimeout(r, 5000, "no answer"))]);
await new Promise((r) => setTimeout(r, 1500));
try {
  const a = await navigator.gpu?.requestAdapter();
  const d = a && (await a.requestDevice());
  say({ api: !!navigator.gpu, adapter: !!a, device: !!d, info: a && { vendor: a.info?.vendor, architecture: a.info?.architecture }, features: a && [...a.features], binding: a?.limits.maxStorageBufferBindingSize, agent: navigator.userAgent, pictures });
} catch (e) { say({ api: !!navigator.gpu, error: String(e), pictures }); }
</script>`;

const PLACES = [27, 300, 600, 900, 1200, 1500, 1700];
fs.mkdirSync(out, { recursive: true });
const from = Date.now();
const notes = [];
const server = http.createServer((req, res) => {
  if (req.url === "/__note") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const n = { t: (Date.now() - from) / 1000, ...JSON.parse(body) };
      notes.push(n);
      if (n.kind !== "tick") console.log(JSON.stringify(n));
      res.writeHead(204).end();
    });
    return;
  }
  if (req.url.startsWith("/__shot?")) {
    const { frame, width, height, row, format } = Object.fromEntries(new URL(req.url, "http://x").searchParams);
    const file = path.join(out, `${label}-${frame.padStart(4, "0")}-${width}x${height}-${row}-${format}.raw`);
    return void req.pipe(fs.createWriteStream(file)).on("finish", () => res.writeHead(204).end());
  }
  if (req.url === "/__check") return void res.writeHead(200, { "content-type": "text/html" }).end(CHECK);
  const up = http.request({ host: base.hostname, port: base.port, path: req.url, method: req.method, headers: { ...req.headers, host: base.host, "accept-encoding": "identity" } }, (r) => {
    if (!/text\/html/.test(r.headers["content-type"] ?? "")) return void r.pipe(res.writeHead(r.statusCode, r.headers));
    let html = "";
    r.setEncoding("utf8");
    r.on("data", (c) => (html += c));
    r.on("end", () => {
      const headers = { ...r.headers };
      delete headers["content-length"];
      delete headers["content-encoding"];
      res.writeHead(r.statusCode, headers).end(html.replace("<head>", `<head><script>(${CAMERA})(${JSON.stringify(PLACES)});(${PILOT})(${seconds})</script>`));
    });
  });
  up.on("error", () => res.writeHead(502).end());
  req.pipe(up);
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

/** Memory of each of Safari's processes, in MB, as the system counts it against a limit. */
async function footprints() {
  const { stdout } = await run("ps", ["-axo", "pid=,comm="]);
  const found = stdout.split("\n").flatMap((l) => {
    const m = /^\s*(\d+)\s+.*com\.apple\.WebKit\.(GPU|WebContent)/.exec(l);
    return m ? [{ pid: Number(m[1]), kind: m[2] }] : [];
  });
  if (!found.length) return [];
  const text = await run("sudo", ["footprint", ...found.map((f) => String(f.pid))], { maxBuffer: 1 << 26 }).then((r) => r.stdout, (e) => e.stdout ?? "");
  return found.map((f) => {
    const m = new RegExp(`\\[${f.pid}\\][^\\n]*?Footprint:\\s*([\\d.]+)\\s*(KB|MB|GB)`).exec(text);
    return { ...f, mb: m ? Math.round(Number(m[1]) * { KB: 1 / 1024, MB: 1, GB: 1024 }[m[2]]) : null };
  });
}

await run("open", ["-a", "Safari", flag("check") ? `http://127.0.0.1:${PORT}/__check` : `http://127.0.0.1:${PORT}/?${query}`]);
const samples = [];
const until = Date.now() + (flag("check") ? 40 : seconds + 150) * 1000;
// The page says so when it cannot draw the scene: nothing more comes then.
const over = () => notes.some((n) => n.kind === "done" || n.text === "The scene failed to load.");
while (Date.now() < until && !over()) {
  samples.push({ t: (Date.now() - from) / 1000, processes: await footprints() });
  await sleep(400);
}
await run("screencapture", ["-x", "-t", "jpg", path.join(out, `${label}-screen.jpg`)]).catch(() => {});
await run("osascript", ["-e", 'quit app "Safari"']).catch(() => {});
server.close();
server.closeAllConnections();

const most = (kind, a = 0, b = Infinity) => Math.max(0, ...samples.filter((s) => s.t >= a && s.t <= b).flatMap((s) => s.processes.filter((p) => p.kind === kind).map((p) => p.mb ?? 0)));
const entered = notes.find((n) => n.kind === "entered")?.t ?? Infinity;
const result = {
  label,
  finished: notes.some((n) => n.kind === "done"),
  /** More than one: Safari has ended the page and loaded it again. */
  loads: notes.filter((n) => n.kind === "load").length,
  loading: { page: most("WebContent", 0, entered), graphics: most("GPU", 0, entered) },
  flight: { page: most("WebContent", entered), graphics: most("GPU", entered) },
  card: Math.round(Math.max(0, ...notes.map((n) => n.card ?? 0)) / 1e6),
  /** Pictures Safari lost on their way from a worker (src/stage/pack/loader.ts), and what never came. */
  lost: Math.max(0, ...notes.map((n) => n.lost ?? 0)),
  failed: notes.findLast((n) => n.failed?.length)?.failed ?? [],
  errors: [...new Set(notes.filter((n) => n.kind === "error" || n.kind === "console").map((n) => n.text))].slice(0, 10),
  last: notes.at(-1),
};
fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify({ ...result, notes, samples }, null, 1));
console.log(JSON.stringify(result, null, 1));
