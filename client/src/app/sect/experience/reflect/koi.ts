import { BufferGeometry, Mesh, type IUniform, type MeshBasicMaterial, type Object3D } from "three";
import { getNoiseTexture, veilBlending } from "../materials";
import { finishBank, pondBankSteps } from "./bank";
import { registerPool } from "./koi-mirror";
import { KOI_SCALE, KOI_SWIM } from "./koi-swim";
import { KOI_GLAZE, KOI_SLOPE } from "./koi-waves";
import { registerShore } from "./lotus";

const plane = /* glsl */ `
  vec3 planeNormal = cross(dFdx(vPool),dFdy(vPool));
  bool onPool = abs( vPool.y - 249.82 ) < .0006
    && abs(planeNormal.y) > length(planeNormal)*.998
    && distance(vPool.xz,vec2(208.28,-1339.23)) < 8.15;
`;

// A little water transmits the light below it. This pass keeps the
// original submerged geometry, including the actual three exported koi.
// Use the hotspot's material patch for the gold edge, look and fog.
const cover = /* glsl */ `
  vec3 reflected;
  float throughput;
  poolLight(vPool,reflected,throughput);
  diffuseColor.a = 1.-throughput;
  outgoingLight = reflected/diffuseColor.a;
`;

const bed = /* glsl */ `
  if (onPool) discard;
  if (vKoiScale.z>.5) outgoingLight = koiPigment(vPool,normalize(planeNormal+vec3(0.,1e-9,0.)));
`;

// A moved or repacked source that no longer has this particular pool
// still keeps the surface treatment. Leave its own triangles untouched.
const fallback = /* glsl */ `
  if (onPool) {
    vec3 reflected;
    float throughput;
    poolLight(vPool,reflected,throughput);
    outgoingLight = reflected + throughput*vec3(.013,.039,.038);
  }
`;

const swim = /* glsl */ `
  vec3 apparent = koiPosition(vPool);
  // The original primitive is uniformly scaled. Project the refracted
  // vertex but leave the atlas and the picker in the source's frame.
  transformed += (apparent - vPool) * mat3(modelMatrix) / dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
  vPool = apparent;
`;

/** Select only the level water triangles. The original mesh and its
 * bounds remain intact for raycasting. The guard also checks that the
 * surveyed submerged bodies are in the coordinate system we animated. */
function* freeSurface(mesh: Mesh) {
  const original = mesh.geometry;
  const ix = original.index, p = original.attributes.position;
  if (!ix || p?.count !== 19445 || ix.count !== 78936) return;
  mesh.updateWorldMatrix(true, false);
  const m = mesh.matrixWorld.elements;
  if (Math.abs(m[12]-208.285) + Math.abs(m[13]-249.594) + Math.abs(m[14]+1339.234) > .015) return;
  if (m[1] || m[9] || m[0] !== m[5] || m[0] !== m[10] || Math.abs(m[0]-7.6116)>.01) return;
  const mask = new Uint8Array(p.count);
  for (let i = 0; i < p.count; ++i) {
    if (i%4096 === 0) yield;
    if (Math.abs(m[5]*p.getY(i) + m[13] - 249.82) < .0006) mask[i] = 1;
  }
  const chosen: number[] = [];
  let area = 0;
  for (let j = 0; j < ix.count; j+=3) {
    if (j%12288 === 0) yield;
    const a = ix.array[j];
    if (!mask[a]) continue;
    const b = ix.array[j+1], c = ix.array[j+2];
    if (!mask[b] || !mask[c]) continue;
    chosen.push(a,b,c);
    area += (p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a)) - (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
  }
  if (chosen.length !== 840 || Math.abs(.5 * area * m[0]*m[0] - 132.1) > .3) return;
  const geo = new BufferGeometry().setIndex(chosen);
  geo.setAttribute("position", p);
  if (original.attributes.uv) geo.setAttribute("uv", original.attributes.uv);
  geo.boundingSphere = original.boundingSphere?.clone() ?? null;
  return geo;
}

function bindWater(
  target: MeshBasicMaterial, source: MeshBasicMaterial, time: IUniform<number>,
  kind: "water" | "bed" | "flat", reflection?: ReturnType<typeof registerPool>,
) {
  const compile = source.onBeforeCompile.bind(source);
  const key = source.customProgramCacheKey.bind(source);
  const bottom = kind === "bed";
  target.customProgramCacheKey = () => key() + "|koi|" + kind + (reflection ? "|planar" : "");
  target.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.tKoi = { value: getNoiseTexture() };
    shader.uniforms.uKoiTime = time;
    if (reflection) Object.assign(shader.uniforms, reflection);
    const coords = "varying vec3 vPool;\n";
    shader.vertexShader = coords + (bottom ? KOI_SLOPE + KOI_SWIM : "")
      + shader.vertexShader.replace(
        "#include <project_vertex>",
        "vPool = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n" + (bottom ? swim : "") + "\n#include <project_vertex>",
      );
    const block = bottom ? plane + bed : kind === "water" ? cover : plane + fallback;
    shader.fragmentShader = (reflection ? "#define KOI_PLANE\n" : "") + coords + KOI_SLOPE + (bottom ? KOI_SCALE : KOI_GLAZE)
      + shader.fragmentShader.replace("#include <opaque_fragment>", block + "\n#include <opaque_fragment>");
  };
}

export function* dressKoiPoolSteps(
  main: Object3D, hotspots: ReadonlyMap<string, Mesh[]>, time: IUniform<number>, low: boolean,
) {
  const pool = hotspots.get("fact:6");
  if (!pool) return;
  registerShore(main, pool);
  main.add(yield* pondBankSteps(249.82, low, true));
  for (const m of pool) {
    const mat = m.material as MeshBasicMaterial;
    if (!mat?.isMeshBasicMaterial || mat.name.includes("ground") || mat.userData.koi) continue;
    mat.userData.koi = true;
    const water = yield* freeSurface(m);
    if (water) {
      const film = veilBlending(mat.clone());
      film.transparent = true;
      film.forceSinglePass = true;
      film.name = "sect.koi.water";
      bindWater(film, mat, time, "water", low ? undefined : registerPool(main));
      const surface = new Mesh(water, film);
      surface.name = film.name;
      surface.matrixAutoUpdate = false;
      surface.renderOrder = .5;
      surface.raycast = () => {};
      m.add(surface);
    }
    bindWater(mat, mat, time, water ? "bed" : "flat");
  }
}

export function dressKoiPool(...args: Parameters<typeof dressKoiPoolSteps>) {
  finishBank(dressKoiPoolSteps(...args));
}
