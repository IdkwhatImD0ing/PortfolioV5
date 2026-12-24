// Starts a hidden Chrome that runs the rock shaders, and moves data in and out over a local address.
import { GPU_FLAGS, HEADLESS } from "../box.mjs";
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "C:/Users/Bill/AppData/Roaming/npm/node_modules/playwright-core");
const KIND = { ".js": "text/javascript", ".wgsl": "text/plain", ".html": "text/html" };

export async function openGpu() {
  const blobs = new Map();
  const server = http.createServer((q, a) => {
    const url = new URL(q.url, "http://x").pathname;
    if (url.startsWith("/blob/")) {
      const key = url.slice(6);
      if (q.method === "POST") {
        const parts = [];
        q.on("data", (d) => parts.push(d));
        q.on("end", () => {
          blobs.set(key, Buffer.concat(parts));
          a.end("ok");
        });
        return;
      }
      a.end(blobs.get(key) ?? Buffer.alloc(0));
      return;
    }
    if (url === "/favicon.ico") {
      a.end();
      return;
    }
    if (url === "/") {
      a.setHeader("content-type", "text/html");
      a.end(`<!doctype html><body><script type="module" src="/page.js"></script>`);
      return;
    }
    const f = path.join(here, path.basename(url));
    if (!fs.existsSync(f)) {
      a.statusCode = 404;
      a.end();
      return;
    }
    a.setHeader("content-type", KIND[path.extname(f)] ?? "application/octet-stream");
    a.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ channel: "chrome", headless: HEADLESS, args: [...GPU_FLAGS, "--mute-audio", "--enable-unsafe-webgpu", "--enable-dawn-features=allow_unsafe_apis"] });
  const page = await browser.newPage();
  let fault = "";
  page.on("pageerror", (e) => (fault += e.message + "\n"));
  page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && console.log("  page:", m.text().slice(0, 600)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  // The big shaders take the driver a while to build.
  for (let i = 0; i < 9000 && !fault; i++) {
    if (await page.evaluate(() => document.body.dataset.ready)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (fault) {
    await browser.close();
    server.close();
    throw new Error(fault.slice(0, 3000));
  }
  const bytes = (d) => (Buffer.isBuffer(d) ? d : Buffer.from(d.buffer, d.byteOffset, d.byteLength));
  /** A copy whose memory starts on a round address, so any typed array can lie on it. */
  const take = (key, Type) => {
    const b = blobs.get(key);
    blobs.delete(key);
    return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  };
  return {
    give: (key, data) => blobs.set(key, bytes(data)),
    take,
    async call(name, arg) {
      const r = await page.evaluate(([n, a]) => window.rock[n](a), [name, arg]);
      if (r?.problems?.length) throw new Error(`${name}: ${r.problems.slice(0, 3).join("\n").slice(0, 2500)}`);
      return r;
    },
    async close() {
      await browser.close();
      server.close();
    },
  };
}
