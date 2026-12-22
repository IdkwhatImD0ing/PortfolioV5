import { LinearFilter, NearestFilter, RepeatWrapping, Texture } from "three";
import { loadFinishTexture } from "./finish-image";

// Both the original gate atlas and its removable joinery share these data.
// The fitted export supplies pack-gate-light.mjs and pack-gate-fittings.mjs.
const plate = "/sect/fx/gate-morning.webp?v=a66d69f9f67e";
const previous = "/sect/fx/gate-transport.webp?v=0058c87584e2";
const coating = "/sect/fx/gate-posts.webp?v=ef796a41a4e7";
const lacquer = "/sect/fx/gate-lacquer.webp?v=aa8caf618a40";
const hardware = "/sect/fx/gate-members.webp?v=5a76ae93fe39";
const boards = "/sect/fx/gate-panels.webp?v=6e28ce311407";
const enamel = "/sect/fx/gate-enamel.webp?v=70f43eca29a1";
const reflection = "/sect/fx/gate-radiance.webp?v=ef5fc77b1c6c";
const blade = "/sect/fx/gate-steel.webp?v=58362b81d0a3";
const map = () => ({ value: null as Texture | null });
const posts = {
  tGatePosts: map(),
  uGatePosts: { value: 0 },
  uGateLacquer: { value: 0 },
  tGateReflection: map(),
  uGateReflection: { value: 0 },
  uGateParallax: { value: 1 },
};
const workshop = {
  tGateMembers: map(),
  uGateMembers: { value: 0 },
  tGateBoards: map(),
  uGateBoards: { value: 0 },
  tGateEnamel: map(),
  uGateEnamel: { value: 0 },
};
const light = {
  tGateTransport: map(),
  uGateTransport: { value: 0 },
  uGateBounce: { value: 1 },
};

const steel = {
  tGateReflection: map(),
  uGateParallax: { value: 1 },
  uSteel: { value: 0 },
};

export function bladeUniforms() {
  if (steel.tGateReflection.value || typeof window === "undefined") return steel;
  const q = new URLSearchParams(window.location.search);
  if (q.get("steel") !== "0" && q.get("gateReflection") !== "0") {
    steel.uGateParallax.value = q.get("gateParallax") === "0" ? 0 : 1;
    load(blade, steel.tGateReflection, steel.uSteel);
  }
  return steel;
}

export function gateBounceUniforms() {
  if (light.tGateTransport.value || typeof window === "undefined") return light;
  const query = new URLSearchParams(window.location.search);
  if (query.get("gateLight") === "0") return light;
  light.uGateBounce.value = query.get("gateBounce") === "0" ? 0 : 1;
  load(query.get("gateField") === "0" ? previous : plate, light.tGateTransport, light.uGateTransport);
  return light;
}

export function gatePostUniforms() {
  const state = gateBounceUniforms();
  if (state.tGateTransport.value && !posts.tGateReflection.value) {
    const query = new URLSearchParams(window.location.search);
    if (query.get("gateReflection") !== "0") load(reflection, posts.tGateReflection, posts.uGateReflection);
    posts.uGateParallax.value = query.get("gateParallax") === "0" ? 0 : 1;
  }
  return { ...state, ...posts };
}

export function gateFittingUniforms() {
  return { ...gatePostUniforms(), ...workshop };
}

// High and desktop Medium can share their materials across a tier change.
// Compile with stable uniform slots, then fill the large receiver maps only
// for a canvas with live light. Leave the small reflection used by the sign.
export function enableGateFittings() {
  const state = gatePostUniforms();
  if (!state.tGateTransport.value) return;
  const query = new URLSearchParams(window.location.search);
  if (!posts.tGatePosts.value && query.get("gatePosts") !== "0") {
    posts.uGateLacquer.value = query.get("gateLacquer") === "0" ? 0 : 1;
    load(posts.uGateLacquer.value ? lacquer : coating, posts.tGatePosts, posts.uGatePosts);
  }
  if (!workshop.tGateMembers.value && query.get("gateFittings") !== "0") {
    load(hardware, workshop.tGateMembers, workshop.uGateMembers);
    if (query.get("gatePanels") !== "0") load(boards, workshop.tGateBoards, workshop.uGateBoards);
    if (query.get("gateEnamel") !== "0") load(enamel, workshop.tGateEnamel, workshop.uGateEnamel);
  }
}

function load(url: string, slot: ReturnType<typeof map>, ready: { value: number }) {
  const texture = new Texture();
  texture.name = "sect." + url.split("/").pop()!.split(".")[0];
  texture.flipY = false;
  if (url === reflection || url === blade) {
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
  }
  if (url === hardware) {
    // Vertex addresses have no spatial relationship to adjacent records.
    texture.generateMipmaps = false;
    texture.magFilter = texture.minFilter = NearestFilter;
  }
  if (url === enamel) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 4;
  }
  const fail = () => console.warn("[sect] using original gate illumination");
  loadFinishTexture(url, texture, slot, ready, fail);
}

export function releaseGateFittings() {
  for (const slot of [posts.tGatePosts, workshop.tGateMembers, workshop.tGateBoards, workshop.tGateEnamel]) {
    slot.value?.dispose();
    slot.value = null;
  }
  posts.uGatePosts.value = 0;
  posts.uGateLacquer.value = 0;
  workshop.uGateMembers.value = 0;
  workshop.uGateBoards.value = 0;
  workshop.uGateEnamel.value = 0;
}

export function disposeGateRadiance() {
  releaseGateFittings();
  for (const slot of [light.tGateTransport, posts.tGateReflection, steel.tGateReflection]) {
    slot.value?.dispose();
    slot.value = null;
  }
  posts.uGateReflection.value = 0;
  posts.uGateParallax.value = 1;
  steel.uSteel.value = 0;
  steel.uGateParallax.value = 1;
  light.uGateTransport.value = 0;
  light.uGateBounce.value = 1;
}

const uniforms = /* glsl */ `
uniform sampler2D tGateTransport;
uniform float uGateTransport;
uniform float uGateBounce;
`;

// Direct sun/key visibility stays in the live shader. Only replace its ambient
// term. A mask limits this to the UV window belonging to the gate itself.
const receiver = /* glsl */ `
// The 38 mm members of the ice-crack grille are narrower than one
// lightmap pixel. Address the relief in metres. The board behind it is
// recessed by another 6 cm. Positions match arch.paifang's four wings.
float gateGrille(vec3 p) {
  float x = abs(p.x);
  bool outer = x>11.2;
  vec2 q = abs(vec2(x,p.y) - (outer ? vec2(13.052,50.56) : vec2(8.955,53.2)));
  if (q.x > (outer ? 1.184 : 1.59) || q.y > .723 || p.z<12.178 || p.z>12.272) return 0.;
  return p.z<12.194 ? .18 : 1.;
}
vec3 gateIncident(vec2 uv, vec2 fw) {
  vec2 size = vec2(textureSize(tGateTransport,0));
  vec2 st = vec2(uv.x, uv.y*size.x/size.y);
  float lod = clamp(log2(max(.01, max(fw.x,fw.y)*size.x*.73)),0.,2.);
  vec3 skySilk = textureLod(tGateTransport, st, lod).rgb;
  st.y += .75 * size.x / size.y;
  vec3 indirect = textureLod(tGateTransport, st, lod).rgb;
  return skySilk*skySilk + uGateBounce * indirect*indirect;
}
`;

// At each sample on the 50 cm grid Cycles measures incident irradiance
// for the six axis directions. Bilinear XY, linear Z, squared cosine lobes.
// The shaded side looks out of the wood to avoid leaks across the beam.
export const GATE_BOUNCE_PARS = uniforms + /* glsl */ `
vec3 gateLobe(vec2 st, vec2 texel, float bounce) {
  vec3 skySilk = textureLod(tGateTransport, st * texel, 0.).rgb;
  vec3 indirect = textureLod(tGateTransport, (st + vec2(384.,0.)) * texel, 0.).rgb;
  return 4.*skySilk*skySilk + bounce * indirect*indirect;
}
vec3 gateLobe(vec2 st, vec2 texel) {
  return gateLobe(st,texel,uGateBounce);
}
vec3 gateField(vec2 st, vec2 texel, vec3 n) {
  vec3 row = vec3(0.,2.,4.) + step(n,vec3(0.));
  vec3 w = n*n;
  return gateLobe(st + vec2(row.x*64.,0.), texel)*w.x
       + gateLobe(st + vec2(row.y*64.,0.), texel)*w.y
       + gateLobe(st + vec2(row.z*64.,0.), texel)*w.z;
}
vec3 gateDetailLight(vec3 sky, vec3 p, vec3 n) {
  if (uGateTransport <= .0) return sky;
  vec3 q = (p + n*.23 - vec3(-15.75,44.25,11.))*2.;
  vec2 size = vec2(textureSize(tGateTransport,0));
  vec2 st = clamp(q.xy + .5, vec2(.5), vec2(63.5,31.5));
  float z = clamp(q.z,.0,4.9999);
  st.y += size.y - 192. + floor(z)*32.;
  vec3 incident = mix(gateField(st, 1./size, n),
                      gateField(st+vec2(0.,32.), 1./size, n), fract(z));
  return mix(sky, incident*1.08, uGateTransport);
}
`;

export const GATE_RECEIVER_PARS = GATE_BOUNCE_PARS + receiver;
