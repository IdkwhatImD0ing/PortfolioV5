import {
  BufferAttribute, ImageLoader, type IUniform, Mesh, MeshBasicMaterial, type Object3D, SRGBColorSpace, Texture, Vector3,
} from "three";
import { lanternBounceGlsl } from "@/lib/sect/live";
import { WIND_GLSL } from "@/lib/sect/wind";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { GATE_BOUNCE_PARS, gateFittingUniforms } from "./gate-radiance";
import { FITTING_PARS, fittingVertex } from "./gate-fittings";
import { gatePanelChart } from "./gate-panel-chart";
import { finishGateStock } from "./gate-finishing";
import { ENV_GLSL, prepareBakedMaterial, SECT_ENV, SECT_LIVE } from "./materials";
import { GATE_BAY_RETIRED, GATE_SHADE as silk, getGateBayGeometry } from "./gate-bay-geometry";
import { ARM_BORDER } from "./ridge-soffit";

export { getGateBayGeometry } from "./gate-bay-geometry";

const plate = "/sect/fx/gate-beams.webp?v=9a9900b17745";
const lowPlate = "/sect/fx/gate-beams-low.webp?v=6093b518c897";

// Loose silk lags the blossom gust. The drop from the ferrule is in
// model metres, before the outer bays' 83% scale. No part of the shade
// or its bracket moves, and a stopped clock restores the measured pose.
const air = /* glsl */ `
  #ifndef USE_INSTANCING
    if (bay.z==3. && bay.y>2.22 && uTasselTime>.0) {
      float h=clamp((bay.y-2.22)/.61,.0,1.);
      float t=uTasselTime-.14*h;
      float gust=sectGust(position,t);
      float wave=sin(t*3.51+position.x*.88+.72*cos(t*1.17));
      float loose=sin(t*5.45+dot(position.xz,vec2(20.6,21.1)));
      vec2 tip=vec2(-.011,.033)*gust+vec2(.012,.006)*wave*(.51+.63*gust)
                 +vec2(.006,-.005)*loose*h;
      float reach=h*(.28+.72*h)*smoothstep(.0,.58,uTasselTime);
      transformed.xz+=reach*tip;
      transformed.y+=reach*dot(tip,tip)*.83;
    }
  #endif
`;

// Only the front of this mesh changes in gateBoughs. Verify every retiring
// index and transformed vertex before touching its tail. Changed upstream
// layouts keep their complete Cycles version.
function retire(mesh: Mesh) {
  const g = mesh.geometry;
  const ix = g.index?.array, pos = g.attributes.position;
  if (!ix || pos?.count !== 190084 || typeof mesh.userData.pineSprays !== "string") return false;
  const shift = ix.length - 811851;
  if (shift !== 0 && shift !== -8 * (2436 + 242 * 180)) return false;
  mesh.updateWorldMatrix(true, false);
  const ranges = GATE_BAY_RETIRED;
  const p = new Vector3();
  for (const [lo, hi, first, end] of ranges) {
    for (let i = first + shift; i < end + shift; i++) if (ix[i] < lo || ix[i] >= hi) return false;
    for (let i = lo; i < hi; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const a = Math.abs(p.x);
      if (p.z < 12.09 || p.z > 13.33 || p.y < 46.47 || p.y > 59.57 || a > 14.1) return false;
      if (lo >= 167706 && (Math.min(Math.abs(a - 8.955), Math.abs(a - 13.05)) > .56 || p.y > 51.67)) return false;
    }
  }
  let write = ranges[0][2] + shift;
  let read = write;
  for (const [, , first, end] of ranges) {
    ix.copyWithin(write, read, first + shift);
    write += first + shift - read;
    read = end + shift;
  }
  ix.copyWithin(write, read);
  g.setIndex(new BufferAttribute(ix.subarray(0, write + ix.length - read), 1));
  return true;
}

const finish = /* glsl */ `
  varying vec4 vBay;
  varying vec3 vBayNormal;
  #ifndef BAY_COLLAR
    uniform sampler2D tBayPaint;
    uniform float uBayPaint;
  #endif
  #ifdef BAY_DETAIL
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
    #ifdef BAY_COLLAR
      uniform sampler2D tGateEnamel;
      uniform float uGateEnamel;
    #endif
  #endif

  // Fade to the mean coverage once a strand is narrower than the pixel.
  float filament(float phase, float radius, float stepSize) {
    float dx = max(.0001, stepSize);
    float line = abs(fract(phase + .5) - .5);
    float coverage = 1. - smoothstep(radius - .5*dx, radius + .5*dx, line);
    return mix(coverage, 2.*radius, smoothstep(.26, .94, dx));
  }

  // Tension scallops, compressed folds under both brass cuffs, and six
  // thicker vertical canes. Keep the phase continuous at the UV seam.
  vec3 baySilk(vec2 uv, vec2 fw, float viewCos, float grain) {
    float u = uv.x * ${silk.ribs.toFixed(1)};
    float du = fw.x * ${silk.ribs.toFixed(1)};
    float ribs = filament(u, ${silk.ribRadius}, du);
    float stay = filament(uv.x * ${silk.stays.toFixed(1)}, ${silk.stayRadius}, fw.x * ${silk.stays.toFixed(1)});
    float ring = filament(uv.y * ${silk.hoops.toFixed(1)}, ${silk.hoopRadius}, fw.y * ${silk.hoops.toFixed(1)});
    float hem = min(uv.y, 1. - uv.y);
    float selvedge = hem + ${silk.scallop} * cos(3.141593 * u) * (1. - smoothstep(.19, .85, du));
    float stitch = 1.-smoothstep(${silk.fold}-.004, ${silk.fold}+.004 + fw.y, abs(selvedge - ${silk.stitch}));
    float edge = clamp(viewCos, .0, 1.);
    float linen = 1. - ${silk.ribOpacity}*ribs - ${silk.stayOpacity}*stay
      - ${silk.hoopOpacity}*ring - ${silk.hemOpacity}*stitch;
    float v = (uv.y - ${silk.centre})*2.;
    float hot = exp(-${silk.falloff}*v*v) * (.17 + .83*edge) * smoothstep(.009,.14,hem);
    // Keep the red core on the soft part of the frame curve. A source
    // above the shoulder makes a dark rib look brighter than the silk.
    // Their relative Rec.709 luminance is .127, as in gateSilkTransmission.
    vec3 fire = mix(vec3(.36516,.028,.005), vec3(1.12,.722,.24), hot*hot);
    fire *= (.69 + .31*edge) * linen * (.9 + .1*smoothstep(.09,.19,selvedge));
    return max(vec3(0.), fire*(1.+.29*grain));
  }

  // Repeating angular fret between the rounded lips of the seat. Analytic
  // coverage keeps the fine gilt line from crawling at approach distance.
  float keyFret(vec2 uv, vec2 fw) {
    vec2 p = vec2((fract(uv.x)-.5)*2.55, uv.y-.5);
    p *= p.x < 0. ? -1. : 1.;
    float line = min(max(abs(p.y-.32), .15-p.x), max(abs(p.x-.15), abs(p.y)-.32));
    line = min(line, max(abs(p.y+.32), abs(p.x-.545)-.395));
    line = min(line, max(abs(p.x-.94), abs(p.y+.131)-.189));
    line = min(line, max(abs(p.y-.058), abs(p.x-.72)-.22));
    line = min(line, max(1.275-p.x, abs(p.y)-.32));
    float dx = max(.001, max(2.55*fw.x, fw.y));
    float shape = 1.-smoothstep(.05-.5*dx,.05+.5*dx,line);
    return mix(shape,.237,smoothstep(.22,.65,dx));
  }

  // Finely scored borders and teardrop-shaped gilding in each scallop.
  float cuff(vec2 uv, vec2 fw) {
    vec2 p = vec2((fract(uv.x+.5)-.5)*2.3,uv.y-.51);
    float bud = length(vec2(p.x*(1.26+.77*p.y), p.y));
    float line = min(abs(bud-.225), abs(min(uv.y,1.-uv.y)-.117));
    float dx = max(.001,max(fw.x*2.3,fw.y));
    float score = 1.-smoothstep(.041-.5*dx,.041+.5*dx,line);
    float dotMask = 1.-smoothstep(.082-.5*dx,.082+.5*dx,bud);
    return mix(.67*score+dotMask,.145,smoothstep(.22,.68,dx));
  }

  vec3 bayLight(vec3 base, vec3 p, vec3 n, vec4 bay) {
    vec2 fw = fwidth(bay.xy);
    vec3 eye = normalize(cameraPosition - p);
    float nv = clamp(dot(n, eye), 0., 1.);
    float metal = 1.-step(.25, abs(bay.z - 1.));
    float shade = 1.-step(.25, abs(bay.z - 2.));
    float fibres = 0.;
    vec3 relief = vec3(.0);
    #ifndef BAY_COLLAR
      vec4 pigments = texture2D(tBayPaint, bay.xy);
      float mask = (1.-step(.25, abs(bay.z - 4.))) * uBayPaint;
      float fret = (1.-step(.25,abs(bay.z-5.))) * keyFret(bay.xy,fw);
      float roll = smoothstep(.21,.56,abs(bay.x-.5));
      float stripe = abs(bay.y-.318-.327*roll);
      float span = max(.001,max(fw.x,fw.y));
      float band = 1.-smoothstep(.073-.5*span,.073+.5*span,stripe);
      fret += step(6.5,bay.z) * mix(band,.14,smoothstep(.37,.78,span));
      metal += mask * clamp((pigments.a-.25)*1.33333, .0, 1.) + .75*fret;
      base = mix(mix(base, pigments.rgb, mask), vec3(.64,.322,.071), fret);
      ${ARM_BORDER}
      fibres = (1.-step(.25, abs(bay.z - 3.))) * filament(bay.x*14., .124, fw.x*14.);
    #else
      float inlay = step(5.5,bay.z) * cuff(bay.xy,fw);
      base = mix(base,vec3(.73,.37,.081),inlay);
      metal += .86*inlay;
      #ifdef BAY_DETAIL
        // One hand-bent cell follows each swell in the turned ring. The
        // coordinate winds twelve times and closes behind the shaft.
        vec4 cell = texture2D(tGateEnamel,bay.xy+vec2(.5,.0));
        float glass = step(5.5,bay.z)*uGateEnamel*uGateMembers;
        vec3 enamel = mix(vec3(.003,.009,.014),vec3(.018,.137,.175),cell.a);
        enamel = mix(enamel,vec3(.046,.202,.164),smoothstep(.46,.86,cell.a));
        base = mix(base,mix(enamel,vec3(.653,.319,.058),cell.b),glass);
        metal = mix(metal,.92*cell.b,glass);
        // The tangent follows the turned profile, even at the seam.
        vec3 t = vec3(n.z,.0,-n.x);
        t *= inversesqrt(max(dot(t,t),.0001));
        vec2 slope = (cell.rg-.5)*1.97;
        relief = glass*(slope.x*t+slope.y*cross(n,t));
      #endif
    #endif
    float grain = 0., polish = 0., shadow = 0., tarnish = 0.;
    #ifdef BAY_DETAIL
      // Wood runs along the beam. The red channel is a separate isotropic
      // scan, useful for tarnish and hammer marks without wood fibres.
      vec2 plank = vec2(p.y+.6*p.z, p.x-.35*p.z);
      vec3 marks = texture2D(tFinishScan, plank * vec2(.39,.182)).rgb - .5;
      vec3 fine = texture2D(tFinishScan, mat2(.67,.49,-.49,.67)*plank*1.55).rgb - .5;
      float mottling = marks.r + .76*fine.r;
      grain = uFinishScan * mix(marks.g+.47*fine.g, mottling, max(metal,shade));
      polish = uFinishScan * (marks.b + .68*fine.r);
      tarnish = metal * smoothstep(.104,.29,-grain+.27*polish);
      #ifdef BAY_COLLAR
        // Hard-water traces at the top lip, oxide in the scored metal,
        // a polished lower rim where the turn protrudes from the post.
        float margin=min(bay.y,1.-bay.y);
        float seam=1.-smoothstep(.0,.18,margin+.075*mottling);
        float oxide=smoothstep(.065,.273,-mottling+.42*marks.b+.104*seam);
        float wet=glass*(1.-cell.b);
        grain=mix(grain,mottling*1.34+.29*fine.b,glass);
        polish+=.204*seam+.17*oxide-.098*wet;
        tarnish=max(tarnish,metal*oxide*.86*uFinishScan);
        base*=exp2(-.44*seam-.47*oxide-.13*wet);
        relief+=uFinishScan*(.117*fine+.097*marks)*(.43+.75*metal);
      #endif
      shadow = cragUmbra(p,n);
    #else
      // Low has no live shadow map. The plinths see the open terrace,
      // while each upper member sits under a projecting roof.
      shadow = mix(.15,.76,smoothstep(44.,47.,p.y));
    #endif
    base = mix(base,vec3(.052,.107,.075),.66*tarnish);
    metal *= 1.-.81*tarnish;
    float ao = clamp(bay.w * (1. - .38*fibres), .0, 1.3);
    #ifdef BAY_DETAIL
      vec2 boardDx = fwidth(vBoard);
      float weight = uGateMembers*uGateTransport*uSectLiveMix *
        (1.-smoothstep(uSectLiveBlend.x,uSectLiveBlend.y,length(p.xz-uSectLiveCentre.xz)));
      if (vBoard.x>.0) weight*=uGateBoards;
    #endif
    vec3 l = uSectEnvSunDir;
    float facing = max(.0, dot(n,l));
    float sun = (.94 - .90*shadow) * facing;
    vec3 sky = vec3(.288,.332,.398)*(.75+.39*n.y);
    #ifdef BAY_DETAIL
      if (weight<1.) sky = gateDetailLight(sky,p,n);
    #endif
    vec3 direct = vec3(1.,.659,.36)*sun;
    vec3 c = base * (sky + direct) * ao * exp2(grain*1.4) * (1.-.42*metal);
    // Smoothly carry the real sky over the mouldings. The field colour
    // tints the reflected light on the metal but not on the varnish.
    vec3 r = normalize(reflect(-eye,n) + vec3(polish,grain,0.) * (.021+.093*metal));
    float fresnel = pow(1. - nv, 5.);
    float rough = clamp(.74-.24*metal+.39*polish+.16*tarnish,.28,.9);
    vec3 broad = sky * mix(.24, 1.1, smoothstep(-.34,.46,r.y));
    vec3 spec = mix(sectEnvSky(r, rough), broad, .29+.52*rough) + .68*sectEnvSun(r, rough)*sun;
    vec3 bright = mix(vec3(.025), base*(.62+.29*grain) + .28*sqrt(max(base,vec3(0.))), metal);
    c += spec * mix(bright,vec3(.68),fresnel) * ao;
    c = sectGrade(max(c, vec3(0.)));
    float spill = min(1., .33 + .67*ao) * (1.-uGateTransport);
    c = mix(c, sectLanternBounce(c,p), spill);
    #ifdef BAY_DETAIL
      if (weight>.0 && shade<.5) {
        vec3 measured = fittedLight(base,p,n,eye,metal,grain,polish,tarnish,ao,boardDx,relief);
        c = mix(c,sectGrade(measured),weight);
      }
    #endif
    #ifndef BAY_COLLAR
      // The fallback light uses screen derivatives. Finish it before
      // selecting the emissive silk, including at silhouette pixels.
      c = mix(c,baySilk(clamp(bay.xy,0.,1.),fw,nv,grain),shade);
    #endif
    return c;
  }
`;

function pigmentMap(mat: MeshBasicMaterial, low: boolean) {
  const tex = new Texture();
  const ready = { value: 0 };
  tex.colorSpace = SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = low ? 2 : 4;
  tex.name = "gate.mineral.paint";
  // collectTextures and disposeObjects own textures on the material itself.
  Object.assign(mat, { beamPaint: tex });
  let disposed = false;
  tex.addEventListener("dispose", () => { disposed = true; });
  if (typeof document !== "undefined") new ImageLoader().load(low ? lowPlate : plate, image => {
    if (disposed) return;
    tex.image = image;
    tex.needsUpdate = true;
    ready.value = 1;
  });
  return { tBayPaint: { value: tex }, uBayPaint: ready };
}

export function gateJoineryMaterial(low: boolean, collar = false, airTime?: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name: collar ? "gate.bronze" : "gate.joinery", vertexColors: true });
  prepareBakedMaterial(mat);
  const pigments = collar ? null : pigmentMap(mat, low);
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (low ? "|gateBayLow" : "|gateBay") + (collar ? "|surface-metal-collar" : "");
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    Object.assign(shader.uniforms, SECT_ENV, pigments);
    if (!low) Object.assign(shader.uniforms, SECT_LIVE, finishScan("joinery"), cragShadows(SECT_LIVE), gateFittingUniforms());
    shader.vertexShader = "attribute vec4 bay; varying vec4 vBay; varying vec3 vBayNormal;\n" +
      (low ? "" : fittingVertex(collar)) +
      shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\n vBay=bay; vBayNormal=mat3(modelMatrix)*normal;" + (low ? "" : " fitGate();"));
    if (!low && !collar) {
      shader.uniforms.uTasselTime = airTime ?? { value: 0 };
      shader.vertexShader = WIND_GLSL + "uniform float uTasselTime;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + air);
    }
    const pars = (collar ? "#define BAY_COLLAR\n" : "") + ENV_GLSL
      + (low ? "" : "#define BAY_DETAIL\n#define CRAG_SHADOW\n" + CRAG_PARS);
    const bounce = low ? "const float uGateTransport=0.;\n" : GATE_BOUNCE_PARS + FITTING_PARS;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", pars + lanternBounceGlsl("gate") + bounce + finish + "\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "outgoingLight = bayLight(vColor.rgb, vSectWorld, normalize(vBayNormal), vBay);\n#include <opaque_fragment>");
  };
  return mat;
}

export function addGateBay(root: Object3D, low: boolean, time?: IUniform<number>) {
  let craft: Mesh | undefined;
  root.traverse(o => {
    const mesh = o as Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && mesh.material.name === "baked.craft.gate") craft = mesh;
  });
  if (!craft || !retire(craft)) return;
  const trim = !low && time && (typeof window === "undefined" || !/[?&]gateTrim=0\b/.test(window.location.search));
  const mesh = new Mesh(getGateBayGeometry(low, undefined, trim ? finishGateStock : undefined),
    gateJoineryMaterial(low, false, trim ? time : undefined));
  if (!low) {
    mesh.geometry.setAttribute("gateChart", gatePanelChart(mesh.geometry));
    delete mesh.geometry.userData.gateSamples;
  }
  mesh.name = "gate.joinery";
  mesh.matrixAutoUpdate = false;
  root.add(mesh);
}
