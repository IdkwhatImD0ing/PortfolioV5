/**
 * Local offline cubemaps. Read the actual game scene before screen-space post,
 * including HDR linear colour and metric distance. No runtime probe cameras.
 * PLAYWRIGHT_CORE may point to an external Playwright install.
 * node client/scripts/capture-gate.mjs out-folder [port] [face-size] [probe-index|swords|forge|arena|court|plaque|slip]
 */
import { createRequire } from "node:module";
import { HalfFloatType } from "three";
import { GATE_POSTS, FOOT_Y } from "../src/app/sect/experience/gate-post-geometry.ts";
import fs from "node:fs";
import path from "node:path";

const [folder,port="3201",size="192",solo] = process.argv.slice(2);
const n = Number(size);
if(!folder || !/^\d+$/.test(port) || n<64 || n>512 || !Number.isInteger(n)) throw Error("Bad capture arguments");
const origin="http://127.0.0.1:"+port;
const {chromium} = process.env.PLAYWRIGHT_CORE ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE) : await import("playwright-core");
const swords=solo==="swords";
const forge=solo==="forge";
const arena=solo==="arena" || solo==="court";
const plaque=solo==="plaque";
const slip=solo==="slip";
const frame=slip?1103:plaque?619:arena?516:forge?352:93;
const eyes=slip ? [-9,-3,3,9].map(u=>{
    const x=u-10, d=4.21+35.255-Math.sqrt(35.255**2-u*u);
    return [-125+.73279349*x+.6804511*d,218,-1045-.6804511*x+.73279349*d];
  }) : plaque ? [-8.7,-2.9,2.9,8.7].map(x=>[
    -150+.772726*x+.634739*31.26,144.29,-625-.634739*x+.772726*31.26]) : solo==="court" ? [-1,1].flatMap(x=>[-1,1].map(z=>[-35+9*x,121.23,-485+9*z])) :
  arena ? [122,131,140,149].map(y=>[-63.28427-.03706*(y-144),y,-513.28427-.11158*(y-144)]) :
  forge ? [97.1,99.4,101.7,104.0].map(y=>[107.6764,y,-329.76886]) : swords ? [-16,16].flatMap(x=>[44,47.5,51,54.5].map(y=>[x,y,22])) :
  GATE_POSTS.flatMap(([x,h])=>[.11,.36,.61,.86].map(k=>[x,FOOT_Y+k*(40+h-FOOT_Y),12]));
const dest=path.resolve(folder);
fs.mkdirSync(dest,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[
  "--mute-audio","--enable-gpu","--ignore-gpu-blocklist","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
]});
try {
  const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,serviceWorkers:"block"});
  await context.addInitScript(()=>localStorage.setItem("sect.music.muted","1"));
  await context.route("**/*",r=>{
    const u=new URL(r.request().url());
    return u.origin!==origin || /^\/(?:api|_vercel)\//.test(u.pathname) ? r.abort() : r.continue();
  });
  await context.routeWebSocket(/^(?!ws:\/\/127\.0\.0\.1:\d+\/_next\/)/,ws=>ws.close());
  const page=await context.newPage();
  page.on("pageerror",e=>console.error(e.message));
  page.on("console",m=>{if((m.type()==="error" && !/Failed to load resource/.test(m.text())) || /WEBGL|GL_INVALID/.test(m.text())) console.error(m.text().slice(0,550))});
  await page.goto(origin+"/?debug=1&frame="+frame+"&ui=0&tier=high&gateReflection=0&courtMirror=0&jade=0"+(solo==="court"?"&duel=0":solo==="arena"?"&jian=0":forge?"&relics=0&cauldron=0":""),{waitUntil:"domcontentloaded"});
  await page.waitForSelector("body[data-sect-ready]",{state:"attached",timeout:120000});
  await page.waitForFunction(()=>window.__sect?.gl!=null);
  await page.evaluate(frame=>{
    const {gl,store}=window.__sect;
    store.frameOverride=frame;
    store.reducedMotion=true;
    store.wakeUntil=performance.now()+6000;
    const bind=gl.setRenderTarget.bind(gl);
    gl.setRenderTarget=(rt,...rest)=>{
      if(rt?.texture?.name==="EffectComposer.Buffer")gl.captureTemplate=rt;
      return bind(rt,...rest);
    };
  },frame);
  await page.waitForTimeout(2600);
  await page.waitForFunction(({forge,arena,slip,plaque})=>{
    const {gl,scene,store}=window.__sect;
    if(slip)return gl.captureTemplate && !store.report.live && Math.abs(store.frame-1103)<.01 &&
      window.__sectLive?.status==="live" && scene.getObjectByName("hotspotresume_1");
    if(plaque)return gl.captureTemplate && !store.report.live && Math.abs(store.frame-619)<.01 &&
      window.__sectLive?.status==="live" && scene.getObjectByName("hotspotmission_1");
    if(arena)return gl.captureTemplate && !store.report.live && Math.abs(store.frame-516)<.01 &&
      window.__sectLive?.status==="live" && scene.getObjectByName("hotspotarena_1");
    if(forge)return gl.captureTemplate && !store.report.live && Math.abs(store.frame-352)<.01 &&
      window.__sectLive?.status==="live" && scene.getObjectByName("hotspotforge_5");
    const m=scene.getObjectByName("gate.lacquer");
    return m && gl.captureTemplate && gl.properties.get(m.material)?.uniforms?.uGatePosts?.value===1
      && !store.report.live && Math.abs(store.frame-93)<.01;
  },{forge,arena,slip,plaque});
  const state=await page.evaluate(({n,type,swords,forge,arena,slip,plaque,court})=>{
    const {gl,scene,camera}=window.__sect;
    if(localStorage["sect.music.muted"]!=="1") throw Error("Audio was not muted");
    const post=scene.getObjectByName(slip?"hotspotresume_1":plaque?"hotspotmission_1":arena?"arenabakedA0detailpavingc0":forge?"hotspotforge_5":"gate.lacquer");
    const u=gl.properties.get(post.material).uniforms;
    const RT=gl.captureTemplate.constructor;
    const DT=u.tSectLiveShadow.value?.constructor ?? gl.captureTemplate.depthTexture?.constructor;
    if(!DT)throw Error("Need a depth texture");
    const rt=new RT(n,n,{depthBuffer:true,depthTexture:new DT(n,n),type});
    const result=new RT(n,n,{depthBuffer:false,type});
    const cam=camera.clone();
    cam.near=.69;
    cam.far=2048;
    cam.fov=90;
    cam.zoom=1;
    cam.aspect=1;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    // A single triangle samples both buffers. Reconstruct distance along the
    // ray, including the longer path to the corners of a 90 degree face.
    const g=new post.geometry.constructor();
    // The furnace GLB uses interleaved positions and an ordinary index.
    const Attr=forge||arena||slip||plaque?post.geometry.index.constructor:post.geometry.attributes.position.constructor;
    g.setAttribute("position",new Attr(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
    const mat=new post.material.constructor({depthTest:false,depthWrite:false});
    mat.customProgramCacheKey=()=>"capture-distance";
    mat.onBeforeCompile=shader=>{
      shader.uniforms.rgb={value:rt.texture};
      shader.uniforms.zTex={value:rt.depthTexture};
      shader.vertexShader="varying vec2 st; void main(){st=position.xy*.5+.5;gl_Position=vec4(position,1.);}";
      shader.fragmentShader=`
        varying vec2 st; uniform sampler2D rgb; uniform highp sampler2D zTex;
        void main(){
          float z=texture2D(zTex,st).r;
          float camZ=(.69*2048.)/(2048.-z*(2048.-.69));
          gl_FragColor=vec4(texture2D(rgb,st).rgb,camZ*length(vec3(2.*st-1.,1.)));
        }`;
    };
    const quad=new post.constructor(g,mat);
    quad.frustumCulled=false;
    // The probe sits on the axis. Its own double-sided timber core would
    // obscure the paving and the soffit in both vertical faces. Mask just
    // this column, including its collars. All neighbouring timbers remain.
    // During capture they reflect the sky, never a previous probe.
    const seen=new Set();
    scene.traverse(o=>{
      if(slip) {
        if(o.isMesh && /^hotspotresume/.test(o.name)) o.visible=false;
        return;
      }
      if(plaque) {
        if(o.isMesh && /^hotspotrole/.test(o.name)) o.visible=false;
        return;
      }
      if(arena){
        if(!court && o.isMesh && /^(hotspotarena(_\d+)?|bakedcraftarena)$/.test(o.name)) o.visible=false;
        return;
      }
      // For the bronze legs, body and handles measure the light of the hall
      // and landscape outside. The fire and the mobiles move at runtime.
      if(forge) {
        if(o.isMesh && (/^hotspot(project|forge_[345]$)/.test(o.name) ||
          o.name==="forgebakedA0glowrune_cyan" || o.name==="sect.forgefire"))o.visible=false;
        return;
      }
      const mat=o.material;
      if(!mat || seen.has(mat)) return;
      if (swords ? !mat.customProgramCacheKey().includes("|carving-") :
        !["baked.gate_A0","gate.lacquer","gate.bronze"].includes(mat.name))return;
      seen.add(mat);
      const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
      mat.customProgramCacheKey=()=>key+"|probeHole";
      mat.onBeforeCompile=(shader,renderer)=>{
        prev.call(mat,shader,renderer);
        if(!shader.fragmentShader.includes("varying vec3 vSectWorld;"))return;
        const cut = swords ? "vSectWorld.x*cameraPosition.x>0. && vSectWorld.y>42.58" :
                             "distance(vSectWorld.xz,cameraPosition.xz)<.91 && vSectWorld.y>42.";
        shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
          "if("+cut+") discard;\n#include <opaque_fragment>");
      };
      mat.needsUpdate=true;
    });
    gl.gateStudy={cam,rt,result,quad};
    return {gain:u.uSectLiveGain.value,live:u.uSectLiveExposure.value,ambient:u.uSectLiveAmbient.value,
      sun:u.uSectLiveSunE.value.toArray(), sky:u.uSectSkyOn.value, frame:window.__sect.store.frame,
      motion:window.__sect.ctx.waterfallMaterial.uniforms.uTime.value};
  },{n,type:HalfFloatType,swords,forge,arena,slip,plaque,court:solo==="court"});
  if(state.motion!==0 || !state.sky)throw Error("Unsettled scene");
  console.log(slip?"slip":plaque?"plaque":arena?"arena":forge?"forge":"gate at dawn",state);
  const axes=[];
  for(let i=0;i<eyes.length;i++){
    if(!swords && !forge && !arena && !slip && !plaque && solo!==undefined && +solo!==i)continue;
    const data=await page.evaluate(([eye,n])=>{
      const {gl,scene}=window.__sect,ctx=gl.getContext();
      const {cam,rt,quad,result}=gl.gateStudy;
      const before=gl.getRenderTarget(),auto=gl.autoClear;
      const faces=[],frames=[];
      const at=cam.position.clone();
      gl.autoClear=true;
      try {
        for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
          cam.position.fromArray(eye);
          cam.up.set(0,1-Math.abs(y),-y);
          cam.lookAt(at.set(x,y,z).add(cam.position));
          cam.updateMatrixWorld(true);
          frames.push(cam.matrixWorld.toArray().slice(0,12));
          gl.setRenderTarget(rt);
          gl.render(scene,cam);
          gl.setRenderTarget(result);
          gl.render(quad,cam);
          const values=new Float32Array(n*n*4);
          ctx.readPixels(0,0,n,n,ctx.RGBA,ctx.FLOAT,values);
          const err=ctx.getError();
          if(err)throw Error("Capture error "+err);
          if(values.some(v=>!Number.isFinite(v))) throw Error("Non-finite reflection");
          const bytes=new Uint8Array(new Float16Array(values).buffer);
          let base="";
          for(let p=0;p<bytes.length;p+=16384) base+=String.fromCharCode(...bytes.subarray(p,p+16384));
          faces.push(btoa(base));
        }
      } finally {gl.autoClear=auto;gl.setRenderTarget(before)}
      return {frames,faces};
    },[eyes[i],n]);
    if(!axes.length)axes.push(...data.frames);
    const file=path.join(dest,"probe-"+i+".f16");
    fs.writeFileSync(file,Buffer.concat(data.faces.map(f=>Buffer.from(f,"base64"))));
    console.log("probe",i,eyes[i].map(v=>v.toFixed(2)).join(", "));
  }
  fs.writeFileSync(path.join(dest,"layout.json"),JSON.stringify({n,state,eyes,axes,solo},null,1)+"\n");
} finally {
  await browser.close();
}
