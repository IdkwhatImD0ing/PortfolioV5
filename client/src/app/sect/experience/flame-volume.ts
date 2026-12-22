/**
 * Fire above a broad vessel. The camera intersects a bounded volume.
 * Integrate the visible column up to solid depth, including when halfway
 * behind a handle. No view-aligned tongues in this pass. Motion is an
 * analytic approximation to a buoyant mixing layer, so jumping on the
 * rail or holding a reduced-motion pose needs no history or warm-up.
 */
import {
  AddEquation, BoxGeometry, CustomBlending, Data3DTexture, LinearFilter, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, ZeroFactor, RepeatWrapping, ShaderMaterial, Vector3, type IUniform,
} from "three";
import type { FireSource } from "@/lib/sect/flames";
import { PLUME_MOTION } from "@/lib/sect/forge-fire";

const SIZE = 32;

/** One period of a four-channel lattice. Hardware trilinear sampling
 * covers eight corners. Seeded, local to this fire, one 128 KiB upload. */
export function heatLattice() {
  const data = new Uint8Array(SIZE*SIZE*SIZE*4);
  let seed = 0x714cf1be;
  for (let i=0; i<data.length; i++) {
    seed ^= seed<<13;
    seed ^= seed>>>17;
    seed ^= seed<<5;
    data[i] = seed>>>24;
  }
  const field = new Data3DTexture(data,SIZE,SIZE,SIZE);
  field.name = "sect.fire.eddies";
  field.minFilter = field.magFilter = LinearFilter;
  field.wrapS = field.wrapT = field.wrapR = RepeatWrapping;
  field.needsUpdate = true;
  return field;
}

const PLUME = /* glsl */ `
uniform highp sampler3D tHeat;
uniform vec3 uBath;
uniform vec3 uCell;
uniform float uTime;
uniform int uSource;
varying vec3 vEntry;

${PLUME_MOTION}

vec4 curlLayer(vec3 p) {
  vec3 a = floor(p), b = p-a;
  b = b*b*(3.-2.*b);
  return textureLod(tHeat,(a+b+.5)/32.,0.)-.5;
}

// The gas just above the lip feeds several fresh sheets into a common
// updraft. Inner folds are advected ahead of the cooler outer layer.
// Turbulence erodes those sheets from both sides before the fuel runs out.
vec3 flameField(vec3 p, float t) {
  float z = p.y;
  float height = max(.0,z);
  p.xz -= vec2(.105,-.037)*height;
  float r = length(p.xz);
  float t0 = t-.4*height;
  vec3 lift = p.yzx*vec3(.486,1.26,1.26);
  lift.x -= t*1.63;
  vec4 core = curlLayer(lift);
  vec2 swirl = core.zw*.86 + forgeDrift(t0);
  p.xz -= swirl*(.31+.195*height);
  // A slower, persistent fuel pattern over the bath localises the roots.
  float root = curlLayer(vec3(p.xz*1.62+.076*height+core.yz*.54,.82*t0)).x;
  vec3 up = p * vec3(2.91,1.18,2.91);
  up.y -= 4.29*t;
  vec4 sheet = curlLayer(up+.55*core.yzw+p.y*.07);
  vec3 fold = vec3(p.z-p.x,1.33*p.y,p.x+p.z)*2.66;
  fold.y -= 11.3*t;
  vec4 torn = curlLayer(fold+1.13*sheet.xyz+.28*core.zxw);
  vec4 fine = curlLayer(fold.zxy*1.87+.82*torn.xyz);
  float shape = length(p.xz + fine.xy*.15);
  float coverage = 1.-smoothstep(2.14,2.74,r+height*.062);
  float mixRatio = .28*core.x + .24*sheet.z + .172*torn.y + .38*root;
  float surge = forgeSurge(t);
  float spread = .30+.11*height;
  float energy = mixRatio+.206+.43*root+surge*.44-
                 .146*height-.073*shape*shape-spread*.12;
  // The brightest layer is thin. At the roots several folds overlap,
  // downstream a few isolated pieces continue to glow as they rise.
  float foldWeight = .46*sheet.x+.49*torn.x-.16*core.z+.28*fine.z;
  float sheetHeat = 1.-smoothstep(.012,.119,abs(.083-energy+.182*foldWeight));
  float reacting = smoothstep(-.047,.08,energy);
  float fuel = (.081+sheetHeat*1.281)*reacting;
  float hot = clamp(.553+.617*energy + .288*sheetHeat + .337*foldWeight-.165*height,.0,1.);
  float smoke = smoothstep(.4,2.8,height)*(1.-smoothstep(.015,.25,energy))*
                smoothstep(-.44,-.005,energy)*(.56+.94*core.y);
  coverage *= smoothstep(-.19,.047,z)*(1.-smoothstep(3.74,4.89,height));
  return vec3(fuel*coverage,hot,smoke*coverage);
}

vec3 incandescence(float x) {
  vec3 coals = vec3(.64,.028,.001);
  vec3 amber = vec3(2.096,.395,.007);
  vec3 white = vec3(4.26,3.12,1.053);
  return mix(mix(coals,amber,smoothstep(.02,.68,x)),white,smoothstep(.673,.883,x));
}

void main() {
  float power = uOn[uSource];
  if (power<.003) discard;
  vec3 d = vEntry-cameraPosition;
  float start = length(d);
  d /= max(start,1.e-4);
  vec3 p = vEntry-uBath;
  vec3 bound = vec3(.0,uCell.y*.5-.12,.0)+sign(d)*uCell*vec3(1.,.5,1.);
  vec3 leave = (bound-p)/(d+mix(vec3(-1e-7),vec3(1e-7),step(vec3(.0),d)));
  float path = min(min(leave.x,leave.y),leave.z);
  if (uHasDepth>.5) {
    float depth = texture2D(tDepth,gl_FragCoord.xy/uResolution).r;
    float stopZ = perspectiveDepthToViewZ(depth,uNear,uFar);
    float dz = dot(d,vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z));
    path = min(path,stopZ/min(-1.e-4,dz)-start);
  }
  if (path <= .009) discard;
  float rate = mix(17.42,3.78,smoothstep(40.,139.,start));
  float stepLength = max(.044,max(path/104.,1./rate));
  // The depth stop can cross many screen pixels in a single march.
  // A common step and a stratified start remove the radial bands that
  // appeared when a truncated ray was repartitioned at each new count.
  vec3 random = fract(floor(gl_FragCoord.xyx)*vec3(.1031,.103,.0973));
  random += dot(random,random.yzx+31.37);
  float noise = fract((random.x + random.y) * random.z);
  float first = (.38+.24*noise)*stepLength;
  float count = (path-first)/stepLength;
  vec3 q = p + first*d;
  vec3 sum = vec3(.0);
  float T = 1.;
  for(int i=0;i<104;i++) {
    if (float(i)>=count || T<.028) break;
    if (dot(q.xz,q.xz)<10.6) {
      vec3 m = flameField(q,uTime);
      float fire = 1.-exp(-m.x*stepLength*1.12);
      float ash = 1.-exp(-m.z*stepLength*.315);
      sum += T * (incandescence(m.y)*fire*1.20 + vec3(.081,.061,.047)*ash);
      T *= (1.-fire)*(1.-ash);
    }
    q += stepLength*d;
  }
  if (T>.999) discard;
  gl_FragColor=vec4(flameAir(sum*power,vEntry), (1.-T)*power);
}
`;

export function volumeFlame(
  s: Extract<FireSource,{ kind:"bed" }>, index: number, max: number,
  uniforms: Record<string,IUniform>, library: string,
) {
  const lattice = heatLattice();
  const cell = new Vector3(3.58,5.28,3.42);
  const material = new ShaderMaterial({
    name: "sect.fire.plume",
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    // Alpha stores veil transmission for the depth effects.
    blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    fog: false,
    uniforms: {
      ...uniforms,
      tHeat: {value:lattice}, uCell: {value:cell}, uBath:{value:new Vector3(...s.base)},
      uSource: {value:index}, uTime: {value:0},
    },
    vertexShader: /* glsl */ `
    varying vec3 vEntry;
    void main(){
      vEntry = (modelMatrix*vec4(position,1.)).xyz;
      gl_Position = projectionMatrix*viewMatrix*vec4(vEntry,1.);
    }`,
    fragmentShader: `uniform float uOn[${max}];\n${library}\n${PLUME}`,
  });
  const geo = new BoxGeometry(2*cell.x,cell.y,2*cell.z);
  const mesh = new Mesh(geo,material);
  mesh.position.set(s.base[0],s.base[1]+cell.y*.5-.12,s.base[2]);
  mesh.name = material.name;
  mesh.renderOrder = 2;
  mesh.updateMatrixWorld();
  material.addEventListener("dispose",()=>lattice.dispose());
  return mesh;
}
