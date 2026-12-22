import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import { causeway } from "@/lib/sect/causeway";
import { finishScan } from "./finish-maps";
import { mirrorCrest } from "./rock-outcrops";
import { prepareBakedMaterial, SECT_PULL, type DetailUniforms } from "./materials";

// Bind the shaft's metric coordinates to the stone, so a joint stays the same
// width through the taper. The calibrated fields are in metres, before grade.
const PIER_PARS = /* glsl */ `
varying vec4 vPier;
varying vec4 vShelter;
uniform float uBridgeDay;
#ifdef PIER_DETAIL
  uniform sampler2D tPierStone, tPierNoise;
  uniform float uPierScan, uPierDetail;
#endif
float pierHash(vec2 p) {
  vec3 h = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
vec3 pierFinish(vec3 base) {
  vec3 p = vSectWorld;
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 face = cross(dx,dy);
  vec3 n = face / max(1.e-9,length(face));
  vec3 tangent = cross(n,vec3(0.,1.,0.));
  float day = uBridgeDay;
  vec3 key = vec3(-.94397,.12187,.30671);
  vec3 moon = normalize(vec3(1839.3,1708.2,-5940.5)-p);
  vec2 light = clamp(vShelter.xy,0.,1.);
  vec4 m = clamp(vPier,vec4(-60.,-88.,-60.,0.),vec4(60.,12.,90.,6.));
  bool shaft = abs(m.w-1.) < .5;
  bool toe = m.w > 5.5;
  bool cut = abs(m.w-2.) < .5 || toe;
  bool timber = abs(m.w-3.) < .5;
  vec2 metric = m.xy;
  vec2 width = max(fwidth(metric),vec2(.001));
  float f = 1.-smoothstep(.085,.34,width.y);
  vec3 scan = vec3(0.);
  vec3 noise = vec3(0.);
  vec3 flowField = vec3(0.);
  #ifdef PIER_DETAIL
    // Use gradients of the intact face. Joints, exposed corners and drip
    // marks must never force the pores on adjacent stone into a lower mip.
    vec2 uv = metric * (timber ? vec2(.069,.88) : vec2(.207,-.213));
    vec3 rock = texture2D(tPierStone,uv+vec2(.22,.41)).rgb-.5;
    vec3 seam = texture2D(tPierStone,uv*2.19+vec2(.12,.87)).rgb-.5;
    scan = (rock+.51*seam)*uPierScan*uPierDetail;
    // Deposition follows the wall even on the narrow corner returns.
    float along = .44*p.x+.89*p.z;
    vec2 flow = vec2(along*.13,p.y*.026);
    noise = (texture2D(tPierNoise,flow).bar-.5)*uPierDetail;
    vec2 fall = vec2((p.x-.63*p.z)*.048,p.y*.0083);
    flowField = (texture2D(tPierNoise,fall).bar-.5)*uPierDetail;
  #endif
  float salt = 0.;
  if (shaft || cut) {
    // Signed distance to the nearest bed joint. Variable lift heights,
    // staggered vertical joints, infrequent shorter headers and split stones.
    float seed = floor(p.y-m.y+.5);
    float h = (shaft ? vShelter.z : -m.y*1.62) + .029*noise.x + .117*scan.x;
    float row = floor(h+.5);
    float dv = h-row;
    if (cut) dv -= .21*(pierHash(vec2(row,seed))-.5);
    row -= step(dv,0.);
    float span = mix(.86,1.74,pierHash(vec2(row+seed,62.)));
    float x = m.x / span + 2.*pierHash(vec2(seed+10.,row)) + .09*scan.y+.034*noise.z;
    float block = floor(x+.5);
    float du = x-block-.4*(pierHash(vec2(block+seed,row))-.5);
    block -= step(du,0.);
    vec2 d = vec2(du*span,-dv*(cut ? .62 : .46));
    vec2 aa = width*.59;
    float wear = clamp(.43 + noise.y - 2.81*scan.x + 1.5*scan.y,.0,1.);
    vec2 lip = vec2(.012,.017) + wear*wear*vec2(.026,.036);
    vec2 joint = (1.-smoothstep(vec2(0.),aa+lip,abs(d))) * min(vec2(1.),lip/aa);
    float shadow = max(joint.x,joint.y);
    float id = pierHash(vec2(block,row+seed));
    float tone = pierHash(vec2(block+seed+1.,row*2.));
    vec3 mineral = mix(vec3(.76,.88,1.04),vec3(1.22,1.04,.79),tone);
    float grain = (1.-smoothstep(.13,.45,width.x))*f;
    base *= mix(vec3(1.),mineral*(.77+.46*id),grain);
    base *= 1.-(.24+.32*wear)*shadow*f;
    // Angle the stone into the dark joint. The top of the course below
    // catches a fine sliver of sky. A separate scan supplies split grains.
    vec2 bevel = joint*sign(d);
    vec3 slope = tangent*(.91*scan.y-.38*bevel.x);
    slope.y += .94*scan.z-.47*bevel.y;
    n += f*(slope-n*dot(n,slope));
    n /= max(length(n),.0001);
    base *= exp2(clamp(f*(2.73*scan.x+.67*noise.y),-1.2,.82));
    if (shaft) {
      // A pair of small discharges under the cross-bearer, then darker
      // stone below the two ledges and at each measured ground contact.
      float drop = -m.y;
      // Iron and dark wet stone collect differently on the slow, shaded
      // side of a pier. A broad stain extends across several courses and
      // survives the point at which the fine joints become subpixel.
      float reach = 1.-smoothstep(.28,.69,width.y);
      float section = floor(vShelter.z*.143+seed);
      float ochre = pierHash(vec2(section,seed));
      float band = 1.-smoothstep(.03,.14,abs(fract(vShelter.z*.143)-.5));
      vec3 brick = mix(vec3(.71,.79,.91),vec3(1.33,1.15,.83),ochre);
      float stria = flowField.x*.63+noise.z*.31;
      float streak = smoothstep(.002,.19,stria+.055*m.x);
      base *= mix(vec3(1.),brick*(1.+.136*band-.15*streak),reach*.74);
      base *= exp2(reach*clamp(.93*flowField.y+1.02*noise.y,-.68,.65));
      float drip = abs(m.x)-1.08+.27*noise.x+.15*scan.x;
      float track = vShelter.w*exp(-abs(drip)*4.7)*smoothstep(.61,2.2,drop);
      float damp = track*(.81+.57*noise.y)+.90*exp(-max(0.,m.z)*.47);
      damp += max(.0,noise.x*1.27+noise.y*.62-.21);
      damp += reach*.45*smoothstep(.03,.295,flowField.z+.45*noise.x);
      float recess = exp(-abs(drop-1.02)*4.4)+exp(-abs(drop-4.)*4.4);
      float foot = smoothstep(.21,.68,damp-.95*scan.x-.29*noise.z);
      base *= mix(vec3(1.),vec3(.38,.52,.29),foot);
      base *= 1.-.49*recess-.46*exp(-max(0.,drop)*.54);
      light.x *= 1.-.68*recess;
      salt = clamp(.33*damp,.0,.44);
    } else if (toe) {
      float ground = 1.-smoothstep(-.54,1.28,m.z+.59*noise.z+.24*scan.x);
      float moss = smoothstep(.29,.89,ground+.68*noise.y-1.12*scan.x);
      base *= mix(vec3(1.),vec3(.46,.58,.31),moss);
      base *= 1.-.27*ground;
      light.x *= 1.-.57*ground;
    }
  } else if (timber) {
    base *= exp2(clamp(1.9*scan.x,-.85,.72));
  }
  // Sky access and penumbra were traced through separate sets of rays.
  // Keep the cold diffuse shape in shade, including under the terrace.
  float sky = (.19+.81*light.y)*(.96+.56*n.y);
  vec3 ambient = mix(vec3(.088,.108,.144),vec3(.242,.249,.265),day)*sky;
  vec3 direct = day*max(0.,dot(n,key))*(.042+.958*light.x)*vec3(1.44,.797,.398);
  direct += (1.-day)*vec3(.186,.217,.286)*max(0.,dot(n,moon))*(.39+.61*light.y);
  return max(vec3(0.),base*(ambient+direct)*(1.-salt));
}
`;

function stoneMaterial(detail?: DetailUniforms | null) {
  const mat = new MeshBasicMaterial({ name: "sect.causeway", vertexColors: true });
  prepareBakedMaterial(mat);
  const patch = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (detail ? "|pier-scan" : "|pier");
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    shader.uniforms.uBridgeDay = SECT_PULL.uSectPullAmount;
    if (detail) {
      const finish = finishScan("stone");
      shader.uniforms.tPierStone = finish.tFinishScan;
      shader.uniforms.uPierScan = finish.uFinishScan;
      shader.uniforms.tPierNoise = detail.tSectGroundNoise;
      shader.uniforms.uPierDetail = detail.uSectDetailOn;
    }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 pierMetric;
        attribute vec2 pierLight;
        varying vec4 vPier;
        varying vec4 vShelter;
      `)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float course = floor(pierMetric.w*.125);
        float kind = pierMetric.w-8.*course;
        bool flank = kind==5.;
        vPier = vec4(pierMetric.xyz*.01,flank ? 1. : kind);
        vShelter = vec4(pierLight,course*.0625,flank ? 1. : 0.);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", (detail ? "#define PIER_DETAIL\n" : "") + PIER_PARS + "\nvoid main() {")
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = pierFinish(diffuseColor.rgb);
      `);
  };
  return mat;
}

function masonry(id: string, rev: Record<string, string>, detail?: DetailUniforms | null, proxy = false) {
  const data = causeway(id, rev[id + ".glb.gz"], !!detail && !proxy);
  if (!data) return;
  const g = new BufferGeometry();
  g.setIndex(new BufferAttribute(data.index, 1));
  g.setAttribute("position", new BufferAttribute(data.position, 3));
  g.setAttribute("color", new BufferAttribute(data.color, 3, true));
  g.setAttribute("pierMetric", new BufferAttribute(data.metric, 4));
  g.setAttribute("pierLight", new BufferAttribute(data.light, 2, true));
  g.computeBoundingBox();
  g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
  const mesh = new Mesh(g, stoneMaterial(detail));
  mesh.name = "sect.causeway." + id;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** One static indexed draw per streamed bridge. The set owns the buffers and
 * participates in the normal warm-up, reflection, shadows and disposal. */
export function addCauseway(
  root: Object3D, id: string, rev: Record<string, string>, detail?: DetailUniforms | null,
  proxies?: Map<string, Mesh[]>,
) {
  if (id === "global") {
    // The first gate frames all seven mirror piers and the adjoining forge
    // pavilion before their full sets arrive. Keep the shader, omit small cuts.
    for (const area of ["mirror", "forge"]) {
      const group = proxies?.get(area);
      if (!group) continue;
      const mesh = masonry(area, rev, detail, true);
      if (!mesh) continue;
      mesh.userData.proxyOf = area;
      group.push(mesh);
      root.add(mesh);
      if (area === "mirror") {
        const surface = new MeshBasicMaterial({ name: "baked.craft.crest.rock", vertexColors: true });
        surface.userData.detail = "rock";
        prepareBakedMaterial(surface, detail);
        const crest = new Mesh(mirrorCrest(), surface);
        crest.name = "sect.causeway.crest";
        crest.matrixAutoUpdate = false;
        crest.userData.proxyOf = area;
        group.push(crest);
        root.add(crest);
      }
    }
  } else {
    const mesh = masonry(id, rev, detail);
    if (mesh) root.add(mesh);
  }
}
