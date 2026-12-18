/**
 * Capture the entry posters in the same silent local browser as render-probe.
 * This path asks the game camera for one overscan of the landscape frustum.
 * The extra corners are real scenery and there is no seam in the projection.
 * Node 24+ on Windows, local production build, Chrome and PLAYWRIGHT_CORE.
 *   node client/scripts/opening-stills.mjs out-folder 3231
 * Output stays in the named study folder until the registration checks pass.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { POSTER } from "../src/lib/sect/opening.ts";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
const [folder, port] = process.argv.slice(2);
assert.ok(folder && /^\d+$/.test(port));
const origin = "http://127.0.0.1:" + port;
const path = name => resolve(folder,name);
mkdirSync(folder,{recursive:true});
const trace = [];
const browser = await chromium.launch({channel:"chrome",args:[
  "--mute-audio","--enable-gpu","--ignore-gpu-blocklist","--use-angle=d3d11",
  "--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
]});

async function shoot(phone, sizes) {
  const context = await browser.newContext({
    viewport:{width:sizes[0][1],height:sizes[0][2]},
    deviceScaleFactor:phone?1.5:1,serviceWorkers:"block",
    ...(phone?{ isMobile:true, hasTouch:true, userAgent:"Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36" }:{}),
  });
  const errors = [];
  await context.addInitScript(()=>{ localStorage["sect.music.muted"]="1"; });
  await context.routeWebSocket("**/*", socket=>socket.close());
  await context.route("**/*", r=>{
    const u=new URL(r.request().url());
    return u.origin===origin && ["GET","HEAD"].includes(r.request().method())
      && !/^\/(api|_vercel|voice|backend|retell)\//.test(u.pathname) ? r.continue() : r.abort();
  });
  const page=await context.newPage();
  page.on("pageerror", e=>errors.push(e.message));
  page.on("console", m=>{if(/Shader Error|WebGL: INVALID|context lost/i.test(m.text()))errors.push(m.text().slice(0,250));});
  page.on("response", r=>{if(r.status()>=400 && r.url().includes("/sect/"))errors.push(r.url());});
  await page.goto(origin+"/?debug=1&ui=0&tier="+(phone?"low":"high"),{waitUntil:"domcontentloaded"});
  await page.waitForSelector("body[data-sect-ready]",{state:"attached",timeout:90000});
  await page.addStyleTag({content:"[data-sect-hud],nextjs-portal{display:none!important}"});
  await page.waitForFunction(()=>!!window.__sect?.camera,null,{timeout:30000});
  await page.waitForTimeout(5500);
  for (const [name,width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>{
      const {store,camera}=window.__sect;
      camera.zoom=1;camera.updateProjectionMatrix();store.wakeUntil=performance.now()+6000;
    });
    await page.waitForTimeout(1250);
    if(name==="landscape"){
      // Cover both the widest screen's horizontal extent and the
      // tallest landscape screen's vertical extent from the same eye.
      const halfX=Math.tan(POSTER.fovY*Math.PI/360)*POSTER.maxAspect;
      await page.evaluate(x=>{
        const c=window.__sect.camera;
        c.zoom=Math.tan(c.fov*Math.PI/360)*c.aspect/x;
        c.updateProjectionMatrix();
      },halfX);
    }
    await page.waitForFunction(()=>!window.__sect.store.report.live,null,{timeout:40000});
    await page.waitForTimeout(1300);
    const probe=await page.evaluate(()=>{
      const s=window.__sect,c=s.camera,g=s.gl.getContext();
      return { muted:localStorage["sect.music.muted"],viewport:[innerWidth,innerHeight],
        frame:s.store.frame,view:c.matrixWorld.toArray(),fov:c.fov,zoom:c.zoom,
        gl:g.getError(),dim:[g.drawingBufferWidth,g.drawingBufferHeight],
        coarse:matchMedia("(pointer:coarse)").matches,failed:s.info().stream?.failed };
    });
    assert.equal(probe.muted,"1");
    assert.equal(probe.frame,POSTER.startFrame);
    assert.equal(probe.gl,0);
    assert.equal(probe.coarse,phone);
    assert.deepEqual(probe.failed,[]);
    assert.deepEqual(probe.viewport,[width,height]);
    assert.deepEqual(errors,[]);
    const png=await page.screenshot({path:path(name+".png")});
    const record={name,width,height,probe};
    if(name==="portrait"||name==="landscape"){
      const limit=phone?60000:80000;
      // Find a high quality level within the preloader's byte ceiling.
      let lo=1,hi=96,data;
      const input=await sharp(png).removeAlpha().resize(width,height).raw().toBuffer();
      while(lo<=hi){
        const q=Math.floor((lo+hi)/2);
        const bytes=await sharp(input,{raw:{width,height,channels:3}}).webp({quality:q,effort:5}).toBuffer();
        if(bytes.length<limit){lo=q+1;data=bytes;record.quality=q;}else hi=q-1;
      }
      assert.ok(data);
      record.bytes=data.length;
      writeFileSync(path(name+".webp"),data);
    }
    trace.push(record);
    writeFileSync(path("views.json"),JSON.stringify(trace,null,2));
    console.log(name,probe.frame,probe.dim,probe.zoom,record.bytes);
  }
  await context.close();
}
try {
  await shoot(false,[["desktop",1920,1080],["wide",1920,800],["tall",1250,1000],["landscape",1640,972]]);
  await shoot(true,[["phone",390,844],["portrait",884,1100]]);
} finally {await browser.close();}
