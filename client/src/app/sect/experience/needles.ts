import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, type Object3D, Vector3,
} from "three";
import { glslVec3 } from "@/lib/sect/glsl";
import { SUNSET_DIR } from "@/lib/sect/night-bake";
import { seededRandom } from "@/lib/sect/travel";
import { WIND_GLSL } from "@/lib/sect/wind";
import { shapeGateBough } from "./gate-boughs";
import { prepareBakedMaterial } from "./materials";
import { drawSprays, SPRAY_SIZE } from "./needle-spray";

/** Encode the atlas tile on the mesh so the depth pass sees the same gaps.
 * The two central texel columns either side of the seam are left clear. */
export function setNeedleUV(uv: Uint8Array, shoot: number) {
  // High bits of a multiplicative hash avoid cycling through the variants
  // in step with the three shoots at every socket.
  const id = Math.imul(shoot, 0x9e3779b1) >>> 29;
  const x = (id & 1) * 129, y = ((id >> 1) & 1) * 129;
  const left = id & 4 ? x + 126 : x, right = id & 4 ? x : x + 126;
  const k = shoot * 8;
  uv[k] = uv[k + 4] = left;
  uv[k + 2] = uv[k + 6] = right;
  uv[k + 1] = uv[k + 3] = y;
  uv[k + 5] = uv[k + 7] = y + 126;
}

// Each card is fixed to its branch. Recover the wood and needle directions
// from the UV gradients, so neither lighting nor silhouette follows the eye.
// RGB stores local exposure, needle age (zero for bark) and lateral growth.
const SPRAY_FRAGMENT = /* glsl */ `
  vec4 spray = texture2D( map, vMapUv, -.22 );
  vec3 px = dFdx( vNeedleP ), py = dFdy( vNeedleP );
  vec2 sx = dFdx( vMapUv ), sy = dFdy( vMapUv );
  vec3 across = px * sy.y - py * sx.y;
  vec3 along = py * sx.x - px * sy.x;
  // A nearly edge-on spray can otherwise become a bright straight line.
  // Its UV Jacobian gives aspect + reciprocal aspect and the footprint:
  // fade only long thin projections, preserving small distant shoots.
  float area = sx.x * sy.y - sx.y * sy.x;
  float span = dot( sx, sx ) + dot( sy, sy );
  float edge = smoothstep( 5., 13., span / max( abs( area ), 1e-10 ) )
             * smoothstep( .0025, .028, span );
  // Keep the same alpha cutoff as the shadow pass on single-sample
  // targets. With MSAA, reserve partial coverage for the gaps and tips.
  float width = clamp( fwidth( spray.a ) * .65, .22, .44 );
  float coverage = spray.a * ( 1. - .9 * edge );
  if ( uNeedleAA ) {
    diffuseColor.a = smoothstep( alphaTest - width, alphaTest + width, coverage );
    if ( diffuseColor.a < .045 ) discard;
  } else if ( coverage < alphaTest ) discard;

  vec3 growth = spray.rgb / max( spray.a, .01 );
  vec3 axis = along * inversesqrt( max( dot( along, along ), 1e-16 ) );
  vec3 side = across * inversesqrt( max( dot( across, across ), 1e-16 ) );
  vec3 tip = sign( area ) * ( .71 * axis + ( growth.b * 2. - 1. ) * side );
  vec3 key = ${glslVec3(SUNSET_DIR)};
  vec3 sight = normalize( vNeedleP - cameraPosition );
  float sun = clamp( .36 + .69 * dot( tip, key ) + .35 * tip.y, 0., 1. );
  float fibre = max( 0., 1. - abs( dot( sight, tip ) ) );
  float through = smoothstep( .19, .96, dot( key, sight ) ) * fibre;
  float leaf = smoothstep( .06, .48, growth.g );
  float fresh = smoothstep( .57, .96, growth.g );
  // Preserve the baked shade. Light travels through the green blade,
  // with a warm edge on young growth, but never through the wood.
  vec3 cool = vec3( .67, .92, 1.13 );
  vec3 warm = vec3( 1.19, 1.04, .79 );
  vec3 tint = mix( cool, warm, .18 * fresh + .82 * sun );
  float gloss = growth.r * ( .43 * sun * sun + .74 * through );
  tint += vec3( 1., .81, .39 ) * gloss;
  vec3 wood = vec3( 1.48, .63, .55 );
  diffuseColor.rgb *= mix( wood, tint, leaf ) * ( .16 + 1.34 * growth.r );
`;

// The renderer can share the atlas allocation across groves by source.
// Each streamed set still owns its texture handle for independent disposal.
let spray: DataTexture | undefined;
function needleMap() {
  if (!spray) {
    spray = new DataTexture(drawSprays(), SPRAY_SIZE, SPRAY_SIZE);
    spray.anisotropy = 2;
    spray.magFilter = LinearFilter;
    spray.minFilter = LinearMipmapLinearFilter;
    spray.generateMipmaps = true;
  }
  return spray.clone();
}

/** Blender supplies world-space branch bases, tips and local Cycles light.
 * A single fixed mesh follows the canopy from both sides of the flight. */
export function addNeedles(root: Object3D, time: { value: number }, low: boolean) {
  let encoded = "";
  root.traverse(o => {
    if (typeof o.userData.pineSprays === "string") {
      encoded = o.userData.pineSprays;
      delete o.userData.pineSprays;
    }
  });
  if (!encoded) return;
  const raw = atob(encoded);
  const stride = low ? 32 : 16;
  const sockets = Math.ceil(raw.length / stride);
  if (raw.length % 16 || sockets > 16384) return;
  // Fork into two young shoots at each mature spray. Cap the vertex
  // count so a denser Blender canopy still fits in one 16-bit draw.
  const count = low ? sockets : Math.min(16384, sockets * 3);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const xyz = new Float32Array(count * 12), rgb = new Uint8Array(count * 12);
  const uv = new Uint8Array(count * 8), index = new Uint16Array(count * 6);
  const base = new Vector3(), axis = new Vector3(), side = new Vector3(), branch = new Vector3();
  const facing = new Vector3(0.05, 0.18, 1);
  const random = seededRandom(4567);
  for (let i = 0; i < count; i++) {
    const spread = random();
    const fork = Math.floor(i / sockets);
    const k = stride * (i % sockets);
    for (let j = 0; j < 3; ++j) {
      base.setComponent(j, view.getInt16(k + 2 * j, true) / 256);
      axis.setComponent(j, view.getInt16(k + 6 + 2 * j, true) / 4096);
    }
    shapeGateBough(base);
    let length = axis.length();
    const seed = (bytes[k + 15] / 255) ** 2;
    axis.normalize();
    side.crossVectors(axis, facing);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0).cross(axis);
    side.normalize().applyAxisAngle(axis, (seed - 0.5) * 1.6);
    if (fork) {
      // Grow from a common stem, with opposing forks at different depths.
      // The off-axis fork preserves volume on a sideways flight.
      const hand = fork === 1 ? -1 : 1;
      base.addScaledVector(axis, (0.22 + 0.21 * seed * hand) * length);
      branch.copy(side).applyAxisAngle(axis, 1.12 * (seed - 0.5) + hand * 0.43);
      axis.addScaledVector(branch, hand * (0.58 + seed)).normalize();
      // New growth turns up out of the dense cushions. Stagger the angle
      // and length so their outline stays broken between larger whorls.
      axis.y += -.17 + .62 * spread + .46 * (hand < 0 ? seed : 1 - seed);
      axis.normalize();
      side.crossVectors(axis, facing);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0).cross(axis);
      side.normalize().applyAxisAngle(axis, hand * (0.24 + 1.03 * spread));
      length *= .69 + .46 * random() + hand * (seed - .5) * .51;
    }
    side.multiplyScalar(((fork ? .24 : .34) + .13 * random()) * length);
    for (let v = 0; v < 4; ++v) {
      const tip = v >> 1, right = v & 1, vert = i * 4 + v;
      for (let j = 0; j < 3; ++j) {
        xyz[vert * 3 + j] = base.getComponent(j) + (tip * 1.3 - 0.18) * length * axis.getComponent(j)
          + (right * 2 - 1) * side.getComponent(j);
        const light = (bytes[k + 12 + j] / 255) ** 2;
        const bud = fork ? (j === 1 ? 0.048 : j === 0 ? 0.029 : 0.012) : (j === 1 ? 0.025 : 0.009);
        const lit = light * (0.92 + tip * (0.56 + 0.45 * seed)) + tip * bud;
        rgb[vert * 3 + j] = Math.min(255, Math.round(255 * lit));
      }
    }
    setNeedleUV(uv, i);
    const a = i * 4;
    index.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(xyz, 3));
  geometry.setAttribute("color", new BufferAttribute(rgb, 3, true));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  const mesh = new Mesh(geometry, needleMaterial(time));
  mesh.name = "gate.needles";
  root.add(mesh);
  return mesh;
}

export function needleMaterial(time: { value: number }) {
  const material = new MeshBasicMaterial({
    name: "pine.needles", vertexColors: true, side: DoubleSide, map: needleMap(), alphaTest: 0.435,
    alphaToCoverage: true,
  });
  prepareBakedMaterial(material);
  const aa = { value: true };
  material.onBeforeRender = renderer => {
    // The default framebuffer is antialiased on the direct path. Offscreen
    // passes may have no samples, including low tiers and reflections.
    aa.value = (renderer.getRenderTarget()?.samples ?? 1) > 0;
  };
  const patch = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    patch.call(material, shader, renderer);
    shader.uniforms.uNeedleTime = time;
    shader.uniforms.uNeedleAA = aa;
    shader.vertexShader = WIND_GLSL + "uniform float uNeedleTime;\nvarying vec3 vNeedleP;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       float gust = sectGust(position, uNeedleTime - .08);
       float flutter = 4.62 * uNeedleTime + dot(position, vec3(.45, .3, .14));
       float bend = step(.25, uv.y) - step(.5, uv.y) + step(.75, uv.y);
       transformed.xz += bend * (vec2(-.013, .081) * gust
         + vec2(.028, .016) * (.26 + gust) * sin(flutter));
       vNeedleP = (modelMatrix * vec4(transformed, 1.)).xyz;`,
    );
    shader.fragmentShader = "varying vec3 vNeedleP;\nuniform bool uNeedleAA;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", SPRAY_FRAGMENT)
      .replace("#include <alphatest_fragment>", "");
  };
  material.customProgramCacheKey = () => key + "|tufts2|sprays";
  return material;
}
