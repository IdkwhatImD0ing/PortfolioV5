import { DoubleSide, MeshBasicMaterial, type Mesh, type Object3D } from "three";
import { CASCADE_FLOW } from "@/lib/sect/cascade";
import { fallGlsl } from "@/lib/sect/waterfall";
import { cragUniforms } from "../crags";
import { prepareBakedMaterial, SECT_PULL } from "../materials";
import { cascadePillarTier, PILLAR_SURFACE } from "./cascade-pillars";
import { SUMMIT_LAMPS } from "./summit-lamps";
import { PERCH_LIGHT } from "./summit-perch-light";

const faceCoordinates = /* glsl */ `
vec3 faceSpace(vec3 v) {
  vec2 crossLip = vec2(.75939988,.65062418);
  return vec3(dot(v.xz,crossLip),v.y,dot(v.xz,vec2(-crossLip.y,crossLip.x)));
}
vec3 inCleft() {
  return faceSpace(vSectWorld - vec3(214.082,296.005,-1346.046));
}
`;

// The original packed rock is visible below the new fractures and around
// the inscription. Keep its baked paper light and shadow at the moon gate.
const substrate = /* glsl */ `
  {
    vec3 p = inCleft();
    vec2 chart = p.xy + vec2(.43,.82) * p.z;
    float grain = texture2D(tWetNoise, chart * .48).r;
    float stain = texture2D(tWetNoise, chart * vec2(.21,.076)).r;
    float bed = (1.-smoothstep(.79,1.,max(abs(p.x+17.)/47.,abs(p.z-3.)/22.)))
      * smoothstep(-50.,-45.8,p.y) * (1.-smoothstep(4.,14.,p.y));
    float door = 1.-smoothstep(2.4,6.,length(p.xy-vec2(-22.9,-37.)));
    float brush = 1.-smoothstep(1.5,4.2,max(abs(p.x+41.88),abs(p.y+16.2)-7.8));
    float glaze = smoothstep(.39,.69,stain*.76+grain*.24);
    vec3 cool = mix(vec3(.148,.16,.19),vec3(.34,.38,.32),glaze*.67) * (.64+.76*grain);
    vec3 cut = vec3(.43,.46,.48) + vec3(.15)*grain;
    vec3 base = mix(cool,cut,brush);
    outgoingLight *= mix(vec3(1.),base,bed*(1.-door*.82));
    #ifdef CASCADE_PILLARS
      outgoingLight = pillarSurface(p,outgoingLight,vec2(grain,stain));
    #endif
  }
`;

// Both detail tiers keep the hanging ledges together after all the
// other terrain in this primitive. Check this exact boundary before
// omitting them. A re-export keeps its own model if the layout changes.
function retireOldLedges(mesh: Mesh) {
  const geo = mesh.geometry, ix = geo.index, pos = geo.attributes.position;
  if (!ix || ix.count !== 137172 || pos?.count !== 34163) return;
  const end = 105312;
  for (let i = end; i < ix.count; ++i) if (ix.getX(i) < 24233) return;
  mesh.updateWorldMatrix(true, false);
  const m = mesh.matrixWorld.elements;
  if (m[1] !== 0 || m[9] !== 0) return;
  for (let i = 24233; i < pos.count; ++i) {
    const y = m[5] * pos.getY(i) + m[13];
    if (y < 253 || y > 291) return;
  }
  geo.setDrawRange(0, end);
}

// The outer lip of the eastern ridge has two exposed grass triangles.
// At the approach one corner rises 24 m above the next row, detached
// from the rock profile behind it. Lower it to the neighbouring course.
// World x, z, surveyed height and new height. Match all UV duplicates
// and leave later exports with a different terrain profile untouched.
const ridgeLip = [
  [410, -1497.5, 230.97, 205],
  [417.5, -1497.5, 214.71, 192],
  [425, -1482.5, 198.03, 195],
  [432.5, -1467.5, 188.56, 185.2],
] as const;

function dressRidgeLip(mesh: Mesh) {
  const pos = mesh.geometry.attributes.position;
  if (!pos) return;
  mesh.updateWorldMatrix(true, false);
  const m = mesh.matrixWorld.elements;
  if (m[1] || m[2] || m[4] || m[6] || m[8] || m[9] || !m[5]) return;
  const edits: [number, number][] = [];
  let matched = 0;
  for (let i = 0; i < pos.count; ++i) {
    const x = m[0] * pos.getX(i) + m[12];
    if (x < 409.96 || x > 432.54) continue;
    const z = m[10] * pos.getZ(i) + m[14];
    if (z < -1497.54 || z > -1467.46) continue;
    const y = m[5] * pos.getY(i) + m[13];
    for (let j = 0; j < ridgeLip.length; ++j) {
      const [px,pz,py,h] = ridgeLip[j];
      if (Math.abs(x-px) > .04 || Math.abs(z-pz) > .04 || Math.abs(y-py) > .04) continue;
      edits.push([i, (h-m[13])/m[5]]);
      matched |= 1 << j;
    }
  }
  if ((matched & 3) !== 3) return;
  for (const [i,h] of edits) pos.setY(i,h);
  pos.needsUpdate = true;
}

export function shadeHollows(root: Object3D) {
  const tier = cascadePillarTier(root);
  const changed = new Set<MeshBasicMaterial>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    const mat = mesh.material as MeshBasicMaterial;
    if (!mesh.isMesh || !mat?.isMeshBasicMaterial) return;
    if (mat.name === "baked.craft.abode.rock") retireOldLedges(mesh);
    if (mat.name === "baked.abode_A0.detail.ground") dressRidgeLip(mesh);
    if (changed.has(mat) || mat.name !== "baked.abode_A0.detail.rock") return;
    const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    changed.add(mat);
    mat.customProgramCacheKey = () => key() + "|hollows" + (tier ?? "");
    mat.onBeforeCompile = (shader, renderer) => {
      patch.call(mat, shader, renderer);
      if (!shader.uniforms.tWetNoise) return;
      let surface = faceCoordinates;
      if (tier && shader.fragmentShader.includes("sectGrade(")) {
        shader.uniforms.uPillarDay = SECT_PULL.uSectPullAmount;
        shader.uniforms.uHighland = { value: false };
        if (tier === "high") {
          // Live rock uses fifteen fragment samplers before this pass.
          // Keep the scanned fracture normals and reuse the existing
          // noise channel for lichen on this underlying draw.
          const {tSplit,uSplit}=cragUniforms("baked.craft.mirror.rock");
          Object.assign(shader.uniforms,{tSplit,uSplit});
          surface += "#define CLIFF_SCANS\n";
        }
        surface += "#define CASCADE_PILLARS\n" + mineralSurface(false) + PILLAR_SURFACE;
      }
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", surface + "\nvoid main() {")
        .replace("#include <opaque_fragment>", substrate + "\n#include <opaque_fragment>");
    };
  });
}

const varyings = /* glsl */ `
varying vec3 vFaceNormal;
varying vec2 vFace;
`;

const mineralSurface = (lichen:boolean) => /* glsl */ `
uniform bool uHighland;
#ifdef CLIFF_SCANS
  uniform sampler2D tSplit;
  uniform float uSplit;
  ${lichen ? "uniform sampler2D tLichen; uniform float uLichen;" : ""}
#endif

// Bring the measured slopes back to the cliff's tangent plane. The
// vertical joints and the lichen chart dip in different directions.
vec3 faceMineral(vec3 p, vec3 dx, vec3 dy, inout vec3 n, vec2 micro, float seep, float tone) {
  float fissure = .24*(micro.x-.5);
  vec3 colony = vec3(micro.x,.5,.91);
  #ifdef CLIFF_SCANS
    vec3 weight = n*n;
    weight *= weight;
    weight /= max(.0001,weight.x+weight.y+weight.z);
    mat3 strata = mat3(.134,.015,.004, -.012,-.129,.024, -.023,.011,-.151);
    vec3 q = strata*p, gx = strata*dx, gy = strata*dy;
    vec2 warp = .047*(micro.yx-.5);
    vec3 front = textureGrad(tSplit,q.xy+warp,gx.xy,gy.xy).rgb-.5;
    vec3 side = textureGrad(tSplit,q.zy+warp.yx,gx.zy,gy.zy).rgb-.5;
    vec3 top = textureGrad(tSplit,q.xz+warp,gx.xz,gy.xz).rgb-.5;
    fissure += dot(weight,vec3(side.g,top.g,front.g)) * uSplit;
    vec3 slope = weight.z*vec3(front.r,front.b,0.) + weight.x*vec3(0.,side.b,-side.r)
      + weight.y*vec3(top.r,0.,top.b);
    n = normalize(n + (slope - n*dot(n,slope)) * 2.6 * uSplit);
    mat3x2 slopeMap = mat3x2(.084,.017, .013,-.105, -.072,.045);
    ${lichen ? `
      vec3 grass = textureGrad(tLichen, slopeMap*p+warp, slopeMap*dx, slopeMap*dy).rgb;
      colony = mix(colony,grass,uLichen);
    ` : `
      float patchiness = textureGrad(tWetNoise, slopeMap*p+warp, slopeMap*dx, slopeMap*dy).r;
      colony = vec3(.46*micro.y+.54*patchiness, .5+.39*(micro.x-.5), .91);
    `}
  #else
    if (uHighland) {
      mat3x2 layers = mat3x2(.057,.019, .068,-.142, -.125,.021);
      vec2 q = layers*p;
      vec2 gx = layers*dx, gy = layers*dy;
      float bed = textureGrad(tWetNoise,q+micro*.057,gx,gy).r;
      float chip = textureGrad(tWetNoise,q.yx*3.7+.19,3.7*gx.yx,3.7*gy.yx).r;
      float seam = smoothstep(.08,.167,abs(bed-.49+.33*(micro.x-.53)));
      fissure += .57*(bed-.53)+.29*(chip-.48)+.22*(seam-.59);
      colony = vec3(.51*micro.y+.73*chip-.12,.5+.76*(micro.x-.5),.91);
      vec3 slope = vec3(bed-chip,chip-.53,micro.x-bed);
      n = normalize(n + .94 * (slope-n*dot(n,slope)));
    } else {
      // Low uses the resident noise tile. Intersect the beds with two
      // independently dipping cuts so the edge of a ledge still reads
      // as stone when one projection runs parallel to the face.
      mat3x2 beds = mat3x2(.174,.061, -.041,-.187, -.115,.142);
      mat3x2 cuts = mat3x2(-.216,.153, .071,.39, .52,.08);
      mat3x2 sand = mat3x2(.81,-.34, .32,.71, -.43,.17);
      vec2 warp = .11*(micro.yx-.5);
      float bed = textureGrad(tWetNoise,beds*p+warp,beds*dx,beds*dy).r;
      float chip = textureGrad(tWetNoise,cuts*p-warp,cuts*dx,cuts*dy).r;
      float fine = textureGrad(tWetNoise,sand*p+warp,sand*dx,sand*dy).r;
      float crack = 1.-smoothstep(.014,.085,abs(bed-.44+.21*(chip-.52)));
      fissure += .34*(bed-.49)+.24*(chip-.5)+.36*(fine-.49)-.12*crack;
      colony = vec3(.56*micro.y+.44*chip-.07,.5+.32*(fine-.5),.91);
      vec3 slope = vec3(bed-chip,chip-fine,fine-bed);
      n = normalize(n + .97*(slope-n*dot(n,slope)));
    }
  #endif
  float growth = smoothstep(.08,.71,.42*seep + .68*n.y - .58*fissure + .79*(micro.y-.21));
  float moss = growth * smoothstep(.36,.74,colony.x+.19*growth+.18*(micro.y-.5));
  vec3 pigment = mix(vec3(.76,.83,.96),vec3(1.08,.97,.84),smoothstep(-.14,.09,fissure+.04*tone));
  pigment = mix(pigment,vec3(.44,.76,.25),moss*.97);
  float grain = (colony.g-.5)*2.41 + (colony.b-.91)*.58;
  return pigment * exp2(clamp(4.23*fissure + grain, -2.74, 1.63));
}

`;

const rock = /* glsl */ `
uniform float uFaceDay;
${SUMMIT_LAMPS}
${mineralSurface(true)}
${PERCH_LIGHT}
${CASCADE_FLOW}
${fallGlsl()}

// The middle of the three falling sheets follows z+.12 = .77*sqrt(d)
// in the lip frame. Intersect the reflected ray with that parabola.
// Evaluate the travelling pressure front at the hit, so a wet rock
// catches the same surge as the water at the corresponding height.
float reflectedCascade(vec3 p, vec3 R) {
  if (R.z<.045) return 0.;
  float o = p.z+.12;
  float a = R.z*R.z;
  float b = o*R.z+.5*.77*.77*R.y;
  float c = o*o-.77*.77*(.9-p.y);
  float disc = b*b-a*c;
  if (disc<=.0) return 0.;
  float t = (sqrt(disc)-b)/a;
  vec3 q = p+t*R;
  if (t<0. || q.z<-.12 || q.y< -46.2 || q.y>0. || abs(q.x)>5.9) return 0.;
  float depth = .9-q.y;
  float age = sectFallSeconds(depth);
  float released = uWetTime-age;
  float jet = q.x+.76-1.09*sqrt(depth/cascadeDrop);
  jet -= cascadeKick(released,.66*jet).x*spillTravel(age);
  float height = smoothstep(-46.2,-42.,q.y)*(1.-smoothstep(-5.,.1,q.y));
  float cover = (1.-smoothstep(.56,3.54+.022*depth,abs(jet))) * height;
  float wave = textureLod(tWetNoise,vec2(jet*.36,-released*.91),2.3).r;
  return cover * smoothstep(.045,.31,R.z) * smoothstep(.0,.57,t)
    * (.33+1.14*wave) * cascadePulse(released);
}

vec3 paperBounce(vec3 toPaper, vec3 n) {
  float d2 = dot(toPaper,toPaper) + 1.;
  float face = max(0.,dot(toPaper,n)*inversesqrt(d2));
  return vec3(4.65,1.58,.42)*(.24+.76*face)/d2;
}

vec3 abodeFace(vec3 albedo) {
  vec3 p = inCleft();
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 V = normalize(faceSpace(cameraPosition-vSectWorld));
  vec3 f = normalize(cross(dx,dy) + vec3(0.,1e-8,0.));
  vec3 n = normalize(faceSpace(vFaceNormal) + vec3(0.,1e-6,0.));
  if (dot(f,V)<0.) f=-f;
  if (dot(n,f)<0.) n=-n;
  n = normalize(mix(n,f,.62));
  vec2 chart = p.xy+vec2(.28,.51)*p.z;
  vec2 micro = vec2(texture2D(tWetNoise,chart*.45).r,texture2D(tWetNoise,chart*.069).r);
  // Above the bridge the same slate dries in the open wind. Direct
  // moonlight reaches the east face and the strip above each fissure.
  vec3 light = vec3(0.);
  if (uHighland) {
    if (vFace.x>1.5) return perchLight(albedo,dx,dy,f,n,V,micro,vFace.x-2.,vFace.y);
    // A side wall in a cleft sees much less of the sky than a
    // broad face. Take the exposure from the actual triangle before
    // adding the weathered slopes, so it stays stable while flying.
    vec2 center = vSectWorld.x>115. ? vec2(195.,-1649.) : vec2(0.,-1500.);
    vec2 radial = normalize(vSectWorld.xz-center);
    vec3 opening = normalize(faceSpace(vec3(radial.x,.46,radial.y)));
    float open = smoothstep(.06,.82,dot(f,opening));
    vec3 mineral = albedo*faceMineral(p*.58,dx*.58,dy*.58,n,micro,.37*vFace.x,vFace.y);
    vec3 L = faceSpace(normalize(vec3(1839.,1708.,-5940.)-vSectWorld));
    float facing = max(dot(L,n),0.);
    float sky = clamp(.63+.39*n.y,0.,1.);
    float clear = (.18+.82*vFace.x)*(.58+.42*open);
    vec3 ambient = vec3(.186,.232,.29)*(.52+.48*sky);
    vec3 bounced = vec3(.274,.278,.296)*max(dot(n,normalize(vec3(.1,.31,1.))),0.);
    float moon = smoothstep(.17,.93,vFace.y);
    vec3 blue = vec3(.59,.72,.97)*facing*moon;
    vec3 rim = vec3(.006,.008,.014)*pow(1.-clamp(dot(n,V),0.,1.),4.)*moon*facing;
    float split = smoothstep(.04,.63,.81*micro.y+.19*micro.x);
    vec3 lit = mineral*(ambient+bounced+blue)*clear*(.74+.43*split)*(1.+.43*uFaceDay);
    vec3 worldN = vec3(.75939988*n.x-.65062418*n.z,n.y,.65062418*n.x+.75939988*n.z);
    light = lit + rim*clear + mineral*summitLamps(vSectWorld,worldN)*(.34+.66*vFace.x);
  } else {
    // Persistent mineral streaks mark rain paths below a ledge. Only the
    // thin film on them moves. Saturation peaks just above the plunge pool.
    vec2 flow = vec2(p.x+.28*p.z + .43*micro.y,p.y);
    float streak = texture2D(tWetNoise,flow*vec2(.31,.042)).r;
    float path = .77*streak + .23*micro.x;
    float drip = texture2D(tWetNoise,vec2(.61*flow.x+streak,(p.y+.42*uWetTime)*.069)).r;
    float lane = abs(p.x-.23) + (path-.5)*6.7 + (micro.y-.5)*4.4;
    float descent = smoothstep(-.5,13.,-p.y);
    float cloud = 1.-smoothstep(2.9,10.9,lane);
    float plume = 1.-smoothstep(3.,14.,length((p-vec3(0.,-46.,4.8))*vec3(.9,.88,.9)));
    float damp = clamp(descent*cloud + .83*plume + .48*smoothstep(.51,.76,path)*descent,0.,1.);
    float wet = smoothstep(.18,.92,damp-.74*(path-.51));
    vec3 mineral = albedo * faceMineral(p,dx,dy,n,micro,damp,vFace.y);
    mineral *= mix(vec3(1.),vec3(.35,.42,.44),wet);
    // The moon is behind the crag. A broad cool sky key enters from the
    // bridge side. Preserve the platform lamps and the warm cave opening.
    vec3 sky = vec3(.294,.338,.382);
    vec3 key = normalize(vec3(-.85,.71,.37));
    vec3 moon = faceSpace(normalize(vec3(1839.3,1708.2,-5940.5)-vSectWorld));
    float open = vFace.x * smoothstep(-47.8,-42.8,p.y);
    vec3 ambient = sky * (.74+.39*n.y);
    ambient += vec3(.38,.409,.423) * max(dot(n,key),0.);
    ambient += vec3(.43,.55,.78) * max(dot(n,moon),0.) * smoothstep(.09,.81,n.y);
    ambient *= mix(1.,1.43,uFaceDay);
    ambient += paperBounce(vec3(-22.9,-36.4,3.3)-p,n) * 2.4;
    ambient += paperBounce(vec3(-27.1,-39.1,2.1)-p,n) * 2.1;
    ambient += paperBounce(vec3(-6.7,-36.7,8.8)-p,n) + paperBounce(vec3(-14.7,-36.7,8.8)-p,n);
    light = mineral*ambient*(.14+.86*open);
    if (wet>.005) {
      float bead = smoothstep(.32,.67,drip*.46+micro.x*.54);
      // The film breaks up on the grain. Its shallow moving ridges
      // deflect reflections without disturbing the stone beneath.
      vec3 slope = vec3(.37*(micro.x-.5),.26*(drip-.5),.17*(streak-.5));
      vec3 film = normalize(n+(slope-n*dot(slope,n))*(.72+.43*bead));
      vec3 R = reflect(-V,film);
      float F = .021 + .47*pow(1.-clamp(dot(V,film),0.,1.),5.);
      float spray = reflectedCascade(p,R);
      vec3 spec = sky*(.13+.74*max(0.,R.y));
      spec += spray * vec3(.91,1.04,1.18);
      spec += vec3(.57,.62,.71)*pow(max(0.,dot(R,key)),21.);
      light += spec * F * wet * (.28+1.64*bead) * (.41+.59*open);
      light += vec3(.017,.029,.045)*wet*wet*pow(bead,4.)*open;
    }
  }
  return max(vec3(.0),light);
}
`;

export function cliffMaterial(low: boolean, highland = false, firstPerch = 0x7fffffff) {
  const mat = new MeshBasicMaterial({
    name: highland ? "sect.summit.cliff" : "sect.abode.ledges", vertexColors: true, side: DoubleSide,
  });
  prepareBakedMaterial(mat);
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|ledges" + (low ? "|low" : "");
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    shader.uniforms.uFaceDay = SECT_PULL.uSectPullAmount;
    shader.uniforms.uHighland = { value: highland };
    shader.uniforms.uFirstPerch = { value: firstPerch };
    if (!low) Object.assign(shader.uniforms, cragUniforms("baked.craft.mirror.rock"));
    // The appended formation is a separate run of vertices and triangles.
    // Mark its sky channel after unpacking, sharing the same shader and draw.
    shader.vertexShader = varyings + "uniform int uFirstPerch;\nattribute vec2 garden;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      "vFace = garden; if (gl_VertexID>=uFirstPerch) vFace.x+=2.; vFaceNormal = normal;\n#include <project_vertex>",
    );
    const scans = low ? "" : "#define CLIFF_SCANS\n";
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", scans + varyings + faceCoordinates + rock + "\nvoid main() {")
      .replace("vec3 sectGraded = sectGrade( sectTexel );", "vec3 sectGraded = sectGrade(abodeFace(sectTexel * 1.5));")
      .replace("sectWetRock( diffuseColor.rgb, vSectWorld )", "diffuseColor.rgb");
  };
  return mat;
}
