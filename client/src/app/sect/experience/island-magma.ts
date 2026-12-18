import { BufferAttribute, Mesh, MeshBasicMaterial } from "three";
import { glacierEnabled } from "./glacier";
import { island } from "./island-data";

export function magmaEnabled(rev?: Readonly<Record<string, string>>) {
  return glacierEnabled(rev) &&
    !(typeof window !== "undefined" && /[?&]magma=0\b/.test(window.location.search));
}

// The bank coordinate follows the real branching channels on both
// meshes. The outer crust stays fixed. Through the breaks, hotter lava
// travels downhill on the same clock and noise field as the wet rock.
// Apply the radiance after the grade's shoulder, just before fog.
export const MAGMA = /* glsl */ `
vec3 islandMagma(vec3 p, float bank, float baked) {
  vec3 local = p - vec3(320.,281.,-990.);
  float u = dot(local.xz,vec2(.63,.7766));
  float z = dot(local.xz,vec2(.7766,-.63));
  float v = local.y+.11*z;
  float y = v+.79*uWetTime;
  float side = bank*2.-1.;
  float lod = clamp(log2(max(1.,length(cameraPosition-p)*.017)),1.,6.);
  float bend = textureLod(tWetNoise,vec2(.107*u+.041*z,.124*v),lod).r;
  float clinker = textureLod(tWetNoise,vec2(.217*u+.118*bend,.242*v-.133*z),lod+.63).r;
  float rush = textureLod(tWetNoise,vec2(.183*u+.123*side+.17*bend,.051*y),lod-.71).r;
  float skin = textureLod(tWetNoise,vec2(.339*u+.153*side+.21*rush,.164*y),lod+.72).r;
  float edge = abs(side+.42*(bend-.5)+.27*(clinker-.5));
  float flux = .47*rush+.34*skin+.19*bend;
  float heat = 1.-smoothstep(.23,1.09,edge+.36*(clinker-.5));
  float crust = smoothstep(.49,.78,.44*skin+.39*clinker+.17*bend);
  float open = smoothstep(.18,.82,heat+.63*(flux-.46)-.51*crust);
  float core = smoothstep(.39,.82,flux+.2*heat-.33*crust)*open;
  float fire = .83+.17*clamp(baked,0.,1.);
  vec3 coal = vec3(.044,.018,.014)+vec3(.66,.061,.008)*heat;
  vec3 gold = vec3(2.07,.243,.028)+vec3(3.41,1.39,.356)*core;
  return fire*mix(coal,gold,open);
}
`;

// The library atlas has exactly one draw using this molten material.
// Keep the existing material for glow bookkeeping and GPU disposal.
export function temperLava(flow: Mesh) {
  const { geometry, material } = flow;
  if (!(material instanceof MeshBasicMaterial) || material.name !== "baked.library_A0.glow.molten" ||
      geometry.attributes.position?.count !== 2171 || geometry.index?.count !== 3954 ||
      geometry.hasAttribute("aMagmaBank")) return false;
  let hash = 2166136261;
  for (const i of geometry.index.array) hash = Math.imul(hash ^ i, 16777619);
  if (hash !== -2097360839) return false;
  const encoded = atob(island.banks);
  if (encoded.length !== geometry.attributes.position.count) return false;
  const bank = new Uint8Array(encoded.length);
  for (let i = 0; i < bank.length; i++) bank[i] = encoded.charCodeAt(i);
  geometry.setAttribute("aMagmaBank", new BufferAttribute(bank, 1, true));

  const patch = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => key.call(material) + "|magma";
  material.onBeforeCompile = (shader, renderer) => {
    patch.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aMagmaBank;\nvarying float vMagmaBank;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMagmaBank = aMagmaBank;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying float vMagmaBank;\n" + MAGMA + "\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "outgoingLight = islandMagma(vSectWorld,vMagmaBank,sectTexel.r);\n#include <opaque_fragment>");
  };
  material.needsUpdate = true;
  return true;
}
