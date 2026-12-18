/**
 * three.js material setup for /sect: fog chunk replacement, the lit stand-in tone curve, the look's
 * grade on baked surfaces, the hotspot highlight, alpha-tested tree cards, still water with a
 * reflection, and the custom shaders (sky dome, moon, cloud sea, waterfalls, cloud puffs, mist,
 * light beams).
 * Only reachable through the dynamic import in sect-client.tsx, so three stays off other routes.
 */
import {
  OneFactor,
  BackSide,
  CustomBlending,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  type Mesh,
  Color,
  DataTexture,
  DoubleSide,
  ImageLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  Material,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  ShaderMaterial,
  SrcAlphaFactor,
  SRGBColorSpace,
  Texture,
  UniformsLib,
  UniformsUtils,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
  type IUniform,
  type Object3D,
} from "three";
import { WorkerBitmapLoader } from "./bitmap-decode";
import { nearLeavesGlsl, SHOOT_SIZE, shootTile } from "@/lib/sect/veg-leaves";
import { cardAlphaKind, cardAlphaMapGlsl, cardAlphaTestGlsl, cardFarCutGlsl, cardRimGlsl, cardSpriteBoostGlsl, cardTwigApplyGlsl, cardViewFadeGlsl, isCutoutCard } from "@/lib/sect/card-shading";
import {
  DETAIL_LOOK,
  DETAIL_NOISE,
  detailApplyGlsl,
  detailClass,
  detailGlsl,
  detailProgramKey,
  detailVertexGlsl,
  weatherApplyGlsl,
  weatherGlsl,
  type DetailClass,
} from "@/lib/sect/detail";
import { domeGlsl } from "@/lib/sect/formation";
import {
  AGX_PUNCHY_GLSL,
  fogChunks,
  fogDefines,
  fogLibrary,
  glslFloat,
  glslVec3,
  hexToLinear,
  SECT_FOG_ONCE_DEFINE,
  SCREEN_ADD_GLSL,
  SCREEN_CLIP_GLSL,
  SCREEN_GRADE_GLSL,
  SCREEN_GRADE_PARS,
  type FogConstants,
} from "@/lib/sect/glsl";
import { createLookData } from "@/lib/sect/look-gpu";
import { heartMirrorGlsl, MIRROR_PART } from "@/lib/sect/heart-mirror";
import { lanternBounceGlsl, liveApplyGlsl, liveAtlasOf, liveClassOf, liveParsGlsl, liveSheenGlsl, liveSurfaceNormalGlsl, type LiveClass } from "@/lib/sect/live";
import { gradeGlsl, SECT_LOOK, treeLiftGlsl, treeShadeGlsl, unitTint, type SectLook } from "@/lib/sect/look";
import { FRAME_LOOK, starsGlsl, type FrameLook } from "@/lib/sect/looks";
import { SUNSET_PULL, SUNSET_PULL_APPLY, sunsetPullChunk, sunsetPullData, sunsetPullGlsl, type PullChunk } from "@/lib/sect/night-bake";
import { sandstone } from "./sandstone";
import { cragShadows } from "./crags";
import { clumpField, groundNoise, tilingNoise } from "@/lib/sect/noise";
import {
  CARD_RANGE_MARGIN,
  createBuiltGrid,
  floorTexel,
  foliageGlsl,
  foliageGradeStatements,
  groundGradeStatements,
  growBuilt,
  markBuiltTriangles,
  packRangeAreas,
  rangeGlsl,
  rangeMarginGlsl,
  rockGlsl,
  rockGradeStatements,
  type BuiltGrid,
  type PositionSource,
  type RangeArea,
} from "@/lib/sect/range-look";
import {
  STEAM_BRANCH,
  STEAM_HIDE_STATEMENT,
  steamChurnStatement,
  steamClimbStatement,
  steamVertexGlsl,
  steamVertexStatements,
} from "@/lib/sect/steam";
import type { Vec3 } from "@/lib/sect/types";
import type { WaterSurface } from "@/lib/sect/water";
import { BANK, POND_FIELD, POND_SHORE } from "@/lib/sect/still-pond";
import { CASCADE_FLOW, CASCADE_LIGHT, CASCADE_PROFILE, CASCADE_SHEET } from "@/lib/sect/cascade";
import { GLACIER_SHEET, GLACIER_WIND } from "./glacier-spray";
import { fallGlsl, packWetFalls, selectWetFalls, SHEET, WET, wetArrays, wetRockGlsl, type WetFall } from "@/lib/sect/waterfall";
import { REFLECT } from "./reflect/plan";
import { PAGODA_SHADE } from "./pagoda-light";
import { carvedSurface } from "./carving-light";
import { MISSION_SPILL, SIGN_PARS } from "@/lib/sect/mission-tablet";
import { PAVILION, SLIP_PARS } from "@/lib/sect/jade-slip";
import { disposeFinishMaps, emptySunMap, finishScan } from "./finish-maps";
import { bladeUniforms, disposeGateRadiance, gateBounceUniforms, GATE_RECEIVER_PARS } from "./gate-radiance";
import { STEEL_PROBE } from "@/lib/sect/gate-probe";
import { FORGE_RECEIVER } from "@/lib/sect/forge-shadow";
import { VESSEL_VERTEX, VESSEL_DECODE, VESSEL_PARS } from "@/lib/sect/forge-bronze";
import { BAND_VERTEX, BAND_PARS, GEMS, FOUNDRY_PAVING } from "@/lib/sect/forge-inlay";
import { ORBIT_VIEW } from "./forge-shadow";
import { GATE_COURT_PARS, GATE_COURT_APPLY } from "@/lib/sect/gate-court";
import { COURT_APPLY, COURT_PARS, SEAL_PARS } from "@/lib/sect/court";
import { GUARDIAN_VERTEX, GUARDIAN_DECODE, GUARDIAN_PARS } from "@/lib/sect/guardian";
import { COURT_VIEW } from "./court-mirror";
import { FIRE_REFLECTION, GATE_APPLY, GATE_PARS, MOON_EDGE, SCAN_PARS, TERRACE, forgeTerrace } from "@/lib/sect/surface-response";

let installedKey = "";

/** three's own colour-space step, kept so installFog can guard it again with a new key. */
const THREE_COLORSPACE_FRAGMENT = ShaderChunk.colorspace_fragment;

/** Swaps three's fog shader chunks for the height haze. Call before any material compiles. */
export function installFog(c: FogConstants): void {
  const key = JSON.stringify(c);
  if (key === installedKey) return;
  const chunks = fogChunks(c);
  const target = ShaderChunk as unknown as Record<string, string>;
  target.fog_pars_vertex = chunks.fog_pars_vertex;
  target.fog_vertex = chunks.fog_vertex;
  target.fog_pars_fragment = chunks.fog_pars_fragment;
  target.fog_fragment = chunks.fog_fragment;
  // Where the site's fog chunk follows (SECT_FOG_FOLLOWS, set in fog_pars_fragment) it encodes
  // once at the end, so three's encode before it is skipped. Shaders without the chunk keep it.
  target.colorspace_fragment = `#ifndef SECT_FOG_FOLLOWS
${THREE_COLORSPACE_FRAGMENT}
#endif
`;
  installedKey = key;
}

/**
 * Opts a material whose fragment shader goes
 * on to `#include <fog_fragment>` into the one-conversion fog path on the Low tier (see fogChunks). Gives it
 * a linear copy of the scene fog's colour (three only uploads fogColor, already encoded there),
 * refreshed each draw from scene.fog, which twilight changes.
 */
export function enableFogEncodeOnce(material: ShaderMaterial): void {
  const fogLinear = new Color();
  material.defines = { ...material.defines, [SECT_FOG_ONCE_DEFINE]: "" };
  material.uniforms.uSectFogLinear = { value: fogLinear };
  material.onBeforeRender = (_renderer, scene) => {
    if (scene.fog) fogLinear.copy(scene.fog.color);
  };
}

/**
 * The range look's uniforms (lib/sect/range-look.ts), shared by every material that tells the range
 * from the stops: the areas' anchors and footprints (sectRangeW; until installAreas runs every slot
 * is empty, which reads as all range) and the built mask (sectBuilt: cells under stairs, bridges,
 * piers and terraces, filled as each set is prepared; empty, it protects nothing).
 */
export const SECT_AREAS = {
  uSectAreas: { value: packRangeAreas([]).map((a) => new Vector4(...a)) },
  tSectBuilt: { value: builtTexture(createBuiltGrid([])) },
  uSectBuiltBox: { value: new Vector4(0, 0, 0, 0) },
  // The forest floor's texel and its switch (range-look.ts RANGE_LOOK.floor, setForestFloor).
  uSectFloor: { value: new Vector4(...floorTexel(), 1) },
};

/** Turns the forest floor's lift on or off (?floor=0: the ground under the forests as the bake has it). */
export function setForestFloor(on: boolean): void {
  SECT_AREAS.uSectFloor.value.w = on ? 1 : 0;
}

/** True while the forest floor's lift is on: the grass gives its roots there the same texel (grass.tsx). */
export function forestFloorOn(): boolean {
  return SECT_AREAS.uSectFloor.value.w > 0;
}

let builtGrid: BuiltGrid = createBuiltGrid([]);

function builtTexture(grid: BuiltGrid): DataTexture {
  const tex = new DataTexture(grid.mask, grid.nx, grid.nz, RedFormat, UnsignedByteType);
  tex.name = "sect.built";
  tex.unpackAlignment = 1;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Fills SECT_AREAS from meta.json's areas (anchor, footprint) and starts an empty built mask over them. Call when the meta arrives. */
export function installAreas(areas: readonly RangeArea[]): void {
  packRangeAreas(areas).forEach((a, i) => SECT_AREAS.uSectAreas.value[i].set(...a));
  builtGrid = createBuiltGrid(areas);
  SECT_AREAS.tSectBuilt.value.dispose();
  SECT_AREAS.tSectBuilt.value = builtTexture(builtGrid);
  SECT_AREAS.uSectBuiltBox.value.set(builtGrid.x0, builtGrid.z0, 1 / (builtGrid.nx * builtGrid.cell), 1 / (builtGrid.nz * builtGrid.cell));
}

/** Triangles marked per slice of markBuiltSliced. */
const BUILT_SLICE = 20000;

/**
 * True for an atlas-baked material of something built (range-look.ts RANGE_LOOK.built): not rock or
 * ground, not a tree, card or water, and not vertex-coloured (baked.vc: small trim, and everything
 * far from the path, terrain too).
 */
export function isBuiltMaterial(mat: Material): boolean {
  const b = mat as MeshBasicMaterial;
  if (!b.isMeshBasicMaterial || b.userData?.baked !== true || /^baked\.vc/i.test(b.name)) return false;
  const kind = detailClass(b.userData?.detail);
  if (kind === "rock" || kind === "ground") return false;
  return !/^trees\./i.test(b.name) && !/water|pond/i.test(b.name) && !(b.alphaTest > 0);
}

/** Marks a mesh's upward built triangles in the built mask, yielding every BUILT_SLICE triangles (prepare.ts). */
export function* markBuiltSliced(mesh: Object3D): Generator<void, void, void> {
  const o = mesh as Mesh;
  if (!o.isMesh || !o.geometry) return;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  if (!mats.some(isBuiltMaterial)) return;
  const pos = positionSource(o.geometry.getAttribute("position"));
  if (!pos) return;
  const index = o.geometry.index?.array ?? null;
  const tris = Math.floor((index ? index.length : o.geometry.getAttribute("position").count) / 3);
  mesh.updateWorldMatrix(true, false);
  const e = mesh.matrixWorld.elements;
  const identity = e.every((v, i) => v === (i % 5 === 0 ? 1 : 0));
  for (let t = 0; t < tris; t += BUILT_SLICE) {
    markBuiltTriangles(builtGrid, pos, index, t, Math.min(t + BUILT_SLICE, tris), identity ? null : e);
    yield;
  }
}

/**
 * A position attribute as range-look.ts reads it: plain or interleaved, float or normalized 16-bit
 * (the files' quantized positions; their node matrix holds the scale). Null for anything else.
 */
function positionSource(a: BufferAttribute | InterleavedBufferAttribute | undefined): PositionSource | null {
  if (!a || a.itemSize < 3) return null;
  const inter = (a as InterleavedBufferAttribute).isInterleavedBufferAttribute === true;
  const array = inter ? (a as InterleavedBufferAttribute).data.array : (a as BufferAttribute).array;
  const scale = !a.normalized ? 1 : array instanceof Int16Array ? 1 / 32767 : array instanceof Uint16Array ? 1 / 65535 : array instanceof Int8Array ? 1 / 127 : array instanceof Uint8Array ? 1 / 255 : 0;
  if (!scale) return null;
  return inter
    ? { array, stride: (a as InterleavedBufferAttribute).data.stride, offset: (a as InterleavedBufferAttribute).offset, scale }
    : { array, stride: a.itemSize, offset: 0, scale };
}

/** Grows the new marks and uploads the built mask (once per prepared set). */
export function commitBuilt(): void {
  growBuilt(builtGrid);
  SECT_AREAS.tSectBuilt.value.needsUpdate = true;
}

/** Exposure for lit stand-in materials (Blender: +0.25 stops on AgX Punchy). */
export function standInExposure(stops: number): number {
  return Math.pow(2, stops);
}

/**
 * Blending for what veils the world from the overlay (cloud puffs, mist): colour as normal
 * blending draws it, while the frame's alpha is multiplied by what the veil lets through. The
 * world leaves alpha at 1, so after the overlay it holds how much of the world still shows at
 * each pixel, and the contact shade (post/ao.ts), which belongs to the surfaces underneath, is
 * scaled by it instead of being drawn on top of the mist. Nothing else reads the alpha (the
 * canvas is opaque), and on the Low tier, which has no post pass, it changes nothing.
 */
export function veilBlending<M extends Material>(material: M): M {
  material.blending = CustomBlending;
  material.blendSrc = SrcAlphaFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;
  return material;
}

/** Add radiance without changing the mist transmission stored in alpha. */
export const ADD_LIGHT = {
  blending: CustomBlending,
  blendSrc: SrcAlphaFactor,
  blendDst: OneFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
} as const;

/** Per-frame centre, elevation and effective radius from the moving artifact pick boxes. */
export const FORGE_CASTERS = { value: Array.from({ length: 12 }, () => new Vector4(0, 0, 0, 0)) };

/**
 * Scene depth for soft edges (clouds, mist, beams): the composer's depth texture once it exists.
 * One shared set of uniforms, so every soft material follows the composer without re-wiring.
 */
export const SOFT_DEPTH = {
  tDepth: { value: null as Texture | null },
  uHasDepth: { value: 0 },
  uResolution: { value: new Vector2(1, 1) },
  uNear: { value: 0.5 },
  uFar: { value: 9000 },
};

const SOFT_PARS = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform float uHasDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
// 0 where the fragment touches the geometry behind it, 1 when it is \`len\` metres or more in front.
float sectSoftFade( float fragViewZ, float len ) {
  if ( uHasDepth < 0.5 ) return 1.0;
  float d = texture2D( tDepth, gl_FragCoord.xy / uResolution ).r;
  if ( d >= 1.0 ) return 1.0;
  float sceneZ = perspectiveDepthToViewZ( d, uNear, uFar );
  return smoothstep( 0.0, max( len, 1e-3 ), fragViewZ - sceneZ );
}
`;

/**
 * The sky the page's reflections see (the polished mirror, metal and glaze, the still water): the
 * dome's own uniforms, shared rather than copied (createSkyMaterial hands these objects to the dome),
 * so the sky image arriving and the twilight's colour blend reach every reflection at once.
 */
export const SECT_ENV = {
  tSectSky: { value: null as Texture | null },
  uSectSkyOn: { value: 0 },
  uSectEnvZenith: { value: linear(SECT_LOOK.sky.zenith) },
  uSectEnvMid: { value: linear(SECT_LOOK.sky.mid) },
  uSectEnvHorizon: { value: linear(SECT_LOOK.sky.horizon) },
  uSectEnvSunHorizon: { value: linear(SECT_LOOK.sky.sunHorizon) },
  uSectEnvGradeMix: { value: SECT_LOOK.sky.gradeMix },
  /** The haze colour (the dome's uFogColor). */
  uSectEnvHaze: { value: linear(SECT_LOOK.haze.color) },
  uSectEnvSunDir: { value: new Vector3(-0.94, 0.12, 0.31).normalize() },
  uSectEnvSunColor: { value: linear("#ffbf84") },
  uSectEnvGround: { value: linear(SECT_LOOK.surfaces.ground) },
  uSectEnvMountains: { value: linear(SECT_LOOK.surfaces.mountains) },
};

/**
 * The look's run-time numbers (lib/sect/look-gpu.ts): the haze, the baked surfaces' grade and the
 * frame grade, one array shared by every material that fogs or grades. look-now.ts fills it each
 * frame the journey moves; with its switches off (today's dusk) every shader keeps the numbers it
 * was built with.
 */
export const SECT_LOOK_GPU = {
  uSectLook: { value: createLookData() },
};

/**
 * How far the two night-baked stops are pulled toward the sunset bake (lib/sect/night-bake.ts): 1
 * minus the look's nightBake, set with the look (look-now.ts pushLookGpu). Shared by their materials.
 */
export const SECT_PULL = { uSectPullAmount: { value: 1 } };

/** Each night-baked chunk's fitted terms (night-bake.ts SUNSET_PULL), shared by its materials. */
const PULL_DATA = new Map<PullChunk, { uSectPull: { value: Float32Array } }>();

function pullUniforms(chunk: PullChunk): { uSectPull: { value: Float32Array } } {
  let u = PULL_DATA.get(chunk);
  if (!u) {
    u = { uSectPull: { value: sunsetPullData(SUNSET_PULL[chunk]) } };
    PULL_DATA.set(chunk, u);
  }
  return u;
}

/** The tree cards' warm rim (SECT_LOOK.trees.rim x rimStrength), shared so the journey can move it. */
export const SECT_TREE_RIM = { value: linear(SECT_LOOK.trees.rim).multiplyScalar(SECT_LOOK.trees.rimStrength) };

/** The sky the analytic pond reflection sees near the horizon and overhead (SECT_LOOK.water), shared. */
export const SECT_WATER_SKY = {
  uWaterSkyLow: { value: linear(SECT_LOOK.water.skyLow) },
  uWaterSkyHigh: { value: linear(SECT_LOOK.water.skyHigh) },
};

/**
 * The haze colour (linear) the custom effects fade to: the waterfall mist and spray, the light
 * beams, the furnace mouths, the cranes, birds and butterflies. It is the land's haze (scene.fog's
 * colour, twilight included), shared so the look moves them all at once (scene.tsx applyLookNow,
 * setLookHaze). Until the look sets it, each such material starts it at the colour it was given.
 */
export const SECT_HAZE_COLOR = { value: new Color(SECT_LOOK.haze.color) };

/** True once the look sets the shared haze colour: an effect made later keeps the look's. */
let hazeFromLook = false;

/** The look's haze colour (a hex string or a linear Color) into SECT_HAZE_COLOR, each time the look moves. */
export function setLookHaze(color: string | Color): void {
  SECT_HAZE_COLOR.value.set(color);
  hazeFromLook = true;
}

/** The shared haze uniform (SECT_HAZE_COLOR) for a material's uFogColor, starting at `fogColor` until the look sets it. */
export function sharedHazeColor(fogColor: string): { value: Color } {
  // An effect streaming in while the camera rests must not put today's haze back.
  if (!hazeFromLook) SECT_HAZE_COLOR.value.set(fogColor);
  return SECT_HAZE_COLOR;
}

/**
 * After <fog_pars_fragment> (it uses the haze maths when the material is fogged): the sky along a
 * direction for reflections, and the sun in a surface. The sky is the dome's (createSkyMaterial)
 * without its moving clouds, plus what a reflection sees that the dome hides: a hazy ridge line of
 * far mountains a few degrees up, and a dim ground below the horizon. `blur` (0..1, the surface's
 * roughness) leans on the smooth painted gradient and softens the ridge.
 */
export const ENV_GLSL = /* glsl */ `
uniform sampler2D tSectSky;
uniform float uSectSkyOn;
uniform vec3 uSectEnvZenith;
uniform vec3 uSectEnvMid;
uniform vec3 uSectEnvHorizon;
uniform vec3 uSectEnvSunHorizon;
uniform float uSectEnvGradeMix;
uniform vec3 uSectEnvHaze;
uniform vec3 uSectEnvSunDir;
uniform vec3 uSectEnvSunColor;
uniform vec3 uSectEnvGround;
uniform vec3 uSectEnvMountains;
vec3 sectEnvSky( vec3 d, float blur ) {
  // Held to 1: a reflected ray's y can round to just over 1, and asin of that is not a number.
  float h = clamp( d.y, 0.0, 1.0 );
  float az = atan( d.z, d.x );
  vec3 col;
  if ( uSectSkyOn > 0.5 ) {
    // Explicit level: the water calls this inside a branch (the image has no mipmaps anyway).
    col = textureLod( tSectSky, vec2( az * 0.15915494 + 0.5, asin( h ) * 0.31830989 + 0.5 ), 0.0 ).rgb;
  } else {
    col = mix( uSectEnvHorizon, uSectEnvZenith, sqrt( h ) );
  }
  vec3 sunH = normalize( vec3( uSectEnvSunDir.x, 0.0, uSectEnvSunDir.z ) );
  vec3 dh = normalize( vec3( d.x, 0.0, d.z ) + vec3( 1e-5, 0.0, 0.0 ) );
  // Held to 0..1 (lib/sect/glsl.ts POW_BASE_NOTE): straight away from the sun the dot rounds to just
  // under -1, and pow has no set answer for the negative base that would follow.
  float sunSide = clamp( dot( dh, sunH ) * 0.5 + 0.5, 0.0, 1.0 );
  vec3 grad = mix( uSectEnvHorizon, uSectEnvMid, smoothstep( 0.03, 0.22, h ) );
  grad = mix( grad, uSectEnvZenith, smoothstep( 0.18, 0.75, h ) );
  grad = mix( grad, uSectEnvSunHorizon, pow( sunSide, 4.0 ) * ( 1.0 - smoothstep( 0.0, 0.45, h ) ) );
  col = mix( col, grad, max( uSectEnvGradeMix, blur ) );
  vec3 haze = uSectEnvHaze;
#ifdef USE_FOG
  haze = sectHazeColor( uSectEnvHaze, d );
  col = mix( col, haze, 1.0 - exp( - sectHazeDepth( cameraPosition.y, max( d.y, 0.004 ), 40000.0 ) * SECT_SKY_HAZE ) );
#endif
  float soft = 0.003 + 0.04 * blur;
  float hl = dot( haze, vec3( 0.2126, 0.7152, 0.0722 ) );
  // Far ridges, their height wandering with the bearing; paler (hazier) toward their feet.
  float ridge = 0.045 + 0.028 * sin( az * 3.0 + 1.3 ) * sin( az * 7.0 + 0.4 ) + 0.016 * sin( az * 17.0 + 2.1 ) + 0.006 * sin( az * 43.0 );
  vec3 mtn = uSectEnvMountains * ( hl / max( dot( uSectEnvMountains, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ) );
  col = mix( col, mix( mtn * 0.7, haze, 0.75 - 0.45 * smoothstep( -0.03, ridge, d.y ) ), 1.0 - smoothstep( ridge - soft, ridge + soft, d.y ) );
  // Nearer peaks: the forested pillars round every terrace, dark, rising well above the far ridge
  // here and there with gaps between.
  float pw = sin( az * 5.0 + 0.7 ) * sin( az * 11.0 + 2.3 ) + 0.45 * sin( az * 23.0 + 1.1 ) + 0.3 * sin( az * 61.0 + 0.2 );
  float pillar = 0.13 * pow( max( pw, 0.0 ), 0.6 ) + 0.012 * sin( az * 97.0 ) - 0.012;
  col = mix( col, mix( uSectEnvGround * 1.1, haze * 0.8, 0.32 ), 1.0 - smoothstep( pillar - soft, pillar + soft, d.y ) );
  // Below the horizon: the ground at hand, dim.
  return mix( uSectEnvGround, col, smoothstep( -0.2, -0.02, d.y ) );
}
// The sun seen in a surface of roughness rough (0 polished .. 1 matte): a hot core and a broad sheen.
vec3 sectEnvSun( vec3 r, float rough ) {
  float c = clamp( dot( r, uSectEnvSunDir ), 0.0, 1.0 );
  float p = mix( 2400.0, 30.0, rough );
  return uSectEnvSunColor * ( pow( c, p ) * mix( 24.0, 1.2, rough ) + pow( c, 2.0 + p * 0.015 ) * 0.22 );
}
`;

/** Surfaces the page shades with the sky reflection (SECT_LOOK.surfaces). */
export type SectSurface = "mirror" | "metal" | "glaze" | "iron";

/**
 * The Heart-Mirror's disc (its glowing face's box as fitted for the pond, lib/sect/water.ts
 * discFromBox): set by createWaterUniforms, read by the mirror surface for its convex face. Radius 0
 * until the mirror's area has loaded (the face is then shaded flat).
 *
 * On High and Medium the face also reflects its real surroundings: a cube map captured from just in
 * front of it (reflect/probe.ts sets these): the map, how far it is faded in (0 = the analytic sky
 * alone, as on Low), the capture point, and the face's own plane fitted to its triangles
 * (water.ts discFromTriangles: centre, normal toward the pond, radius).
 */
export const SECT_MIRROR = {
  uSectMirrorC: { value: new Vector3() },
  uSectMirrorN: { value: new Vector3(0, 0, 1) },
  uSectMirrorR: { value: 0 },
  tSectMirrorEnv: { value: null as Texture | null },
  uSectMirrorEnvOn: { value: 0 },
  uSectMirrorEnvP: { value: new Vector3() },
  uSectMirrorEnvC: { value: new Vector3() },
  uSectMirrorEnvN: { value: new Vector3(0, 0, 1) },
  uSectMirrorEnvR: { value: 1 },
};

const MIRROR_PARS = /* glsl */ `
uniform vec3 uSectMirrorC;
uniform vec3 uSectMirrorN;
uniform float uSectMirrorR;
uniform samplerCube tSectMirrorEnv;
uniform float uSectMirrorEnvOn;
uniform vec3 uSectMirrorEnvP;
uniform vec3 uSectMirrorEnvC;
uniform vec3 uSectMirrorEnvN;
uniform float uSectMirrorEnvR;
`;

const MIRROR_FACE = /\.glow\.mirror_face$/i;

/**
 * A baked material's reflective class: what the exporter tagged (extras.sectSurface "metal" or
 * "glaze", in userData after loading) or a hotspot's copy was given (prepare.ts: "iron", look.ts
 * hotspotSurface), or the Heart-Mirror's face by name. Null for the rest, which keep the plain bake.
 */
export function sectSurfaceOf(mat: Material): SectSurface | null {
  const tag = mat.userData?.sectSurface;
  if (tag === "metal" || tag === "glaze" || tag === "mirror" || tag === "iron") return tag;
  return MIRROR_FACE.test(mat.name) ? "mirror" : null;
}

/** Near pine materials (trunks and needle pads, twig cards): lifted toward the far cards' level. */
export function isNearTreeMaterial(mat: Material): boolean {
  return /^trees\.(mesh|needle)\./i.test(mat.name);
}

/** Close foliage and needle tips, retained across quality changes. */
let shoots: DataTexture | undefined;
export function shootTexture(): DataTexture {
  if (!shoots) {
    shoots = new DataTexture(shootTile(), SHOOT_SIZE, SHOOT_SIZE);
    shoots.wrapS = shoots.wrapT = RepeatWrapping;
    shoots.magFilter = LinearFilter;
    shoots.minFilter = LinearMipmapLinearFilter;
    shoots.generateMipmaps = true;
    shoots.needsUpdate = true;
  }
  return shoots;
}

/** The far tree cards (trees.cards.<area>): their shade matches the near pines' (look.ts trees.shade). */
export function isTreeCardMaterial(mat: Material): boolean {
  return /^trees\.cards\./i.test(mat.name);
}

const LUMA_GLSL = "vec3( 0.2126, 0.7152, 0.0722 )";

// The forge's relics orbit as rigid bodies. Keep the finish in their own space, in
// metres after the glTF node's scale decodes its quantised vertex positions. Project
// obliquely so a flat vertical blade has grain on its narrow bevels as well as its face.
const FORGE_VERTEX = /* glsl */ `
  vec3 localMetal = transformed * vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) );
  vSectForgeUv = vec2( localMetal.x + localMetal.z * 0.73, localMetal.y + localMetal.z * 0.17 );
`;
const FORGE_FINISH = /* glsl */ `
    // The same mipmapped noise tile as the cloud sea. Long, fine polishing marks
    // over slower variations in the oxide layer. Let both go before a glint flickers.
    float polish = texture2D( tSectForge, vSectForgeUv * vec2( 1.83, 0.18 ) ).r;
    float tarnish = texture2D( tSectForge, vSectForgeUv * vec2( 0.23, 0.11 ) + vec2( 0.31, 0.76 ) ).r;
    float wear = ( polish * 0.68 + tarnish * 0.32 - 0.5 ) * ( 1.0 - smoothstep( 40.0, 156.0, length( vSectWorld - cameraPosition ) ) );
`;

/**
 * Before <opaque_fragment> in a baked material of reflective class `kind`: the flat face normal (the
 * files carry no normals; derivatives give each triangle's), the view's reflection, Schlick's
 * Fresnel, then the class's mix of bake and reflection (SECT_LOOK.surfaces). The bake's brightness
 * stands in for occlusion: a surface baked dark (in shade, under eaves) sees less sky and no sun.
 * In a material lit live (`live`), the normal map's normal takes over from the face's by the live
 * share (lib/sect/live.ts liveSurfaceNormalGlsl); without it the code is as it always was. Metal
 * and iron keep the face's: the half-size map is wrong on thin pieces (a crescent, a blade), and
 * in a mirror that shows as blotches.
 */
export function surfaceGlsl(kind: SectSurface, s: SectLook["surfaces"] = SECT_LOOK.surfaces, live = false): string {
  const f = glslFloat;
  const head = /* glsl */ `
  {
    vec3 sN = cross( dFdx( vSectWorld ), dFdy( vSectWorld ) );
    sN *= inversesqrt( max( dot( sN, sN ), 1e-30 ) );
    vec3 sV = normalize( vSectWorld - cameraPosition );
    if ( dot( sN, sV ) > 0.0 ) sN = - sN;${live && kind !== "metal" && kind !== "iron" ? liveSurfaceNormalGlsl() : ""}
    vec3 sR = reflect( sV, sN );
    float sF5 = pow( 1.0 - clamp( - dot( sV, sN ), 0.0, 1.0 ), 5.0 );
    float sLum = dot( sectTexel, ${LUMA_GLSL} );
    float sOcc = mix( 0.45, 1.0, smoothstep( 0.02, 0.22, sLum ) );
    float sLit = smoothstep( 0.06, 0.3, sLum );`;
  let body: string;
  if (kind === "mirror") {
    const m = s.mirror;
    const e = REFLECT.mirror.look;
    body = /* glsl */ `
    // A bronze mirror's face is slightly convex: its normal leans outward toward the rim, so the
    // face shows a wide view (sky above, the peaks and ground below) instead of one flat colour.
    vec3 sFaceN = sN;
    vec3 sGlow = outgoingLight * ${f(m.glow)};
    float sEdge = 0.0;
    if ( uSectMirrorR > 0.0 ) {
      vec3 sOff = vSectWorld - uSectMirrorC;
      sOff -= uSectMirrorN * dot( sOff, uSectMirrorN );
      sEdge = length( sOff ) / uSectMirrorR;
      sN = normalize( sN + sOff / uSectMirrorR * ${f(m.convex)} * sign( dot( sN, uSectMirrorN ) + 1e-4 ) );
      sR = reflect( sV, sN );
      sF5 = pow( 1.0 - clamp( - dot( sV, sN ), 0.0, 1.0 ), 5.0 );
    }
    vec3 sF0 = ${glslVec3(hexToLinear(m.f0))};
    vec3 sF = sF0 + ( 1.0 - sF0 ) * sF5;
    outgoingLight = sF * ( sectEnvSky( sR, ${f(m.rough)} ) + sectEnvSun( sR, ${f(m.rough)} ) ) + sGlow;
    // Toward the rim the polish gives way to a darker, browner patina.
    outgoingLight *= mix( vec3( 1.0 ), vec3( 0.62, 0.5, 0.4 ), smoothstep( 0.45, 0.75, sEdge ) );
    if ( uSectMirrorEnvOn > 0.0 ) {
      // The real surroundings (High and Medium): the cube map captured just in front of the face,
      // read along the view reflected off a gently convex face, met with a sphere round the capture
      // point so near things sit where they should; a touch of a blurrier level for the bronze's
      // polish, bronze-tinted by Fresnel, the sun's glint on top, the patina toward the rim.
      vec3 eOff = vSectWorld - uSectMirrorEnvC;
      eOff -= uSectMirrorEnvN * dot( eOff, uSectMirrorEnvN );
      float eEdge = length( eOff ) / uSectMirrorEnvR;
      vec3 eN = normalize( sFaceN + eOff / uSectMirrorEnvR * ${f(e.convex)} * sign( dot( sFaceN, uSectMirrorEnvN ) + 1e-4 ) );
      vec3 eR = reflect( sV, eN );
      vec3 eP = vSectWorld - uSectMirrorEnvP;
      float eB = dot( eP, eR );
      vec3 eDir = eP + eR * ( - eB + sqrt( max( eB * eB - dot( eP, eP ) + ${f(e.parallax * e.parallax)}, 0.0 ) ) );
      vec3 eEnv = mix( texture( tSectMirrorEnv, eDir, ${f(e.bias)} ).rgb, textureLod( tSectMirrorEnv, eDir, ${f(e.hazeLod)} ).rgb, ${f(e.haze)} );
      float eF5 = pow( 1.0 - clamp( - dot( sV, eN ), 0.0, 1.0 ), 5.0 );
      vec3 eF0 = ${glslVec3([...e.f0])};
      vec3 eF = eF0 + ( 1.0 - eF0 ) * eF5;
      vec3 eCol = eF * ( eEnv * ${f(e.gain)} + sectEnvSun( eR, ${f(m.rough)} ) * ${f(e.sun)} ) + sGlow * ${f(e.glow)};
      eCol *= mix( vec3( 1.0 ), vec3( 0.62, 0.5, 0.4 ), smoothstep( ${f(e.patina[0])}, ${f(e.patina[1])}, eEdge ) );
      outgoingLight = mix( outgoingLight, eCol, uSectMirrorEnvOn );
    }`;
  } else if (kind === "metal") {
    const m = s.metal;
    body = /* glsl */ `${FORGE_FINISH}
    // The texel's hue tints the reflectance (gold trim gold, steel grey).
    vec3 sF0 = clamp( mix( vec3( 1.0 ), sectTexel / max( sLum, 1e-4 ), 0.85 ) * ${f(m.f0)}, 0.0, 1.0 );
    vec3 sF = sF0 + ( 1.0 - sF0 ) * sF5;
    // Metal baked dark sits in shade or is dark iron: it sees (and shows) less of the sky.
    float sRough = clamp( ${f(m.rough)} - wear * 0.36, 0.07, 0.46 );
    vec3 sky = sectEnvSky( sR, sRough ) * sOcc * sOcc + sectEnvSun( sR, sRough ) * sLit;
    outgoingLight = outgoingLight * ${f(m.diffuse)} + sF * sky * ( 1.0 + 0.8 * wear );
    ${FIRE_REFLECTION}`;
  } else if (kind === "iron") {
    const i = s.iron;
    body = /* glsl */ `${FORGE_FINISH}
    // Black iron, dull: the bake's light as the shape only (its hue is the grade's slate), pressed
    // to near-black and leaned dark red; a rough oxide's faint sheen of the sky and the sun on top,
    // reddening where the faces turn away (the rounded edges glint dark red against the cliff).
    float iL = dot( outgoingLight, ${LUMA_GLSL} ) * ${f(i.diffuse)};
    vec3 iCol = mix( vec3( iL ), iL * ${glslVec3(unitTint(i.color))}, ${f(i.warmth)} );
    float iF = ${f(i.f0)} + ${f(i.grazing - i.f0)} * sF5;
    vec3 iSheen = iF * ( sectEnvSky( sR, ${f(i.rough)} ) * sOcc * sOcc + sectEnvSun( sR, ${f(i.rough)} ) * sLit );
    iCol *= 1.0 + wear * 0.88;
    iSheen *= 1.0 + wear * 1.6;
    outgoingLight = iCol + iSheen * mix( vec3( 1.0 ), ${glslVec3(unitTint(i.glint.color))}, ${f(i.glint.amount)} * sF5 );`;
  } else {
    const g = s.glaze;
    body = /* glsl */ `
    // A clear coat: what it reflects replaces the bake's diffuse in that share. Far away the sheen
    // softens (one triangle's normal per pixel would shimmer).
    float sF = min( ${f(g.f0)} + ${f(1 - g.f0)} * sF5, ${f(g.max)} ) * ( 1.0 - 0.5 * smoothstep( 150.0, 700.0, length( vSectWorld - cameraPosition ) ) );
    outgoingLight = mix( outgoingLight, sectEnvSky( sR, ${f(g.rough)} ) * sOcc, sF ) + sectEnvSun( sR, ${f(g.rough)} ) * sLit * sF;`;
  }
  return `${head}${body}\n  }`;
}

/**
 * Live light (lib/sect/live.ts, live.tsx): the uniforms every live material shares. One stop is lit
 * live at a time, so one set. live.tsx fills them from the stop's index.json and LIVE_LOOK, points
 * tSectLiveShadow at its shadow map, and ramps uSectLiveMix from 0 (the bake, exactly) to 1. The
 * objects stay the same for the page's life (three keeps a material's uniforms from its last
 * compile, so a material switched back and forth must keep seeing these same objects).
 */
export const SECT_LIVE = {
  uSectLiveMix: { value: 0 },
  uSectLiveSunDir: { value: new Vector3(0, 1, 0) },
  uSectLiveSunE: { value: new Vector3() },
  uSectLiveKeyDir: { value: new Vector3(0, 1, 0) },
  uSectLiveKeyE: { value: new Vector3() },
  uSectLiveAmbient: { value: 1 },
  uSectLiveAmbientIrr: { value: 0 },
  uSectLiveVis: { value: new Vector4(0, 1.5, 8, 1) },
  uSectLiveGraze: { value: new Vector2(0.25, 0.4) },
  uSectLiveClose: { value: new Vector3(0.5, 1, 0) },
  uSectLiveDetail: { value: new Vector4(0, 0.4, 2.5, 0.004) },
  uSectLiveBakeGain: { value: new Vector3(1, 1, 1) },
  uSectLiveBakePost: { value: new Vector3(1, 1, 1) },
  uSectLiveCaps: { value: new Vector2(2.5, 0.25) },
  uSectLiveBounce: { value: new Vector3() },
  uSectLiveGain: { value: 1 },
  uSectLiveExposure: { value: 1 },
  uSectLiveSat: { value: 1 },
  uSectLiveSpecular: { value: 1 },
  uSectLiveCentre: { value: new Vector3() },
  uSectLiveBlend: { value: new Vector2(0, 1) },
  tSectLiveShadow: { value: null as Texture | null },
  tSectLiveShadowB: { value: null as Texture | null },
  uSectLiveShadowOn: { value: 0 },
  uSectLiveShadowMatrix: { value: new Matrix4() },
  uSectLiveShadowMap: { value: new Vector4(1, 1, 0, 0) },
  uSectLiveShadowBias: { value: new Vector4(0, 0, 1, 1) },
  uSectLiveShadowPen: { value: new Vector2(0, 1) },
  tSectLiveSunShadow: { value: null as Texture | null },
  tSectLiveSunShadowB: { value: null as Texture | null },
  uSectLiveSunShadowOn: { value: 0 },
  uSectLiveSunShadowMatrix: { value: new Matrix4() },
  uSectLiveSunShadowMap: { value: new Vector4(1, 1, 0, 0) },
  uSectLiveSunShadowBias: { value: new Vector4(0, 0, 1, 1) },
  uSectLiveSunShadowPen: { value: new Vector2(0, 1) },
  tSectLiveView: { value: null as Texture | null },
  uSectLivePaint: { value: new Vector4(0.5, 0.8, 0.3, 0.05) },
  uSectLiveSurface: { value: new Vector3(1, 4, 1) },
  uSectLiveTiles: { value: new Vector3(0, 0.2, 0.5) },
  uSectLivePaving: { value: new Vector3(0, 0.025, 0) },
};

/** For receivers present while the live session is still preparing or
 * switching. GL validates both comparison samplers even at zero weight. */
export function liveReceiverUniforms() {
  return {
    ...SECT_LIVE,
    tSectLiveShadow: { get value() { return SECT_LIVE.tSectLiveShadow.value ?? emptySunMap(); } },
    tSectLiveSunShadow: { get value() { return SECT_LIVE.tSectLiveSunShadow.value ?? emptySunMap(); } },
  };
}

/** One atlas's live maps (null until live.tsx has them on the GPU). */
export interface LiveAtlasUniforms {
  tSectLiveAlbedo: IUniform<Texture | null>;
  tSectLiveAmbient: IUniform<Texture | null>;
  tSectLiveNormal: IUniform<Texture | null>;
}

const liveAtlasMaps = new Map<string, LiveAtlasUniforms>();

/** The live map uniforms of an atlas (by its key, e.g. gate_A0): made once, kept for the page's life. */
export function liveAtlasUniforms(atlas: string): LiveAtlasUniforms {
  let u = liveAtlasMaps.get(atlas);
  if (!u) {
    u = { tSectLiveAlbedo: { value: null }, tSectLiveAmbient: { value: null }, tSectLiveNormal: { value: null } };
    liveAtlasMaps.set(atlas, u);
  }
  return u;
}

/** A shine class's uniforms. */
export interface LiveClassUniforms {
  uSectLiveSpec: IUniform<Vector4>;
  uSectLiveBump: IUniform<Vector4>;
  uSectLiveLift: IUniform<number>;
}

const liveShine = new Map<LiveClass, LiveClassUniforms>();

/**
 * A shine class's uniforms, set by live.tsx from LIVE_LOOK.classes: (roughness, f0, tint, lacquer),
 * its bumps (1 / size, slope, 1 / size, slope) and how far toward the lamp its shadow lookups
 * start (cloth).
 */
export function liveClassUniforms(cls: LiveClass): LiveClassUniforms {
  let u = liveShine.get(cls);
  if (!u) {
    u = { uSectLiveSpec: { value: new Vector4(0.6, 0.04, 0, 0) }, uSectLiveBump: { value: new Vector4(1, 0, 1, 0) }, uSectLiveLift: { value: 0 } };
    liveShine.set(cls, u);
  }
  return u;
}

/** What a material is lit live with: its atlas's maps and its shine class. */
export interface LiveBinding {
  atlas: string;
  cls: LiveClass;
}

const liveBound = new WeakMap<Material, LiveBinding>();

/**
 * Lights a material live (a binding) or gives it back to the bake (null). Read when the shader
 * compiles, like the reflective class: the caller sets needsUpdate when the change should show.
 */
export function setMaterialLive(mat: Material, binding: LiveBinding | null): void {
  if (binding) liveBound.set(mat, binding);
  else liveBound.delete(mat);
}

export function materialLive(mat: Material): LiveBinding | null {
  return liveBound.get(mat) ?? null;
}

/**
 * Whether a material can be lit live: an unlit baked atlas material (it has the atlas map whose
 * UVs the live maps share), opaque and not cut out, not water, and not a glow (its name, or a
 * colour pushed above 1 for bloom). The atlas must also be in the stop's index (live.tsx).
 */
export function isLiveCandidate(mat: Material): boolean {
  const b = mat as MeshBasicMaterial;
  if (!b.isMeshBasicMaterial || !b.map || b.userData?.baked !== true) return false;
  if (b.transparent || b.alphaTest > 0 || b.alphaMap || isCutoutCard(b.userData)) return false;
  if (/water|pond/i.test(b.name) || liveAtlasOf(b.name) === null) return false;
  return Math.max(b.color.r, b.color.g, b.color.b) <= 1.001;
}

/** A material's shine class (live.ts liveClassOf on its detail class and reflective tag). */
export function liveClassOfMaterial(mat: Material): LiveClass {
  return liveClassOf(mat.userData?.detail, sectSurfaceOf(mat), mat.userData?.sectSway === true);
}

const WEATHER_GLSL = weatherGlsl();
const WEATHER_APPLY = weatherApplyGlsl();
const WEATHER_KEY = programTag(WEATHER_GLSL + WEATHER_APPLY);
/** The weathering's switch (1 on), shared by every material that has it. */
export const SECT_WEATHER = { uSectWeather: { value: 1 } };
const LIVE_PARS = liveParsGlsl();
const LIVE_APPLY = liveApplyGlsl();
const LIVE_APPLY_GATE = liveApplyGlsl(false, false, true);
/** The same with the roof tiles' roll, for a material of the tiles detail class. */
const LIVE_APPLY_TILES = liveApplyGlsl(true);
// For a paving material: the same, with the slabs' relief (their slab coordinates are vSectUv1).
const LIVE_APPLY_PAVING = liveApplyGlsl(false, true);
const LIVE_SHEEN = liveSheenGlsl();
const LANTERN_GLSL = { gate: lanternBounceGlsl("gate"), summit: lanternBounceGlsl("summit") };

export interface PatchOptions {
  /** Both dimensions of the corner-lighting chart match this guardian mesh. */
  guardian?: boolean;
  /** The physical cauldron with a matching corner light chart. */
  vessel?: boolean;
  /** The travelling highlights and the cut basalt bed of the two weapons. */
  weaponDetail?: boolean;
  /** The records office and its seven white-jade tablets. */
  registry?: boolean;
  /** The two storeys of the Jade Slip Pavilion and its separate scroll. */
  pavilion?: boolean;
  /** Name of the physical object sharing the area atlas. */
  subject?: string;
  /** Apply the AgX Punchy curve to a lit (MeshStandardMaterial) material. */
  lit: boolean;
  exposure: number;
  highlight?: IUniform<number>;
  /** Still water in this material: a reflection of the sky and the glowing mirror. */
  water?: WaterUniforms;
  /** The pond's sloping bank receives only shoreline darkening (assets.ts). */
  pondBank?: boolean;
  /** Tiling scan detail on a baked rock or ground surface (lib/sect/detail.ts). */
  detail?: DetailPatch;
  /**
   * Weathering (lib/sect/detail.ts weatherGlsl) on a baked material with no detail or reflective
   * class. prepareBakedMaterial sets it on the tiers that have the detail layers.
   */
  weather?: DetailUniforms | null;
}

/**
 * The shared detail texture, and 1 once its image has arrived (0 draws no photo detail); the
 * layers' runtime textures, clock and sun; and their switches (lib/sect/detail.ts). One object for
 * every rock and ground material, so a value set here (window.__sect.ctx.detail) reaches them all.
 */
export interface DetailUniforms {
  tSectDetail: IUniform<Texture>;
  uSectDetailOn: IUniform<number>;
  /** getClumpTexture and getGroundNoiseTexture. */
  tSectClump: IUniform<Texture>;
  tSectGroundNoise: IUniform<Texture>;
  /** Seconds (the waterfalls' clock, 0 with reduced motion): the wind sheen drifts with it. */
  uSectTime: IUniform<number>;
  /** Toward the sun (three space, unit): the sheen is stronger looking toward it. */
  uSectSun: IUniform<Vector3>;
  /** 1 = on, 0 = off: the clumps, patches and sheen (ground and mossy rock). */
  uSectGroundLayers: IUniform<number>;
  /** 1 = on, 0 = off: the far rock layer. */
  uSectRockFar: IUniform<number>;
  /** The far rock layer's octaves: 2 on high, 1 on mid (detail.ts rockFarOctaves). */
  uSectRockOctaves: IUniform<number>;
  /**
   * Stops per unit of the rock photo's middle band (detail.webp B; detail.ts DETAIL_LOOK.rockMid.gain at
   * first, 0 = off). A uniform, so it can be tuned from the console without a recompile.
   */
  uSectRockMid: IUniform<number>;
}

/**
 * The detail uniforms around the photo detail texture `tex` (drawn once uSectDetailOn is 1), with
 * the layers on, the page's clock and sun shared (not copied), and `rockOctaves` far rock octaves.
 */
export function createDetailUniforms(tex: Texture, o: { time: IUniform<number>; sunDir: Vector3; rockOctaves: number }): DetailUniforms {
  return {
    tSectDetail: { value: tex },
    uSectDetailOn: { value: 0 },
    tSectClump: { value: getClumpTexture() },
    tSectGroundNoise: { value: getGroundNoiseTexture() },
    uSectTime: o.time,
    uSectSun: { value: o.sunDir },
    uSectGroundLayers: { value: 1 },
    uSectRockFar: { value: 1 },
    uSectRockOctaves: { value: o.rockOctaves },
    uSectRockMid: { value: DETAIL_LOOK.rockMid.gain },
  };
}

export interface DetailPatch {
  kind: DetailClass;
  /** Empty for roof tiles on the low tier (their layer reads no uniform). */
  uniforms: Partial<DetailUniforms>;
}

/**
 * The detail option for a baked material the exporter tagged (extras.detail). Roof tile courses read
 * no texture or uniform, so they are drawn on every tier, low too (no detail uniforms there: without
 * the layer its roofs were flat dark sheets); the other classes need the detail uniforms.
 */
export function bakedDetail(mat: Material, uniforms: DetailUniforms | null | undefined): DetailPatch | undefined {
  const kind = detailClass(mat.userData?.detail);
  if (kind === "tiles") return { kind, uniforms: uniforms ?? {} };
  return kind && uniforms ? { kind, uniforms } : undefined;
}

const TONE_HELPERS = (exposure: number) => /* glsl */ `
${AGX_PUNCHY_GLSL}
vec3 sectToneMap( vec3 c, vec3 emissive ) {
  vec3 e = emissive * ${glslFloat(exposure)};
  // Strong emitters keep their energy above 1.0 so bloom picks them up.
  return sectAgxPunchy( c * ${glslFloat(exposure)} ) + max( e - 0.8, 0.0 ) * 1.5;
}
`;

const GRADE_GLSL = gradeGlsl(SECT_LOOK.grade);

const WATER_LEVEL = "uniform float uWaterLevel;";
const BANK_PARS = `\n${WATER_LEVEL}\n${POND_SHORE}\n`;
const WATER_PARS = /* glsl */ `
${WATER_LEVEL}
uniform vec3 uDiscC;
uniform vec3 uDiscN;
uniform float uDiscR;
uniform vec3 uDiscGlow;
uniform vec3 uDiscRim;
uniform vec3 uDiscRimOuter;
uniform vec3 uDiscRune;
uniform vec3 uDiscBronze;
uniform vec3 uWaterSkyLow;
uniform vec3 uWaterSkyHigh;
uniform sampler2D tReflect;
uniform float uHasReflect;
uniform mat4 uReflectMatrix;
uniform vec4 uReflectClamp;
uniform vec2 uReflectTexel;
uniform vec2 uPondMin;
uniform vec2 uPondMax;
uniform float uWaterTime;
${POND_FIELD}
#define SECT_POND_MIRROR_F0 ${glslVec3(hexToLinear(SECT_LOOK.surfaces.mirror.f0))}
#define SECT_POND_MIRROR_GLOW ${glslFloat(SECT_LOOK.surfaces.mirror.glow * 0.5)}
// The same clock drives both reflection tiers, the falling petals and taps.
vec3 sectPondNormal( vec2 wp, float wt, float dist ) {
  float gust = sectGust( vec3( wp.x, uWaterLevel, wp.y ), wt - 0.17 );
  vec2 g = pondWind( wp, wt, gust );
  g *= ${glslFloat(REFLECT.pond.look.slope)} * ( 1.0 - smoothstep( ${glslFloat(REFLECT.pond.look.calm[0])}, ${glslFloat(REFLECT.pond.look.calm[1])}, dist ) );
  vec2 pulse = pondDisturbance( wp, wt );
  g += pulse * ( 1.0 - smoothstep( 74.0, 118.0, dist ) );
  g *= smoothstep( -0.08, 0.86, pondShore( wp ) );
  return normalize( vec3( - g.x, 1.0, - g.y ) );
}
`;

// Two paths, picked per frame by uHasReflect.
//
// Planar (High and Medium, while the page renders the pond's reflection: reflect/pond.ts): open
// water is told by geometry alone: on the water plane to within a centimetre (lily pads float 4-5 cm
// up, stones stand out), level, and inside the open water's bounds (the area's atlas material is
// shared well beyond the pond). Gentle drifting ripples tilt the normal; the reflected ray, so tilted,
// reads the mirrored camera's image where it would meet things `reach` metres off; Schlick's Fresnel
// lays it over the bake, darkened and cooled for a deep pond.
//
// Analytic (Low, and whenever no planar reflection was rendered this frame): open water = level,
// flat and dark texels at the water height. The reflected view ray picks up the page's sky
// (ENV_GLSL, dimmed: the pond is dark and a little rippled). Where it meets the Heart-Mirror's
// plane, the mirror itself is drawn from its layout (lib/sect/heart-mirror.ts: arms, rim, runes,
// face, crest, cradle) and shaded by sectMirrorShade, softened over the pixel's footprint there and
// laid on the water with the planar path's Fresnel and gain, so it reads as High's reflection does.
const POND = REFLECT.pond.look;
/** Extra softness of the analytic mirror in the water (m on its face): the planar image's blur. */
const POND_MIRROR_SOFT = 0.08;
const WET_LIP = /* glsl */ `    float pondMargin = pondShore( vSectWorld.xz );
    float wetLip = ( 1.0 - smoothstep( 0.06, 0.41, abs( vSectWorld.y - uWaterLevel ) ) )
      * ( 1.0 - smoothstep( 0.33, 1.33, abs( pondMargin ) ) );
    outgoingLight *= 1.0 - 0.46 * wetLip;`;
const BANK_FRAGMENT = `\n  {\n${WET_LIP}\n  }\n`;
const WATER_FRAGMENT = /* glsl */ `
  {
    vec3 sectDx = dFdx( vSectWorld );
    vec3 sectDy = dFdy( vSectWorld );
    vec3 sectN = normalize( cross( sectDx, sectDy ) );
    float pondPixel = max( length( sectDx.xz ), length( sectDy.xz ) );
${WET_LIP}
    if ( uHasReflect > 0.5 ) {
      vec2 sectIn = step( uPondMin, vSectWorld.xz ) * step( vSectWorld.xz, uPondMax );
      float sectW = ( 1.0 - smoothstep( 0.008, 0.016, abs( vSectWorld.y - uWaterLevel ) ) )
        * smoothstep( 0.97, 0.995, abs( sectN.y ) ) * sectIn.x * sectIn.y;
      if ( sectW > 0.0 ) {
        vec3 v = normalize( vSectWorld - cameraPosition );
        vec3 n = sectPondNormal( vSectWorld.xz, uWaterTime, length( vSectWorld - cameraPosition ) );
        vec3 rr = reflect( v, n );
        vec2 shelf = pondShelf( vSectWorld.xz, pondMargin );
        float F = ${glslFloat(POND.f0)} + ${glslFloat(1 - POND.f0)} * pow( 1.0 - clamp( - dot( v, n ), 0.0, 1.0 ), 5.0 );
        // Near the stones most of the reflected silhouettes meet the ray
        // within a few metres. Keep their bases anchored while the ripples pass.
        float reach = mix( 2.5, ${glslFloat(POND.reach)}, smoothstep( 0.10, 1.60, shelf.y ) );
        vec4 rp = uReflectMatrix * vec4( vSectWorld + rr * reach, 1.0 );
        // Four bilinear taps on a rotated grid: a soft filter over the reduced-resolution image.
        vec2 ruv = rp.xy / rp.w;
        vec2 rt = uReflectTexel * 0.38;
        vec3 rc = 0.25 * (
          textureLod( tReflect, clamp( ruv + rt * vec2( 1.0, 0.33 ), uReflectClamp.xy, uReflectClamp.zw ), 0.0 ).rgb
          + textureLod( tReflect, clamp( ruv + rt * vec2( -0.33, 1.0 ), uReflectClamp.xy, uReflectClamp.zw ), 0.0 ).rgb
          + textureLod( tReflect, clamp( ruv - rt * vec2( 1.0, 0.33 ), uReflectClamp.xy, uReflectClamp.zw ), 0.0 ).rgb
          + textureLod( tReflect, clamp( ruv - rt * vec2( -0.33, 1.0 ), uReflectClamp.xy, uReflectClamp.zw ), 0.0 ).rgb );
        vec3 deep = pondBed( outgoingLight * ${glslVec3([...POND.deep])}, vSectWorld.xz, v, n, shelf, pondPixel );
        // A dark contact strip and the shallow edge of the meniscus interrupt
        // sky reflections right at the stones. The gold comes from the ring.
        rc *= mix( 0.38, 1.0, smoothstep( -0.10, 0.40, shelf.y ) );
        outgoingLight = mix( outgoingLight, deep * ( 1.0 - F ) + rc * ( F * ${glslFloat(POND.gain)} ), sectW );
      }
    } else {
      float sectW = ( 1.0 - smoothstep( 0.03, 0.07, abs( vSectWorld.y - uWaterLevel ) ) )
        * smoothstep( 0.97, 0.995, abs( sectN.y ) )
        * ( 1.0 - smoothstep( 0.05, 0.14, dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
      if ( sectW > 0.0 ) {
        vec3 v = normalize( vSectWorld - cameraPosition );
        float dist = length( vSectWorld - cameraPosition );
        // Ray-meet instead of a second scene render on the analytic tier.
        vec3 r = reflect( v, sectPondNormal( vSectWorld.xz, uWaterTime, dist ) );
        vec3 n = normalize( r - v + vec3( 0.0, 1e-6, 0.0 ) );
        vec2 shelf = pondShelf( vSectWorld.xz, pondMargin );
        float F = 0.02 + 0.98 * pow( 1.0 - clamp( - dot( v, n ), 0.0, 1.0 ), 5.0 );
        vec3 refl = mix( sectEnvSky( r, 0.25 ), mix( uWaterSkyLow, uWaterSkyHigh, smoothstep( 0.0, 0.5, r.y ) ), 0.25 ) * 0.4;
        vec3 deep = pondBed( outgoingLight * ${glslVec3([...POND.deep])}, vSectWorld.xz, v, n, shelf, pondPixel );
        vec3 water = mix( deep, refl, F );
        float dn = dot( r, uDiscN );
        if ( uDiscR > 0.0 && abs( dn ) > 1e-4 ) {
          float t = dot( uDiscC - vSectWorld, uDiscN ) / dn;
          if ( t > 0.0 ) {
            // The face's frame as the ray meets it (from behind: the back, mirrored), the point in the
            // layout's metres, the pixel's footprint there (its angle from the water's derivatives, over
            // the whole path) and the ray's slope for what stands off the plane.
            SectMirrorView m;
            m.back = dn > 0.0 ? 1.0 : 0.0;
            m.n = dn > 0.0 ? - uDiscN : uDiscN;
            m.y = normalize( vec3( 0.0, 1.0, 0.0 ) - uDiscN * uDiscN.y );
            m.x = cross( m.y, m.n );
            m.r = r;
            float scale = uDiscR / SECT_HEART_FACE;
            vec3 h = vSectWorld + r * t - uDiscC;
            vec2 q = vec2( dot( h, m.x ), dot( h, m.y ) ) / scale;
            float ang = max( length( sectDx - v * dot( sectDx, v ) ), length( sectDy - v * dot( sectDy, v ) ) ) / dist;
            float w = 0.5 * ang * ( dist + t ) / max( abs( dn ), 0.25 ) / scale + ${glslFloat(POND_MIRROR_SOFT)};
            vec4 mc = sectHeartMirror( q, w, dot( r, m.y ) / abs( dn ), m );
            // In the water as the planar path lays a reflection on it: Schlick's Fresnel, the gain.
            float Fm = ${glslFloat(POND.f0)} + ${glslFloat(1 - POND.f0)} * pow( 1.0 - clamp( - dot( v, n ), 0.0, 1.0 ), 5.0 );
            water = water * ( 1.0 - mc.a ) + deep * ( 1.0 - Fm ) * mc.a + mc.rgb * ( Fm * ${glslFloat(POND.gain)} );
          }
        }
        outgoingLight = mix( outgoingLight, water, sectW );
      }
    }
  }
`;

const POND_FACE = SECT_LOOK.surfaces.mirror;

/**
 * After ENV_GLSL in a pond material: the Heart-Mirror's layout (lib/sect/heart-mirror.ts) and how
 * each part looks there, lit as the bake lights it (the low western sun, the sky above). The face is
 * the mirror's own sky-only shading (surfaceGlsl: polished bronze, its faint glow, the patina toward
 * the rim) along the water's ray, but with High's cube path's gentle lean and narrower patina: seen
 * from the water the sky-only path's stronger lean bounced the face's lower half down to the ground
 * and the peaks, a dark band over the reflection's top on the approach, where High's shows sky.
 * The runes glow cyan; the gilt rim, crest, pearls and cradle also carry the sky in their metal; the
 * arms are red lacquer, the back dark bronze.
 */
const POND_MIRROR_GLSL = /* glsl */ `${heartMirrorGlsl()}
vec3 sectMirrorShade( int part, vec2 q, vec2 lean, SectMirrorView m ) {
  vec3 col = uDiscRune;
  if ( part == ${MIRROR_PART.face} ) {
    vec3 fn = normalize( m.n + ( m.x * q.x + m.y * q.y ) * ${glslFloat(REFLECT.mirror.look.convex)} / SECT_HEART_FACE );
    vec3 fr = reflect( m.r, fn );
    float fc = clamp( - dot( m.r, fn ), 0.0, 1.0 );
    vec3 f0 = SECT_POND_MIRROR_F0;
    col = ( f0 + ( 1.0 - f0 ) * pow( 1.0 - fc, 5.0 ) ) * ( sectEnvSky( fr, ${glslFloat(POND_FACE.rough)} ) + sectEnvSun( fr, ${glslFloat(POND_FACE.rough)} ) )
      + uDiscGlow * SECT_POND_MIRROR_GLOW;
    col *= mix( vec3( 1.0 ), vec3( 0.62, 0.5, 0.4 ), smoothstep( ${glslFloat(REFLECT.mirror.look.patina[0])}, ${glslFloat(REFLECT.mirror.look.patina[1])}, length( q ) / SECT_HEART_FACE ) );
  } else if ( part != ${MIRROR_PART.runes} ) {
    vec3 n = normalize( m.x * lean.x + m.y * lean.y + m.n * sqrt( max( 1.0 - dot( lean, lean ), 0.0 ) ) );
    float sun = max( dot( n, uSectEnvSunDir ), 0.0 );
    float sky = 0.5 + 0.5 * n.y;
    if ( part == ${MIRROR_PART.lacquer} ) {
      col = uDiscRimOuter * ( 0.6 * sky + 1.8 * sun );
    } else if ( part == ${MIRROR_PART.bronze} ) {
      col = uDiscBronze * ( 0.5 * sky + 1.2 * sun );
    } else {
      vec3 gr = reflect( m.r, n );
      col = uDiscRim * ( 0.3 * sky + 0.8 * sun + 0.7 * sectEnvSky( gr, 0.35 ) + 0.3 * sectEnvSun( gr, 0.35 ) );
    }
  }
  return col;
}
`;

const WORLD_VARYING_VERTEX = /* glsl */ `
  {
    vec4 sectWp = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      sectWp = instanceMatrix * sectWp;
    #endif
    vSectWorld = ( modelMatrix * sectWp ).xyz;
  }
`;

/**
 * Patches a material's shader. Lit stand-in materials get the AgX Punchy curve before fog (so the
 * fog colours, picked from Blender renders, stay exact). Unlit baked materials get the look's
 * grade on their texel or vertex colour (not on the material colour, so glow multipliers above 1
 * survive for bloom), then the tiling scan detail on rock and ground, then (not on tree cards or
 * glow surfaces) the wet darkening beside and behind the nearest waterfalls (SECT_WET). Hotspot
 * materials get a gold edge glow when highlighted.
 */
export function patchMaterial(mat: Material, opts: PatchOptions): void {
  const lit = opts.lit && (mat as MeshStandardMaterial).isMeshStandardMaterial === true;
  const grade = (mat as MeshBasicMaterial).isMeshBasicMaterial === true;
  const hl = opts.highlight;
  if (!lit && !hl && !grade) return;
  const water = grade ? opts.water : undefined;
  const bank = !!water && opts.pondBank === true;
  const detail = grade ? opts.detail : undefined;
  const wet = grade && !isCutoutCard(mat.userData) && !((mat as MeshBasicMaterial).alphaTest > 0);
  const tree = grade && isNearTreeMaterial(mat);
  const craftPines = wet && /^baked\.craft\.(?!arena$|summit$)[^.]+$/i.test(mat.name);
  const canopy = craftPines || (tree && wet && /^trees\.mesh\./i.test(mat.name));
  // The far tree cards take the same shade as the near pines beside them (not the lift).
  const shade = tree || (grade && isTreeCardMaterial(mat));
  // The range look (lib/sect/range-look.ts): its foliage grade on every tree material, its rock and
  // lawn grades on every tier, and the detail's range layers (rock streaks, far lawns as canopy).
  const foliage = shade;
  const surfaceClass = grade ? detailClass(mat.userData?.detail) : null;
  // Weathering (lib/sect/detail.ts weatherGlsl): every atlas-baked surface with no detail class of
  // its own (by the material's tag, so rock and lawns stay out on a tier with no detail layers).
  // Not a hotspot's copy (some of those move, and the pattern is fixed in the world), not cloth
  // that sways, not a card, a tree or water; and not a reflective class (metal, glaze, the
  // mirror), which is read when the shader compiles, like the class itself.
  const weatherBase =
    grade &&
    opts.weather != null &&
    surfaceClass === null &&
    !water &&
    !hl &&
    wet &&
    !tree &&
    !shade &&
    !!(mat as MeshBasicMaterial).map &&
    mat.userData?.sectSway !== true;
  const rock = surfaceClass === "rock";
  const ground = surfaceClass === "ground";
  const range = foliage || rock || ground;
  // Only these two old architecture atlases border the new pendants. At the
  // gate the lit faces are all on the hotspot's timber and metal, well above
  // the paving. The new vertex-coloured fittings already have their own bake.
  const atlas = grade && !water && !range && mat.userData?.sectSway !== true && isLiveCandidate(mat) ? liveAtlasOf(mat.name) : null;
  const lamps = atlas === "gate_A0" && hl && surfaceClass === null ? "gate" : atlas === "summit_A0" ? "summit" : null;
  const pagoda = grade && ((!!hl && mat.name === "baked.library_A0") || mat.name.startsWith("baked.library_A0.glow.lamplight"));
  const gate = grade && opts.subject === "gate" && mat.name === "baked.gate_A0";
  const guardian = grade && opts.guardian && opts.subject === "gate-lions" && mat.name === "baked.gate_A0" &&
    !(typeof window !== "undefined" && /[?&]statue=0\b/.test(window.location.search));
  // Keep the same paving program across the consecutive daylight stops.
  // The height and footprint tests in TERRACE bound the two local effects.
  const terrace = grade && surfaceClass === "paving" && !sunsetPullChunk(mat.name);
  const orbit = terrace && mat.name === "baked.forge_A0.detail.paving";
  const inlay = grade && mat.name.startsWith("baked.forge_A0") &&
    !(typeof window !== "undefined" && /[?&]inlay=0\b/.test(window.location.search));
  const band = inlay && !opts.subject && mat.name === "baked.forge_A0.glow.rune_cyan";
  const gem = inlay && opts.subject?.startsWith("project:") && /\.glow\.(?:rune_cyan|jade_glow)$/.test(mat.name);
  const yard = orbit && inlay && detail?.kind === "paving";
  const vessel = grade && opts.vessel && mat.name === "baked.forge_A0.surface.metal" &&
    !(typeof window !== "undefined" && /[?&]cauldron=0\b/.test(window.location.search));
  const court = terrace && detail?.kind === "paving" && mat.name === "baked.gate_A0.detail.paving" &&
    !(typeof window !== "undefined" && /[?&]court=0\b/.test(window.location.search));
  const runoff = court && !(typeof window !== "undefined" && /[?&]runoff=0\b/.test(window.location.search));
  const seal = grade && !opts.subject && mat.name === "baked.gate_A0.glow.rune_cyan" &&
    !(typeof window !== "undefined" && /[?&]court=0\b/.test(window.location.search));
  const registry = grade && opts.registry &&
    !(typeof window !== "undefined" && /[?&](?:jade|registry)=0\b/.test(window.location.search));
  const signs = registry && opts.subject?.startsWith("role:") ?
    ["baked.mission_A0", "baked.mission_A0.surface.metal", "baked.mission_A0.glow.rune_gold"].indexOf(mat.name) : -1;
  const porch = registry && opts.subject === "mission" && mat.name === "baked.mission_A0";
  const pavilion = grade && (opts.pavilion || opts.weather && mat.name === "baked.scroll_A0.glow.rune_cyan") &&
    !(typeof window !== "undefined" && /[?&]slip=0\b/.test(window.location.search));
  const leaf = pavilion && opts.subject === "resume" ?
    ["baked.scroll_A0", "baked.scroll_A0.glow.other", "baked.scroll_A0.glow.rune_gold"].indexOf(mat.name) : -1;
  const study = pavilion && opts.subject !== "resume" ?
    ["baked.scroll_A0", "baked.scroll_A0.glow.paper_screen_lit", "baked.scroll_A0.glow.rune_cyan"].indexOf(mat.name) : -1;
  const carving = grade && signs < 0 && leaf < 0 ? carvedSurface(opts.subject, mat.name) : null;
  const weapon = opts.weaponDetail && (carving?.key === "blades" || carving?.key === "weapon-mount");
  // Keep the generic night ground and rock programs shared with the
  // abode. A0 already has its own lantern variant and holds the bird,
  // joinery, glazed tiles and fittings. The relief uses sandstone.ts.
  const moonEdge = lamps === "summit" && surfaceClass !== "paving" && !mat.name.includes(".glow.");
  const key = `sect|${lit ? `agx${opts.exposure.toFixed(3)}` : "flat"}|${grade ? "grade" : ""}|${hl ? "hl" : ""}|${bank ? "bank" : water ? "water" : ""}|${
    detail ? `detail-${detail.kind}-${detailProgramKey(detail.kind)}` : ""
  }${lamps ? `|silk-${LANTERN_KEY[lamps]}` : ""}${wet ? "|wet" : ""}${tree ? "|tree" : ""}${shade ? "|shade" : ""}${range ? `|range-${rock ? "rock" : ground ? "ground" : "foliage"}-${RANGE_KEY}` : ""}`;
  const hover = new Color(SECT_LOOK.hover);
  // The reflective class is read when the shader compiles (and by the cache key), so a material
  // tagged after loading picks it up at its next compile (needsUpdate).
  const surfaceNow = () => (grade && !water ? sectSurfaceOf(mat) : null);
  const weatherNow = () => weatherBase && surfaceNow() === null;
  // An alpha-tested tree card (sprite, needle or twig): its grade runs after the cut-out test, so
  // the pixels the test throws away are never graded, and its range weight comes from the vertices
  // wherever no area is near (see below). Read at compile time, like the reflective class.
  const cardGradeNow = () => foliage && !detail && (isCutoutCard(mat.userData) || (mat as MeshBasicMaterial).alphaTest > 0);
  // Lit live (lib/sect/live.ts, set by live.tsx): read at compile time too. Only an unlit baked
  // material with its atlas map, never water or a card; the rest compile exactly as before.
  const liveNow = () => (grade && !water && !cardGradeNow() && (mat as MeshBasicMaterial).map ? materialLive(mat) : null);
  // The abode's and the summit's atlas surfaces, baked under their own night light: pulled toward
  // the sunset bake while the sky is day or sunset (lib/sect/night-bake.ts). By the material's name,
  // read at compile time like the rest.
  const pullNow = () => (grade && !water ? sunsetPullChunk(mat.name) : null);
  mat.onBeforeCompile = (shader) => {
    const pull = pullNow();
    const surface = surfaceNow();
    const metal = surface === "metal" || surface === "iron";
    const forgeVarying = metal ? "varying vec2 vSectForgeUv;\n" : "";
    const cardGrade = cardGradeNow();
    const live = liveNow();
    const weather = weatherNow();
    // The look's run-time haze and grades (the fog chunk and the grade read it; shared, not copied).
    Object.assign(shader.uniforms, SECT_LOOK_GPU);
    if (orbit) Object.assign(shader.uniforms, ORBIT_VIEW, { uForgeCasters: FORGE_CASTERS });
    if (gem || band) Object.assign(shader.uniforms, finishScan("stone"));
    if (band) shader.uniforms.uForgeCasters = FORGE_CASTERS;
    if (vessel) {
      const atlas = finishScan("vessel"), env = finishScan("vesselProbe"), relief = finishScan("fireMask");
      Object.assign(shader.uniforms, finishScan("stone"), {
        tVessel: atlas.tFinishScan, uVessel: atlas.uFinishScan,
        uVesselTime: SECT_WET.uWetTime,
        tFireMask: relief.tFinishScan, uFireMask: relief.uFinishScan,
        tGateReflection: env.tFinishScan, uVesselProbe: env.uFinishScan, uGateParallax: { value: 1 },
      });
      shader.vertexShader = VESSEL_VERTEX + shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n" + VESSEL_DECODE);
    }
    if (court) Object.assign(shader.uniforms, COURT_VIEW);
    if (runoff) Object.assign(shader.uniforms, finishScan("gateCourt"));
    if (seal) Object.assign(shader.uniforms, cragShadows(SECT_LIVE), finishScan("stone"));
    if (porch) Object.assign(shader.uniforms, finishScan("stone"));
    if (study >= 0) Object.assign(shader.uniforms, finishScan("stone"));
    if (leaf >= 0) {
      const probe = finishScan("slipProbe");
      Object.assign(shader.uniforms, finishScan("stone"), {
        tGateReflection: probe.tFinishScan, uSlipProbe: probe.uFinishScan, uGateParallax: { value: .81 },
      });
    }
    if (signs >= 0) {
      const face = finishScan("plaqueProbe");
      Object.assign(shader.uniforms, finishScan("mission"), {
        tGateReflection: face.tFinishScan, uSignProbe: face.uFinishScan, uGateParallax: { value: .72 },
      });
    }
    if (weapon) {
      const isBlade = carving?.key === "blades";
      Object.assign(shader.uniforms, finishScan(isBlade ? "joinery" : "stone"));
      if (isBlade) Object.assign(shader.uniforms, bladeUniforms());
    }
    if (guardian) {
      const atlas = finishScan("guardian");
      Object.assign(shader.uniforms, finishScan("stone"), { tGuardian: atlas.tFinishScan, uGuardian: atlas.uFinishScan });
      shader.vertexShader = GUARDIAN_VERTEX + shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n" + GUARDIAN_DECODE);
    }
    if (gate) {
      Object.assign(shader.uniforms, finishScan("joinery"));
      const relief = finishScan("drum");
      shader.uniforms.tDrum = relief.tFinishScan;
      shader.uniforms.uDrum = relief.uFinishScan;
      if (live) Object.assign(shader.uniforms, gateBounceUniforms());
      shader.uniforms.uTerraceBounce = { value: typeof window !== "undefined" && /[?&]bounce=0\b/.test(window.location.search) ? 0 : 1 };
    }
    if (hl) {
      shader.uniforms.uSectHighlight = hl;
      shader.uniforms.uSectHover = { value: hover };
    }
    if (bank) {
      shader.uniforms.uWaterLevel = water.uWaterLevel;
      shader.uniforms.uBankRadius = water.uBankRadius;
    } else if (water) Object.assign(shader.uniforms, water);
    if (detail) Object.assign(shader.uniforms, detail.uniforms);
    if (wet) Object.assign(shader.uniforms, SECT_WET);
    if (weather && opts.weather) {
      const { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun } = opts.weather;
      Object.assign(shader.uniforms, { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun });
      shader.uniforms.uSectWeather = SECT_WEATHER.uSectWeather;
    }
    if (weather || detail?.kind === "paving") shader.uniforms.uSectPolishSky = SECT_ENV.uSectEnvHorizon;
    if (range) Object.assign(shader.uniforms, SECT_AREAS);
    if (canopy) shader.uniforms.tVegShoots = { value: shootTexture() };
    // A live material mirrors the sky too (its own sheen, or its reflective class's).
    const env = (!!water && !bank) || !!surface || !!live || court || vessel || carving?.key === "blades";
    if (env) Object.assign(shader.uniforms, SECT_ENV);
    if (metal) shader.uniforms.tSectForge = { value: getNoiseTexture() };
    if (surface === "mirror") Object.assign(shader.uniforms, SECT_MIRROR);
    if (live) Object.assign(shader.uniforms, SECT_LIVE, liveAtlasUniforms(live.atlas), liveClassUniforms(live.cls));
    if (pull) Object.assign(shader.uniforms, SECT_PULL, pullUniforms(pull));
    const needWorld = !!water || !!hl || !!detail || wet || weather || !!surface || range || !!live || !!pull || !!carving || pagoda || seal || band;
    if (needWorld) {
      // Paving also passes its slab coordinates (uv1) on (detail.ts detailVertexGlsl; empty for rock and ground).
      const dv = detail ? detailVertexGlsl(detail.kind) : { pars: "", main: "" };
      // A card also passes how far its vertices lie past every area's fade (range-look.ts rangeMargin):
      // the fragment shader skips the per-pixel area loop where that is far enough.
      const cardPars = cardGrade ? `varying float vSectRm;\n${rangeMarginGlsl()}` : "";
      const cardMain = cardGrade ? "  vSectRm = sectRangeMargin( vSectWorld );\n" : "";
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vSectWorld;\n${forgeVarying}${dv.pars}${cardPars}`)
        .replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD_VARYING_VERTEX}${metal ? FORGE_VERTEX : ""}${dv.main}${cardMain}`);
    }
    if (leaf === 0) {
      // The cords fell at 2.88 m, across the second row of characters.
      // The gap lies at six 469.33 mm cells from the centre. World, view and clip
      // positions must agree for lighting and fog.
      shader.vertexShader = shader.vertexShader.replace(WORLD_VARYING_VERTEX, WORLD_VARYING_VERTEX + `
        vSectWorld.y -= sign(vSectWorld.y-218.)*.064;
        mvPosition = viewMatrix*vec4(vSectWorld,1.);
        gl_Position = projectionMatrix*mvPosition;
      `);
    }
    if (band) shader.vertexShader = "varying vec3 vWireNormal;\n" + shader.vertexShader.replace(WORLD_VARYING_VERTEX, WORLD_VARYING_VERTEX + BAND_VERTEX);
    if (gem) shader.vertexShader = "varying vec3 vLocalGem;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvLocalGem = transformed * length(modelMatrix[0].xyz);");
    let fs = shader.fragmentShader;
    const header = `${lit ? TONE_HELPERS(opts.exposure) : ""}${grade ? GRADE_GLSL : ""}${bank ? BANK_PARS : water ? WATER_PARS : ""}${
      hl ? "uniform float uSectHighlight;\nuniform vec3 uSectHover;\n" : ""
    }${needWorld ? "varying vec3 vSectWorld;\n" : ""}${cardGrade ? "varying float vSectRm;\n" : ""}${range ? RANGE_GLSL : ""}${foliage ? FOLIAGE_GLSL : ""}${rock ? ROCK_GLSL : ""}${
      detail ? detailGlsl(detail.kind) : ""
    }${weather ? WEATHER_GLSL : ""}${wet ? WET_GLSL : ""}${tree ? TREE_LIFT_GLSL : ""}${shade ? TREE_SHADE_GLSL : ""}${
      surface === "mirror" ? MIRROR_PARS : ""
    }${forgeVarying}${metal ? "uniform sampler2D tSectForge;\n" : ""}${orbit ? FORGE_RECEIVER : ""}${live ? LIVE_PARS : ""}${pull ? PULL_GLSL : ""}${lamps ? LANTERN_GLSL[lamps] : ""}`;
    const local = gate ? SCAN_PARS + GATE_PARS + (live ? GATE_RECEIVER_PARS : "") : orbit ? "uniform vec4 uForgeCasters[12];\n" : "";
    fs = fs.replace("#include <common>", `#include <common>\n${header}${canopy ? nearLeavesGlsl(craftPines) : ""}${local}${court ? COURT_PARS : ""}${runoff ? GATE_COURT_PARS : ""}`);
    if (env) fs = fs.replace("#include <fog_pars_fragment>", `#include <fog_pars_fragment>\n${ENV_GLSL}${water && !bank ? POND_MIRROR_GLSL : ""}`);
    if (lit) {
      fs = fs.replace(
        "#include <tonemapping_fragment>",
        "gl_FragColor.rgb = sectToneMap( gl_FragColor.rgb, totalEmissiveRadiance );",
      );
    }
    if (grade) {
      // A card's grade goes after its cut-out test (<alphatest_fragment>: card-shading.ts), so a pixel
      // the test discards is never graded; the grade has no screen derivatives, which are the
      // only thing a discard would break. Everything the cut-out uses (alpha, its sharpening by
      // fwidth) is already worked out by then and does not read the colour. The twig detail
      // multiply (cardTwigApplyGlsl) follows the grade either way.
      const gradeAt = cardGrade ? "#include <alphatest_fragment>" : "#include <color_fragment>";
      fs = fs.replace(
        gradeAt,
        [
          gradeAt,
          // The texel before the grade: the detail's mossy-rock test reads it (the grade tames green).
          // Lit live, the texel is the live colour (faded into the baked one away from the stop)
          // before anything else reads it (lib/sect/live.ts liveApplyGlsl).
          `  vec3 sectTexel = diffuseColor.rgb / max( diffuse, vec3( 1e-4 ) );${live ? `\n${gate ? LIVE_APPLY_GATE : detail?.kind === "tiles" ? LIVE_APPLY_TILES : detail?.kind === "paving" ? LIVE_APPLY_PAVING : LIVE_APPLY}` : ""}`,
          // A night-baked stop seen by day: its texel pulled toward the sunset bake (night-bake.ts).
          pull ? SUNSET_PULL_APPLY : "",
          // Near pines: their dark needles lifted toward the far cards' level (look.ts treeLiftLinear).
          tree ? "  sectTexel = sectTreeLift( sectTexel );" : "",
          // 1 on the range, 0 at the stops (range-look.ts sectRangeW; rock also 0 under anything
          // built, sectBuilt: stair piers are rock); the detail's range layers read it too.
          // An area's far stand-in (prepare.ts SECT_STANDIN) does not read the built mask: the mask
          // fills as each area's set is prepared and is never emptied, so a stand-in's rock lost its
          // range look (pale, with dark streaks) once its own area had been loaded, and a spire
          // seen from far turned into a smooth tube. It looks the same whatever has been loaded.
          // A card far from every area (its vertices' margin, interpolated, is past CARD_RANGE_MARGIN,
          // more than the interpolation can lose) is on the range: exactly 1, without the area loop.
          cardGrade
            ? `  float sectRw = 1.0;\n  if ( vSectRm < ${glslFloat(CARD_RANGE_MARGIN)} ) sectRw = sectRangeW( vSectWorld );`
            : range
              ? rock
                ? "#ifdef SECT_STANDIN\n  float sectRw = sectRangeW( vSectWorld );\n#else\n  float sectRw = sectRangeW( vSectWorld ) * ( 1.0 - sectBuilt( vSectWorld ) );\n#endif"
                : "  float sectRw = sectRangeW( vSectWorld );"
              : "",
          // Foliage, mossy rock and lawns on the range keep more of their green; range rock is paler
          // (range-look.ts foliageGradeStatements, rockGradeStatements, groundGradeStatements).
          foliage ? FOLIAGE_GRADE : rock ? ROCK_GRADE : ground ? GROUND_GRADE : "  vec3 sectGraded = sectGrade( sectTexel );",
          // Tree shade deep green instead of the grade's slate (look.ts treeShadeLinear).
          shade ? "  sectGraded = sectTreeShade( sectGraded, sectTexel );" : "",
          // Range foliage held short of lime; far trunks turned to the canopy's shade.
          foliage ? "  sectGraded = sectFoliageRange( sectGraded, sectTexel, sectRw, length( vSectWorld - cameraPosition ) );" : "",
          // Patches of warmer, cooler, darker and lighter crowns (range-look.ts foliage.vary: mixed species, not one clone).
          foliage ? "  sectGraded = sectCanopyVary( sectGraded, sectTexel, vSectWorld, sectRw );" : "",
          canopy ? "  sectGraded = sectNearLeaves( sectGraded, sectTexel, vSectWorld );" : "",
          // Glow surfaces (material colour > 1) keep a little extra colour, so they read gold /
          // amber / jade rather than white once bloom and the hue-preserving clip are applied.
          "  if ( max( diffuse.r, max( diffuse.g, diffuse.b ) ) > 1.001 ) {",
          "    float sectL = dot( sectGraded, vec3( 0.2126, 0.7152, 0.0722 ) );",
          "    sectGraded = max( vec3( sectL ) + ( sectGraded - vec3( sectL ) ) * 1.25, 0.0 );",
          "  }",
          "  diffuseColor.rgb = sectGraded * diffuse;",
          // Fine detail and the layers the atlas cannot hold (they fog with the rest: fog runs later).
          detail && !runoff ? detailApplyGlsl(detail.kind) : "",
          // Patchy tone, rain streaks and a fine grain on walls, pillars and marble (a uniform test inside: not on glow).
          weather ? WEATHER_APPLY : "",
          // Wet rock beside the falls (a uniform test: glow surfaces stay as they are).
          wet ? "  if ( max( diffuse.r, max( diffuse.g, diffuse.b ) ) <= 1.001 ) diffuseColor.rgb = sectWetRock( diffuseColor.rgb, vSectWorld );" : "",
        ].join("\n"),
      );
    }
    if (water) fs = fs.replace("#include <opaque_fragment>", `${bank ? BANK_FRAGMENT : WATER_FRAGMENT}\n#include <opaque_fragment>`);
    if (surface) fs = fs.replace("#include <opaque_fragment>", `${surfaceGlsl(surface, SECT_LOOK.surfaces, !!live)}\n#include <opaque_fragment>`);
    else if (live) fs = fs.replace("#include <opaque_fragment>", `${LIVE_SHEEN}\n#include <opaque_fragment>`);
    if (lamps) {
      const lamp = "sectLanternBounce( outgoingLight, vSectWorld )";
      const spill = gate && live ? `mix( ${lamp}, outgoingLight, gateReceiving )` : lamp;
      fs = fs.replace("#include <opaque_fragment>", `outgoingLight = ${spill};\n#include <opaque_fragment>`);
    }
    if (pagoda) fs = fs.replace("#include <opaque_fragment>", `${PAGODA_SHADE}\n#include <opaque_fragment>`);
    if (band || gem) {
      const call = band ? "inlay" : "nephrite";
      fs = fs.replace("void main() {", SCAN_PARS + (band ? BAND_PARS : GEMS) + "\nvoid main() {")
        .replace("#include <opaque_fragment>", `outgoingLight = ${call}(outgoingLight,vSectWorld);
          ${band ? "if (outgoingLight.r < -.5) discard;" : ""}
          #include <opaque_fragment>`);
    }
    if (yard) fs = fs.replace("void main() {", FOUNDRY_PAVING + "\nvoid main() {")
      .replace("#include <opaque_fragment>", "outgoingLight = castCourt(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    if (vessel) {
      fs = fs.replace("void main() {", SCAN_PARS + VESSEL_PARS + "\nvoid main() {")
        .replace("#include <opaque_fragment>", "outgoingLight = castBronze(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    }
    if (seal) {
      fs = fs.replace("void main() {", SCAN_PARS + SEAL_PARS + "\nvoid main() {")
        .replace("#include <opaque_fragment>", "outgoingLight = courtJade(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    }
    if (leaf >= 0 || study >= 0) {
      const pars = leaf >= 0 ? SLIP_PARS : PAVILION;
      const apply = leaf >= 0 ? "scrollLight" : "pavilionLight";
      fs = fs.replace("void main() {", pars + "\nvoid main() {")
        .replace("#include <opaque_fragment>", `outgoingLight=${apply}(outgoingLight,vSectWorld,${Math.max(leaf,study)});\n#include <opaque_fragment>`);
    }
    if (signs >= 0 || porch) {
      const pars = porch ? MISSION_SPILL : SIGN_PARS;
      const shading = porch ? "terraceJoinery(outgoingLight,vSectWorld)" : `hangingJade(outgoingLight,vSectWorld,${signs})`;
      fs = fs.replace("void main() {", pars + "\nvoid main() {")
        .replace("#include <opaque_fragment>", `outgoingLight=${shading};\n#include <opaque_fragment>`);
    }
    if (carving) fs = fs.replace("#include <opaque_fragment>", `${carving.glsl}\n#include <opaque_fragment>`);
    if (weapon) {
      const extra = carving?.key === "blades" ? STEEL_PROBE : "#define HONED_STONE\n";
      fs = fs.replace("void main() {", SCAN_PARS + extra + "\nvoid main() {");
    }
    if (guardian) {
      fs = fs.replace("void main() {", SCAN_PARS + (live ? "#define LIT_GUARDIAN\n" : "") + GUARDIAN_PARS + "\nvoid main() {")
        .replace("#include <opaque_fragment>", "outgoingLight = guardian(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    }
    const finish = gate ? GATE_APPLY : runoff ? GATE_COURT_APPLY : court ? TERRACE + COURT_APPLY : orbit ? forgeTerrace(!!live) : terrace ? TERRACE : moonEdge ? MOON_EDGE : "";
    if (finish) fs = fs.replace("#include <opaque_fragment>", `${finish}\n#include <opaque_fragment>`);
    if (hl) {
      // Gold edge glow (Fresnel on the flat face normal) plus a faint warm lift: visible on white
      // marble, where an additive brighten was not.
      fs = fs.replace(
        "#include <dithering_fragment>",
        [
          "#include <dithering_fragment>",
          "  if ( uSectHighlight > 0.001 ) {",
          "    vec3 sectFn = normalize( cross( dFdx( vSectWorld ), dFdy( vSectWorld ) ) );",
          "    vec3 sectV = normalize( cameraPosition - vSectWorld );",
          // min: seen square on, the dot of the two unit vectors rounds to just over 1 (glsl.ts POW_BASE_NOTE).
          "    float sectFr = pow( 1.0 - min( abs( dot( sectFn, sectV ) ), 1.0 ), 2.0 );",
          "    gl_FragColor.rgb = mix( gl_FragColor.rgb, gl_FragColor.rgb * 0.88 + uSectHover * 0.22, uSectHighlight * 0.6 );",
          "    gl_FragColor.rgb += uSectHover * sectFr * uSectHighlight * 1.6;",
          "  }",
        ].join("\n"),
      );
    }
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => {
    const surface = surfaceNow();
    const k = cardGradeNow() ? `${key}|cardgrade` : craftPines ? `${key}|craft-pines` : canopy ? `${key}|canopy` : key;
    const ks = surface ? `${k}|surface-${surface}` : weatherNow() ? `${k}|weather-${WEATHER_KEY}` : k;
    const kf = ks + (pagoda ? "|pagoda" : gate ? "|gate-coat" : runoff ? "|runoff" : court ? "|court" : terrace ? "|terrace" : moonEdge ? "|lunar" : "") +
      (guardian ? "|guardian" : carving ? "|carving-" + carving.key : seal ? "|seal" : "") +
      (signs >= 0 ? "|tablet-" + signs : porch ? "|porch" : "") +
      (leaf >= 0 ? "|slip-" + leaf : study >= 0 ? "|study-" + study : "") +
      (weapon ? "|whet" : orbit ? yard ? "|yard" : "|orbit" : vessel ? "|vessel" : band ? "|band" : gem ? "|gem" : "");
    const kl = liveNow() ? `${kf}|live-${LIVE_KEY}` : kf;
    return pullNow() ? `${kl}|pull-${PULL_KEY}` : kl;
  };
  mat.needsUpdate = true;
}

const TREE_LIFT_GLSL = treeLiftGlsl(SECT_LOOK.trees.lift);
const PULL_GLSL = sunsetPullGlsl();
const TREE_SHADE_GLSL = treeShadeGlsl(SECT_LOOK.trees.shade);
const RANGE_GLSL = rangeGlsl();
const FOLIAGE_GLSL = foliageGlsl();
const FOLIAGE_GRADE = foliageGradeStatements();
const ROCK_GLSL = rockGlsl();
const ROCK_GRADE = rockGradeStatements();
const GROUND_GRADE = groundGradeStatements();
/** A tag of the range GLSL for the program cache key (a changed constant must recompile). */
const RANGE_KEY = programTag(RANGE_GLSL + FOLIAGE_GLSL + FOLIAGE_GRADE + ROCK_GLSL + ROCK_GRADE + GROUND_GRADE);
/** A tag of the night-baked stops' pull for the program cache key. */
const PULL_KEY = programTag(PULL_GLSL + SUNSET_PULL_APPLY);
const LANTERN_KEY = { gate: programTag(LANTERN_GLSL.gate), summit: programTag(LANTERN_GLSL.summit) };
/** A tag of the live GLSL for the program cache key (its constants are baked in from LIVE_LOOK). */
const LIVE_KEY = programTag(LIVE_PARS + LIVE_APPLY + LIVE_APPLY_TILES + LIVE_APPLY_PAVING + LIVE_SHEEN + liveSurfaceNormalGlsl());

function programTag(src: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < src.length; i++) h = Math.imul(h ^ src.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export type WaterUniforms = Record<string, IUniform>;

/**
 * A pond material's water uniforms. The planar path's (tReflect, uHasReflect, uReflectMatrix, the
 * texture's valid rectangle uReflectClamp and its texel uReflectTexel, the open water's bounds uPondMin / uPondMax and the
 * ripples' clock uWaterTime) are set each frame by reflect/pond.ts; the rest is the analytic path's.
 */
export function createWaterUniforms(w: WaterSurface): WaterUniforms {
  const look = SECT_LOOK.water;
  const glow = linear(look.mirrorGlow).multiplyScalar(look.mirrorGlowGain);
  if (w.disc) {
    SECT_MIRROR.uSectMirrorC.value.set(...w.disc.center);
    SECT_MIRROR.uSectMirrorN.value.set(...w.disc.normal).normalize();
    SECT_MIRROR.uSectMirrorR.value = w.disc.radius;
  }
  return {
    uWaterLevel: { value: w.level },
    uDiscC: { value: new Vector3(...(w.disc?.center ?? [0, 0, 0])) },
    uDiscN: { value: new Vector3(...(w.disc?.normal ?? [0, 0, 1])) },
    uDiscR: { value: w.disc?.radius ?? 0 },
    uDiscGlow: { value: glow },
    uDiscRim: { value: linear(look.mirrorRim) },
    uDiscRimOuter: { value: linear(look.mirrorRimOuter) },
    uDiscRune: { value: linear(look.mirrorRune).multiplyScalar(look.mirrorRuneGain) },
    uDiscBronze: { value: linear(look.mirrorBronze) },
    // Shared, so the journey moves every pond's at once (look-now.ts).
    ...SECT_WATER_SKY,
    tReflect: { value: null },
    uHasReflect: { value: 0 },
    uReflectMatrix: { value: new Matrix4() },
    uReflectClamp: { value: new Vector4(0, 0, 1, 1) },
    uReflectTexel: { value: new Vector2(0, 0) },
    uPondMin: { value: new Vector2(...(w.bounds?.min ?? [-1e9, -1e9])) },
    uPondMax: { value: new Vector2(...(w.bounds?.max ?? [1e9, 1e9])) },
    uWaterTime: { value: 0 },
    uPondTap: { value: new Vector3(0, 0, -100) },
    uBankRadius: { value: new Float32Array(BANK.radii) },
    tPondSoil: { value: getNoiseTexture() },
    tPondWaves: { value: null },
    uPondPhase: { value: -1 },
  };
}

/**
 * Points the ponds' analytic Heart-Mirror at its face as fitted to the face's own triangles
 * (assets.ts mirrorFace: the true normal, the face turned toward the western sun and tilted back),
 * where the glow box the uniforms start from only gives an axis. The mirror's own shading keeps the
 * box's disc (SECT_MIRROR), so it looks as before. No face: left as made.
 */
export function aimPondMirror(uniforms: readonly WaterUniforms[], face: { center: Vec3; normal: Vec3; radius: number } | null): void {
  if (!face) return;
  for (const u of uniforms) {
    (u.uDiscC.value as Vector3).set(...face.center);
    (u.uDiscN.value as Vector3).set(...face.normal).normalize();
    u.uDiscR.value = face.radius;
  }
}

/**
 * Alpha-tested tree cards (lib/sect/card-shading.ts): alpha is scaled up with the mip level so
 * distant cards do not thin out (mip averaging lowers alpha and the cut-off removes it), gently on
 * needle and twig cards so their fans stay needles; with MSAA, alpha to coverage turns the hard
 * cut-out edge into an anti-aliased one (needle and twig cards with the alpha sharpened to a
 * one-pixel ramp); twig cards get the photographed twig's light and dark needles; and lit leaves
 * facing away from the camera toward the sun get a warm rim (back light through the needles),
 * brightest on their thin edges.
 */
export function patchCardMaterial(mat: MeshBasicMaterial, opts: { alphaToCoverage: boolean; sunDir: Vector3; texSize: Vector2 }): void {
  setCardAlphaMode(mat, opts.alphaToCoverage);
  const kind = cardAlphaKind(mat.userData);
  // The switch distances past which the crown shells draw this card's tree (veg.tsx sets them; 0, 0: always the card).
  const far = (mat.userData.sectCardFar as { value: Vector2 } | undefined) ?? { value: new Vector2(0, 0) };
  mat.userData.sectCardFar = far;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uSectTexSize = { value: opts.texSize };
    shader.uniforms.uSectSun = { value: opts.sunDir };
    shader.uniforms.uSectRim = SECT_TREE_RIM;
    shader.uniforms.uSectCardFar = far;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSectCardWorld;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>\n${WORLD_VARYING_VERTEX.replace("vSectWorld", "vSectCardWorld")}`,
      );
    let fs = shader.fragmentShader.replace(
      "#include <common>",
      "#include <common>\nuniform vec2 uSectTexSize;\nuniform vec3 uSectSun;\nuniform vec3 uSectRim;\nuniform vec2 uSectCardFar;\nvarying vec3 vSectCardWorld;",
    );
    // Needle and twig cards cut out with their alpha map (its own UV set and size), read once for
    // the cut-out and the twig's detail; sprite cards with the map's alpha.
    fs = kind
      ? fs.replace("#include <alphamap_fragment>", cardAlphaMapGlsl(kind))
      : fs.replace("#include <map_fragment>", `#include <map_fragment>\n${cardFarCutGlsl()}\n${cardSpriteBoostGlsl()}\n${cardViewFadeGlsl()}`);
    fs = fs
      .replace("#include <alphatest_fragment>", cardAlphaTestGlsl(kind))
      .replace("#include <opaque_fragment>", `${cardRimGlsl()}\n#include <opaque_fragment>`);
    // The twig's colour detail goes on after the grade, which patchMaterial puts right after the
    // cut-out test (the grade is not linear, so the order matters).
    if (kind === "twig") fs = fs.replace("#include <aomap_fragment>", `${cardTwigApplyGlsl()}\n#include <aomap_fragment>`);
    shader.fragmentShader = fs;
  };
  // Read at compile time, so the key follows setCardAlphaMode.
  mat.customProgramCacheKey = () => `${prevKey}|card-${kind ?? "sprite"}|${mat.alphaToCoverage ? "a2c" : "at"}`;
  mat.needsUpdate = true;
}

/** Alpha to coverage on or off for a card material (the cut-off moves with it). */
export function setCardAlphaMode(mat: MeshBasicMaterial, alphaToCoverage: boolean): void {
  mat.alphaToCoverage = alphaToCoverage;
  mat.alphaTest = alphaToCoverage ? 0.4 : 0.42;
}

/**
 * Needle and twig cards (extras.cardAlpha = "needle" | "twig", bake_trees.py): opaque in the file,
 * with the cut-out in the occlusion slot on the second UV set. It becomes the alpha map (on the
 * same UV set; an ao map would darken them instead) before the card patch. True when the material
 * is one.
 */
export function prepareNeedleCard(mat: MeshBasicMaterial): boolean {
  if (!isCutoutCard(mat.userData)) return false;
  if (mat.aoMap && !mat.alphaMap) {
    mat.alphaMap = mat.aoMap;
    mat.aoMap = null;
    mat.needsUpdate = true;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// Runtime textures

let noiseTex: DataTexture | null = null;
let groundNoiseTex: DataTexture | null = null;
let clumpTex: DataTexture | null = null;

/** 256x256 tiling fractal noise (one channel), shared by the cloud sea and the moon. */
export function getNoiseTexture(): DataTexture {
  if (noiseTex) return noiseTex;
  const size = 256;
  const tex = new DataTexture(tilingNoise(size, { basePeriod: 4, octaves: 6, seed: 11 }), size, size, RedFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  noiseTex = tex;
  return tex;
}

/**
 * The ground and rock layers' noise (lib/sect/noise.ts groundNoise, DETAIL_NOISE.ground): 128x128
 * RGBA, about 85 KB with mipmaps. R and G feed the far rock's 3D value noise (read at the top
 * level); B and A are the smooth patch fields of sectGroundTint (detail.ts groundTintGlsl), which
 * the grass tufts read too, and the sheen's waves. Shared, never disposed (like getNoiseTexture).
 */
export function getGroundNoiseTexture(): DataTexture {
  if (groundNoiseTex) return groundNoiseTex;
  const { size, offset, cells } = DETAIL_NOISE.ground;
  const tex = new DataTexture(groundNoise(size, { offset, cells }), size, size, RGBAFormat, UnsignedByteType);
  tex.name = "sect.groundNoise";
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  groundNoiseTex = tex;
  return tex;
}

/**
 * The grass clump field (noise.ts clumpField, DETAIL_NOISE.clump): 256x256, one channel, about 85
 * KB with mipmaps, which fade it to its mean with distance. A little anisotropy for lawns seen at a
 * slant. Built in about 15 ms on first use (the ground noise in about 10). Shared, never disposed.
 */
export function getClumpTexture(): DataTexture {
  if (clumpTex) return clumpTex;
  const { size, cells, mean } = DETAIL_NOISE.clump;
  const tex = new DataTexture(clumpField(size, { cells, mean }), size, size, RedFormat, UnsignedByteType);
  tex.name = "sect.clump";
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  clumpTex = tex;
  return tex;
}

/**
 * Lets the page's own textures go of a canvas that is going (scene.tsx, when the canvas unmounts):
 * the noise fields, shoots, clouds, moon map and the built mask. Each renderer that
 * puts one on the GPU hangs a dispose listener on it that holds the renderer's whole state, and these
 * live for the page: every High-Low-High tier change kept two old renderers alive (about 330 MB).
 * Disposing them drops that canvas's GPU copies and its listeners; the textures keep their data
 * (none of them closes its image), so the next canvas uploads them again as it would anyway.
 */
export function releasePageTextures(): void {
  disposeFinishMaps();
  disposeGateRadiance();
  for (const t of [noiseTex, groundNoiseTex, clumpTex, shoots, CUMULUS.tCumulus.value, MOON_MAP.tMoon.value, SECT_AREAS.tSectBuilt.value]) t?.dispose();
}

function linear(hex: string): Color {
  return new Color(hex);
}

/**
 * After <colorspace_fragment> in a shader with fogLibrary: drawn straight to the sRGB screen (the
 * low tier has no post pass to dither the frame), one 8-bit step of noise against banding in the
 * long sky and cloud-sea gradients. Into the composer's linear buffer it does nothing (the post
 * pass dithers there); the test is a constant the compiler folds.
 */
export const SCREEN_DITHER_GLSL =
  "  if ( linearToOutputTexel( vec4( 0.5 ) ).r > 0.6 ) gl_FragColor.rgb = sectDitherEncoded( gl_FragColor.rgb, gl_FragCoord.xy );";

// ---------------------------------------------------------------------------------------------
// Sky dome

export interface SkyOptions {
  fog: FogConstants;
  texture: Texture | null;
  zenith: string;
  horizon: string;
  below: string;
  fogColor: string;
  sunColor: string;
  look?: SectLook;
  /** A look's stars and sky sun (lib/sect/looks.ts; the default has neither change). */
  frame?: FrameLook;
  /**
   * Build the stars in whatever their amount now (the journey turns them up at run time through
   * the uStars uniform). Without it they are built only when the look has some.
   */
  stars?: boolean;
}

// Both celestial objects see the same wind field. The disc is a separate
// transparent draw, so its transmission needs the dome's coordinates too.
// Premultiplied sky illumination, optical coverage and sun transmission from
// scripts/cloud-light.mjs. The moon sees the same projected volume as the sky.
const CUMULUS = {
  tCumulus: { value: null as Texture | null },
  uCumulus: { value: 0 },
};

function ensureCloudLight(): void {
  if (CUMULUS.tCumulus.value || typeof window === "undefined") return;
  const tex = new Texture();
  tex.name = "sect.cumulus";
  tex.flipY = false;
  tex.wrapS = RepeatWrapping;
  CUMULUS.tCumulus.value = tex;
  const done = (image: ImageBitmap | HTMLImageElement) => {
    tex.image = image;
    tex.needsUpdate = true;
    CUMULUS.uCumulus.value = 1;
  };
  const path = "/sect/fx/cumulus.webp";
  const fail = () => console.warn("[sect] cloud field unavailable, using high wisps only");
  if (typeof createImageBitmap !== "undefined") {
    new WorkerBitmapLoader().setOptions({ premultiplyAlpha: "none", colorSpaceConversion: "none" }).load(path, done, undefined, fail);
  } else {
    new ImageLoader().load(path, done, undefined, fail);
  }
}

const CLOUD_FIELD = /* glsl */ `
uniform sampler2D tCumulus;
uniform float uCumulus;
vec4 cloudField(vec3 d) {
  // A drifting high veil, with finer eddies passing across the lower billows.
  vec2 q = d.xz / (max(d.y, 0.) + .22);
  q = mat2(.16,-.071,.063,.36) * q + vec2(uTime*.00091,.17);
  float sweep = texture2D(tNoise, q).r;
  float fray = texture2D(tNoise, q*7.9 + .31).r;
  float curl = texture2D(tNoise, q*31.3 + uTime*.0021).r;
  float whorl = texture2D(tNoise, q*88.6 + vec2(.17,.31) + uTime*.0031).r;
  // High ice cloud streams across the valley. The footprint changes with
  // elevation, with much finer wisps perpendicular to the prevailing wind.
  vec2 high = mat2(1.8,-1.3,.88,7.3) * q + vec2(.19,fray*.22);
  float veil = texture2D(tNoise, high + curl*.042).r;
  float filament = texture2D(tNoise, high*vec2(4.8,8.1)+whorl*.026).r;
  float strand = smoothstep(.46,.77,.45*sweep + .23*fray + .23*veil + .09*filament);
  float wisps = strand * smoothstep(.023,.24,d.y) * (.44 + veil + .42*filament);
  vec3 v = normalize(d + (cameraPosition-vec3(0.,20.,0.)) * max(0., d.y) * .00023);
  float az = atan(v.z, v.x);
  vec2 uv = vec2(.5 + az * .159154943 + .000091*uTime, asin(clamp(v.y,-1.,1.)) * .72756545);
  uv += vec2(fray-.5,curl-.5)*vec2(.0041,.0068);
  // Keep the azimuth seam out of the mip derivatives.
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  gx.x -= floor(gx.x + .5);
  gy.x -= floor(gy.x + .5);
  vec3 field = textureGrad(tCumulus, uv, gx, gy).rgb;
  float cover = smoothstep(.048,.173,d.y) * (1. - smoothstep(.86,.975,v.y));
  float turbulent = .38*fray+.36*curl+.24*whorl+.12*filament-.55;
  float opacity = clamp(field.g + turbulent * field.g*(1.-field.g)*5.5,0.,1.);
  opacity *= smoothstep(.23,.62,sweep*.66+field.g*.29+.08*veil);
  opacity *= cover * uCumulus * min(1.,.26+1.26*uCoverage);
  return vec4(clamp(field.rb/max(field.g,.08)+vec2(.31,.75)*turbulent,0.,1.), opacity, wisps);
}`;

/**
 * Sky: Blender's clean sky image blended toward the look's painted gradient (peach horizon, rose
 * band, lavender zenith, gold under the sun), layered high clouds with bright sun-side rims, then
 * the haze. The sky image arrives after the dome is built: set uniforms tSky / uHasSky.
 */
export function createSkyMaterial(o: SkyOptions): ShaderMaterial {
  const look = o.look ?? SECT_LOOK;
  const frame = o.frame ?? FRAME_LOOK;
  // A look's stars: their GLSL is only in the shader when there are any, so without them the
  // shader is as it was.
  const stars = o.stars === true || frame.stars > 0;
  const starsPars = stars ? `uniform float uStars;\n${starsGlsl("uStars")}` : "";
  const starsAdd = stars ? "\n  if ( uStars > 0.0 ) col += vec3( 0.86, 0.9, 1.0 ) * sectStars( d ) * exp( - od ) * smoothstep( 0.0, 0.1, d.y );" : "";
  // The reflections' sky (SECT_ENV) is this dome's: the image, the painted gradient, the haze and
  // the sun are the same uniform objects, reset to the look's day colours here (the twilight blends
  // them in place from these).
  const env = SECT_ENV;
  env.tSectSky.value = o.texture;
  env.uSectSkyOn.value = o.texture ? 1 : 0;
  env.uSectEnvZenith.value.set(look.sky.zenith);
  env.uSectEnvMid.value.set(look.sky.mid);
  env.uSectEnvHorizon.value.set(look.sky.horizon);
  env.uSectEnvSunHorizon.value.set(look.sky.sunHorizon);
  env.uSectEnvGradeMix.value = look.sky.gradeMix;
  env.uSectEnvHaze.value.set(o.fogColor);
  env.uSectEnvSunColor.value.set(o.sunColor);
  // A look at night has no sun in the sky (nor in the reflections, which share the uniform).
  if (frame.skySun !== 1) env.uSectEnvSunColor.value.multiplyScalar(frame.skySun);
  env.uSectEnvSunDir.value.set(...o.fog.sunDir).normalize();
  const sky = new ShaderMaterial({
    name: "sect.sky",
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      tSky: env.tSectSky,
      ...CUMULUS,
      uHasSky: env.uSectSkyOn,
      tNoise: { value: getNoiseTexture() },
      uTime: { value: 0 },
      uZenith: { value: linear(o.zenith) },
      uHorizon: { value: linear(o.horizon) },
      uBelow: { value: linear(o.below) },
      uFogColor: env.uSectEnvHaze,
      uSunColor: env.uSectEnvSunColor,
      uLookZenith: env.uSectEnvZenith,
      uLookMid: env.uSectEnvMid,
      uLookHorizon: env.uSectEnvHorizon,
      uLookSun: env.uSectEnvSunHorizon,
      uGradeMix: env.uSectEnvGradeMix,
      uCloudSunLit: { value: linear(look.skyClouds.sunLit) },
      uCloudLit: { value: linear(look.skyClouds.lit) },
      uCloudShade: { value: linear(look.skyClouds.shade) },
      uCloudRim: { value: linear(look.skyClouds.rim) },
      uCoverage: { value: look.skyClouds.coverage },
      uStars: { value: frame.stars },
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`,
    fragmentShader: /* glsl */ `
uniform sampler2D tSky;
uniform sampler2D tNoise;
uniform float uHasSky;
uniform float uTime;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uBelow;
uniform vec3 uFogColor;
uniform vec3 uSunColor;
uniform vec3 uLookZenith;
uniform vec3 uLookMid;
uniform vec3 uLookHorizon;
uniform vec3 uLookSun;
uniform float uGradeMix;
uniform vec3 uCloudSunLit;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uCloudRim;
uniform float uCoverage;
varying vec3 vDir;
${fogLibrary(o.fog)}${starsPars}
${CLOUD_FIELD}
void main() {
  vec3 d = normalize( vDir );
  vec3 col;
  if ( uHasSky > 0.5 ) {
    vec2 uv = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 + 0.5 );
    col = texture2D( tSky, uv ).rgb;
  } else {
    col = d.y >= 0.0 ? mix( uHorizon, uZenith, sqrt( clamp( d.y, 0.0, 1.0 ) ) ) : uBelow;
  }
  float h = clamp( d.y, 0.0, 1.0 );
  vec3 sunH = normalize( vec3( SECT_SUN_DIR.x, 0.0, SECT_SUN_DIR.z ) );
  vec3 dh = normalize( vec3( d.x, 0.0, d.z ) + vec3( 1e-5, 0.0, 0.0 ) );
  // Held to 0..1, as in sectEnvSky (lib/sect/glsl.ts POW_BASE_NOTE).
  float sunSide = clamp( dot( dh, sunH ) * 0.5 + 0.5, 0.0, 1.0 );
  vec3 grad = mix( uLookHorizon, uLookMid, smoothstep( 0.03, 0.22, h ) );
  grad = mix( grad, uLookZenith, smoothstep( 0.18, 0.75, h ) );
  grad = mix( grad, uLookSun, pow( sunSide, 4.0 ) * ( 1.0 - smoothstep( 0.0, 0.45, h ) ) );
  col = mix( col, grad, uGradeMix * smoothstep( -0.05, 0.0, d.y ) );
  float od = sectHazeDepth( cameraPosition.y, max( d.y, 0.004 ), 40000.0 ) * SECT_SKY_HAZE;
  vec3 haze = sectHazeColor( uFogColor, d );
  col = mix( col, haze, 1.0 - exp( - od ) );${starsAdd}
  vec4 clouds = cloudField(d);
  float veil = clouds.z;
  vec3 lit = mix(uCloudLit, uCloudSunLit, smoothstep(.08,.89,sunSide));
  col = mix(col, mix(haze,lit,.83), clouds.w * (.14+.55*uCoverage));
  // Direct transmission from the western key, with diffuse light reflected
  // up into the lower surface of each cloud. Keep the lee side cool.
  float direct = smoothstep(.015,.83,clouds.y);
  float rim = pow(1.-clouds.z,1.5) * (.26+.74*direct);
  vec3 cc = uCloudShade * (.57+.42*clouds.x) * vec3(.78,.91,1.08);
  cc = mix(cc,lit*(.79+.34*clouds.x),.09+.91*direct);
  cc += uCloudRim * (.32*rim+.123*direct*direct) * (.44+.8*sunSide);
  float distanceFog = mix(.56,.04,smoothstep(.07,.40,h));
  col = mix(col,mix(cc,haze,distanceFog),veil);
  float c = dot( d, SECT_SUN_DIR );
  float cs = max( c, 0.0 );
  // The sun's light in the air: a tight aureole, a wider glow, the broad lobe. Screened onto the sky,
  // not added: the sky by the sun is already near 1.0, and a sum past it reaches the hue clip, which
  // keeps the hue of what it scales down (right for a lantern, wrong here: it drew a flat pink
  // plate with a hard rim round the sun). Screened, the sky whitens smoothly toward the disc.
  vec3 glow = uSunColor * ( pow( cs, 1800.0 ) * 1.0 + pow( cs, 350.0 ) * 0.34 + pow( cs, 12.0 ) * 0.16 );
  col = 1.0 - ( 1.0 - min( col, vec3( 1.0 ) ) ) * ( 1.0 - min( glow, vec3( 1.0 ) ) );
  // The disc: white-hot, soft at the limb, just hot enough to bloom.
  col += mix( uSunColor, vec3( 1.0 ), 0.88 ) * ( smoothstep( 0.99986, 0.99996, c ) * 4.0 )
    * (1. - .94 * veil) * smoothstep(0., .07, uSunColor.r);
  gl_FragColor = vec4( col, 1.0 );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
${SCREEN_DITHER_GLSL}
}
`,
  });
  sky.onBeforeCompile = ensureCloudLight;
  return sky;
}

// ---------------------------------------------------------------------------------------------
// Moon

/**
 * The moon's face (public/sect/fx/moon.webp): the near side seen square on, an orthographic
 * projection of NASA's public-domain LRO colour mosaic (Scientific Visualization Studio, CGI Moon
 * Kit, lroc_color_2k), 1024 px, about 100 KB. Beside the sets like the other fx files.
 */
export const MOON_TEXTURE_URL = "/sect/fx/moon.webp";
/** The map's mean linear albedo (its disc averages sRGB 169, 165, 164), so the shader can normalise it. */
const MOON_MEAN = [0.4, 0.38, 0.375] as const;

/** The moon map, shared by every moon material: uHasMoon turns 1 once it has arrived. */
const MOON_MAP = {
  tMoon: { value: null as Texture | null },
  uHasMoon: { value: 0 },
};

/** Starts loading the moon map once (on the first moon shader compile, so tests never fetch it). */
function ensureMoonTexture(): void {
  if (MOON_MAP.tMoon.value || typeof window === "undefined") return;
  const tex = new Texture();
  tex.name = "sect.moon";
  tex.colorSpace = SRGBColorSpace;
  // ImageBitmaps are not flipped on upload; the image element path is told the same, so the shader
  // reads row 0 (north) at v = 0 either way.
  tex.flipY = false;
  tex.anisotropy = 4;
  MOON_MAP.tMoon.value = tex;
  const done = (image: ImageBitmap | HTMLImageElement) => {
    tex.image = image;
    tex.needsUpdate = true;
    MOON_MAP.uHasMoon.value = 1;
  };
  const failed = (e: unknown) => console.warn("[sect] the moon texture failed to load; the moon stays plain", e);
  if (typeof createImageBitmap !== "undefined") {
    new WorkerBitmapLoader().setOptions({ premultiplyAlpha: "none", colorSpaceConversion: "none" }).load(MOON_TEXTURE_URL, done, undefined, failed);
  } else {
    new ImageLoader().load(MOON_TEXTURE_URL, done, undefined, failed);
  }
}

/**
 * The moon: the real near side (MOON_TEXTURE_URL) kept north-up whatever the camera's roll, its
 * maria softened a little for a hazy evening sky, gently darker toward the limb, then the sky's
 * haze. Until the map arrives (and for good if it fails) a plain disc with soft noise patches.
 */
export function createMoonMaterial(fog: FogConstants, color: string, fogColor: string): ShaderMaterial {
  const m = new ShaderMaterial({
    name: "sect.moon",
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      tNoise: { value: getNoiseTexture() },
      uColor: { value: linear(color) },
      uFogColor: { value: linear(fogColor) },
      uCoverage: { value: SECT_LOOK.skyClouds.coverage },
      uTime: { value: 0 },
      ...MOON_MAP,
      ...CUMULUS,
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  // The disc turns with the camera; turn its face back so the moon's north stays up.
  vec3 ax = normalize( mat3( modelMatrix ) * vec3( 1.0, 0.0, 0.0 ) );
  vec3 ay = normalize( mat3( modelMatrix ) * vec3( 0.0, 1.0, 0.0 ) );
  float a = atan( ax.y, ay.y );
  vec2 p = uv * 2.0 - 1.0;
  vUv = vec2( cos( a ) * p.x - sin( a ) * p.y, sin( a ) * p.x + cos( a ) * p.y ) * 0.5 + 0.5;
  vec4 wp = modelMatrix * vec4( position, 1.0 );
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
    fragmentShader: /* glsl */ `
uniform sampler2D tNoise;
uniform sampler2D tMoon;
uniform float uHasMoon;
uniform float uCoverage;
uniform float uTime;
${CLOUD_FIELD}
uniform vec3 uColor;
uniform vec3 uFogColor;
varying vec2 vUv;
varying vec3 vWorld;
${fogLibrary(fog)}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length( p );
  if ( r > 1.0 ) discard;
  vec3 alb;
  if ( uHasMoon > 0.5 ) {
    alb = texture2D( tMoon, vec2( vUv.x, 1.0 - vUv.y ) ).rgb / ${glslVec3([...MOON_MEAN])};
    // Mostly the map's light and dark (maria, rays), a little of its colour; a touch less contrast
    // through the evening air.
    alb = mix( vec3( dot( alb, SECT_LUMA ) ), alb, 0.4 );
    alb = mix( vec3( 1.0 ), alb, 0.9 ) * 0.8;
  } else {
    float n = texture2D( tNoise, vUv * 0.9 + 0.17 ).r;
    float n2 = texture2D( tNoise, vUv * 2.7 + 0.41 ).r;
    alb = vec3( 1.0 - ( smoothstep( 0.5, 0.78, n ) * 0.2 + ( n2 - 0.5 ) * 0.08 ) );
  }
  // A full moon barely darkens at the limb (the regolith scatters back toward the sun); a little
  // keeps it a sphere.
  float mu = sqrt( max( 1.0 - r * r, 0.0 ) );
  float limb = 0.74 + 0.26 * pow( mu, 0.55 );
  vec3 col = uColor * alb * limb;
  vec3 rd = normalize( vWorld - cameraPosition );
  float od = sectHazeDepth( cameraPosition.y, max( rd.y, 0.004 ), 40000.0 ) * SECT_SKY_HAZE;
  col = mix( col, sectHazeColor( uFogColor, rd ), ( 1.0 - exp( - od ) ) * 0.75 );
  vec4 clouds = cloudField(rd);
  float transmittance = (1. - .76 * clouds.z) * (1. - .15 * clouds.w);
  gl_FragColor = vec4( col, (1. - smoothstep( .987, 1., r )) * .97 * transmittance );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
}
`,
  });
  m.onBeforeCompile = ensureMoonTexture;
  return m;
}

/** The linear grey a glow is assumed to light on the Low tier's screen: the sky behind the moon at 93 and 1647. */
const GLOW_SCREEN_BACK = 0.3;

/**
 * A soft additive glow (the moon's halo). It writes linear light and never encodes it (nor do the
 * other additive lights here, the beams and the dome): into the composer's linear buffer the
 * encode does nothing anyway, and straight onto the sRGB screen (the Low tier) encoding a glow
 * before it is added brightened its faint tail many times over (sRGB(0.02) is 0.15), so the halo
 * burned a white blot across half the sky at the summit.
 *
 * Added unencoded onto that screen, the halo still showed 1.3-1.7 times as bright as on High over
 * the bright evening sky (the sRGB curve is flat there), so on the Low tier it adds the step its
 * light makes over a typical sky behind the moon (glsl.ts screenAdd, GLOW_SCREEN_BACK).
 *
 * The lights that only add (this halo, the beams, shafts and dome, the fires, embers and motes) do
 * not take the look's frame grade on the Low tier, as the shaders that cover what is behind them do
 * (SCREEN_GRADE_GLSL). On High the post pass grades the light together with what it lands on, and
 * keeps bright glows through its own gain; a shader that adds on top cannot know what is under it.
 */
export function createGlowMaterial(color: string, strength: number): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.glow",
    transparent: true,
    depthWrite: false,
    ...ADD_LIGHT,
    fog: false,
    uniforms: { uColor: { value: linear(color) }, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`,
    fragmentShader: /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
varying vec2 vUv;
${SCREEN_CLIP_GLSL}${SCREEN_ADD_GLSL}
void main() {
  float r = length( vUv * 2.0 - 1.0 );
  float a = exp( - r * r * 5.0 ) * smoothstep( 1.0, 0.7, r );
  // Straight onto the sRGB screen (the Low tier): the step this light makes over the sky behind it
  // (about linear grey ${glslFloat(GLOW_SCREEN_BACK)} at both moon stops), as High's add in linear shows it.
  gl_FragColor = vec4( sectScreenAdd( uColor * a * uStrength, ${glslFloat(GLOW_SCREEN_BACK)} ), 1.0 );
}
`,
  });
}

// ---------------------------------------------------------------------------------------------
// Cloud sea

// Ridges and open sky see the same moving cloud layer. The rock shader
// only samples it near the foot of the slope, so supply derivatives
// before branching to keep mip selection stable along the seam.
export const CLOUD_SEA_GLSL = /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uTop;
uniform vec3 uShadow;
uniform vec3 uFogColor;
uniform vec3 uRim;
// 1 - |2n - 1|: broad high masses where the noise sits near its mean, sinking into hollows where it
// strays (a stretched |2n - 1|, the textbook billow, left the sea one flat bright sheet with
// sub-pixel creases).
float sectBillow( vec2 uv, vec2 dx, vec2 dy ) {
  return 1.0 - abs( textureGrad( tNoise, uv, dx, dy ).r * 2.0 - 1.0 );
}
float billow( vec2 p, vec2 dx, vec2 dy ) {
  return sectBillow( p / 1900.0 + uTime * vec2( 0.0011, 0.0006 ), dx / 1900., dy / 1900. ) * 0.5
    + sectBillow( p / 640.0 + uTime * vec2( -0.0009, 0.0016 ) + 0.37, dx / 640., dy / 640. ) * 0.32
    + sectBillow( p / 230.0 + uTime * vec2( 0.0021, -0.0012 ) + 0.71, dx / 230., dy / 230. ) * 0.18;
}
vec3 sectSeaColor( vec3 world, vec2 dx, vec2 dy ) {
  vec2 p = world.xz;
  vec3 rd = world - cameraPosition;
  float t = length( rd );
  rd /= max( t, 1e-3 );
  vec2 sunH = normalize( SECT_SUN_DIR.xz + vec2( 1e-5, 0.0 ) );
  float h = billow( p, dx, dy );
  // Toward the sun: a short step for the slope (lit faces), a long one for a taller dome's shadow.
  float hs = billow( p + sunH * 45.0, dx, dy );
  float hf = billow( p + sunH * 260.0, dx, dy );
  float lit = clamp( 0.5 + ( hs - h ) * 5.5, 0.0, 1.0 );
  float shade = smoothstep( 0.02, 0.16, hf - h );
  float k = clamp( lit * 0.6 + h * 0.8 - shade * 0.5 - 0.1, 0.0, 1.0 );
  // Relief fades out far away (and at a grazing glance), where it would only shimmer.
  float relief = 1.0 - smoothstep( 1800.0, 6500.0, t );
  k = mix( 0.55, smoothstep( 0.12, 0.85, k ), relief );
  // Centred on the cloud layer's colour: warm sunlit tops, cool lavender hollows.
  vec3 col = mix( mix( uShadow, SECT_CLOUD_FOG, 0.3 ), mix( SECT_CLOUD_FOG, uTop, 0.65 ) * 1.14, k );
  // Crests seen toward the sun catch a silver-gold rim.
  float toward = pow( max( dot( rd, SECT_SUN_DIR ), 0.0 ), 4.0 );
  col += uRim * toward * smoothstep( 0.55, 0.9, lit ) * h * relief * 0.35;
  float od = sectHazeDepth( cameraPosition.y, rd.y, t ) * 1.4;
  vec3 haze = sectHazeColor( uFogColor, rd );
  col = mix( col, haze, 1.0 - exp( - od ) );
  col = mix( col, haze, smoothstep( 4500.0, 8400.0, t ) );
  return col;
}
`;

/**
 * The endless sea of cloud below the sect, solid (the sky and the haze rely on it hiding what lies
 * beneath). Billowed relief: three octaves of noise folded into broad masses and hollows, drifting
 * slowly, lit by the low sun (slopes toward it bright, a mass's far side and the hollows behind a
 * taller one in shade), with a silver rim on crests seen toward the sun. Its colour is centred on
 * the cloud layer's own (SECT_CLOUD_FOG, what geometry sinking into the cloud turns to), so a cliff
 * meeting the sea fades into it instead of ending on a bright ring; the relief softens with distance
 * before the haze takes it.
 */
export function createCloudSeaMaterial(fog: FogConstants, top: string, shadow: string, fogColor: string): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.cloudsea",
    fog: false,
    uniforms: {
      tNoise: { value: getNoiseTexture() },
      uTime: { value: 0 },
      uTop: { value: linear(top) },
      uShadow: { value: linear(shadow) },
      uFogColor: { value: linear(fogColor) },
      uRim: { value: linear(SECT_LOOK.puffs.rim) },
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4( position, 1.0 );
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
    fragmentShader: /* glsl */ `
varying vec3 vWorld;
${fogLibrary(fog)}
${CLOUD_SEA_GLSL}
void main() {
  gl_FragColor = vec4( sectSeaColor( vWorld, dFdx(vWorld.xz), dFdy(vWorld.xz) ), 1.0 );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
${SCREEN_DITHER_GLSL}
}
`,
  });
}

// ---------------------------------------------------------------------------------------------
// Waterfalls: falling streaks from 3D noise in world space (stand-in meshes have no UVs)

export function createWaterfallMaterial(color: string, opacity = 0.85): ShaderMaterial {
  const material = new ShaderMaterial({
    name: "sect.waterfall",
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
    uniforms: {
      ...UniformsUtils.merge([UniformsLib.fog, { uTime: { value: 0 }, uColor: { value: linear(color) }, uOpacity: { value: opacity } }]),
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vWorld;
void main() {
  vec4 local = vec4( position, 1.0 );
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
  #endif
  vec4 wp = modelMatrix * local;
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vWorld;
float h3( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float vnoise( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
void main() {
  vec3 p = vWorld;
  float n1 = vnoise( vec3( p.x * 0.45, p.y * 0.05 + uTime * 1.1, p.z * 0.45 ) );
  float n2 = vnoise( vec3( p.x * 1.3, p.y * 0.12 + uTime * 2.2, p.z * 1.3 ) + 7.0 );
  float streak = smoothstep( 0.3, 0.85, n1 * 0.62 + n2 * 0.38 );
  vec3 col = uColor * mix( 0.78, 1.12, streak );
  gl_FragColor = vec4( col, uOpacity * ( 0.4 + 0.6 * streak ) );
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`,
  });
  enableFogEncodeOnce(material);
  return material;
}

export interface SheetOptions {
  /** Toward the sun (three space): the water glows when the camera looks toward it. */
  sunDir?: Vector3;
}

// Ice-Fire Island's two sheets in formation_water. The exported drop is
// 386 m, the fallback corner quads start 15 m lower. Streams have negative height.
const ICE_FALL = /* glsl */ `
bool sectIceFall( float height, vec2 xz ) {
  vec2 d = xz - vec2(364., -989.);
  return height > 350. && dot(d,d) < 24.*24.;
}
`;

/**
 * Waterfall sheets and streams (water GLBs and the corner quads), in the main fogged pass. Reads
 * the per-vertex `aFall` (lib/sect/waterfall.ts: metres across, metres below the lip, height, lip
 * width; a stream's z < 0 says where its foot is; assets.ts prepareWaterSheets adds it at load)
 * and the vertex colour (r a per-sheet seed, g the flow / 2, b the layer: 0 core, 0.5 side
 * curtain, 1 front veil).
 *
 * Every pattern rides the water: its phase is rate x (seconds since the lip - time), so streaks
 * fall exactly as fast as the water there (gravity with drag: they speed up and stretch on the way
 * down) at sizes set in metres. Three layers: clumps (noise, x1), fine streaks (noise, x1.7) and
 * the photographed strands (fx/strands.webp, until it arrives a flat grey). A smooth, glassy lip
 * over the top SHEET.lip of the height breaks into white water; the lower 40 % tears into clumps;
 * the edges are ragged and stranded; the water reaches the pool (a 5 % fade). Looking toward the
 * sun it glows (as the cloud puffs do), and the lip's highlight and the sparkles go a little above
 * 1.0 so bloom (mid and high tiers) catches them. Shares uTime with the stand-in waterfall material.
 */
export function createWaterfallSheetMaterial(
  time: IUniform<number>,
  look: SectLook["waterfall"] = SECT_LOOK.waterfall,
  opts: SheetOptions = {},
): ShaderMaterial {
  const uniforms: Record<string, IUniform> = UniformsUtils.merge([
    UniformsLib.fog,
    {
      uColor: { value: linear(look.color) },
      uFoam: { value: linear(look.foam) },
      uGlass: { value: linear(SHEET.glass) },
      uSunColor: { value: linear(SHEET.glow) },
      uSunDir: { value: (opts.sunDir ?? new Vector3(0, 0.3, -1)).clone().normalize() },
      uOpacity: { value: look.opacity },
      uHasStrands: { value: 0 },
      tNoise: { value: null },
      tStrands: { value: null },
    },
  ]);
  // Shared objects (merge clones values): the noise texture, the clock of the other waterfalls and
  // the look's run-time haze.
  uniforms.tNoise = { value: getNoiseTexture() };
  uniforms.uSectLook = SECT_LOOK_GPU.uSectLook;
  uniforms.uTime = time;
  uniforms.uCascadeProfile = { value: CASCADE_PROFILE };
  const f = glslFloat;
  const material = new ShaderMaterial({
    name: "sect.waterfall.sheet",
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
    vertexColors: true,
    uniforms,
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aFall;
attribute float aPour;
uniform float uTime;
${fallGlsl()}
${CASCADE_FLOW}
${CASCADE_LIGHT}
${ICE_FALL}
${GLACIER_WIND}
varying vec2 vUv;
varying vec3 vSeed;
varying vec4 vFall;
varying float vPour;
varying vec3 vView;
void main() {
  vUv = uv;
  #ifdef USE_COLOR
    vSeed = color.rgb;
  #else
    vSeed = vec3( 0.0, 0.5, 0.0 );
  #endif
  vFall = aFall;
  vPour = aPour;
  vec4 wp = modelMatrix * vec4( position, 1.0 );
  // Both the spring and its falling sheets touch the same outcrop.
  // Deform them in world space so the seam stays closed under waves.
  vec3 sill = wp.xyz - vec3(214.082,296.005,-1346.046);
  if (abs(sill.y) < 3.4 && dot(sill.xz,sill.xz) < 38.) {
    float across = dot(sill.xz,vec2(.75939988,.65062418));
    float outflow = dot(sill.xz,vec2(-.65062418,.75939988));
    float t = uTime - .28*outflow;
    float head = smoothstep(-3.04,-1.45,outflow)*smoothstep(-3.34,-.17,sill.y);
    float boil = .069*sin(6.1*across-3.64*t)+.061*sin(2.94*across+1.93*t);
    float shelf = .117*sin(4.01*across-.81)+.161*cos(1.71*across-.3);
    wp.y += head*(shelf+boil);
  }
  if ( aPour > 0.5 && aFall.z > 0.0 ) {
    // Blender's UV1 retains the height before the notch was reshaped.
    // Preserve its zero at the curled lip and join the actual fall by
    // the next metre, including the submerged extension at the foot.
    float d = mix(aFall.y,.9-sill.y,smoothstep(.0,1.,aFall.y));
    float sink = plungeDepth*smoothstep(plungeStart,cascadeDrop,d);
    wp.y -= sink;
    vFall.y = d + sink;
    vFall.z = cascadeDrop + plungeDepth;
    float age = sectFallSeconds(vFall.y);
    float released = uTime-age;
    vec2 drift = cascadeDrift(released,age,d,aFall.x,vSeed);
    wp.xz += mat2(.75939988,.65062418,-.65062418,.75939988)*drift;
    wp.y += .067*smoothstep(.12,.72,d)*(1.-smoothstep(.94,33.,d))*sin(5.3*aFall.x+4.1*released);
  } else if ( aFall.z > 350. && vSeed.x > 1. ) {
    wp.xz += iceOutflow(sectFallSeconds(aFall.y),vSeed,aFall.x);
  } else if ( sectIceFall(aFall.z, wp.xz) ) {
    // The wind carries spray away from the ice. Leave the lip anchored
    // and let the front veil fan out a little faster than the heavy core.
    float age = sectFallSeconds(aFall.y);
    float gust = .43*sin(1.53*(age-uTime)) + .21*sin(2.72*(age-uTime)+.76);
    float driftM = smoothstep(1.,7.,age) * (2.1 + gust + 1.25*vSeed.z);
    wp.xz += vec2(.87,.49)*driftM;
    wp.z -= smoothstep(8.,122.,aFall.y)*aFall.x*(.19 + .29*vSeed.z);
  }
  vCascadeLight = aPour > 0.5 ? cascadeLight(wp.xyz) : vec3(1.);
  vView = wp.xyz - cameraPosition;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uFoam;
uniform vec3 uGlass;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uOpacity;
uniform float uHasStrands;
uniform sampler2D tNoise;
uniform sampler2D tStrands;
varying vec2 vUv;
varying vec3 vSeed;
varying vec4 vFall;
varying float vPour;
varying vec3 vView;
${fallGlsl()}
${CASCADE_FLOW}
${CASCADE_SHEET}
${ICE_FALL}
${GLACIER_SHEET}
void main() {
  float H = max( abs( vFall.z ), 0.01 );
  float stream = vFall.z < 0.0 ? 1.0 : 0.0;
  float W = max( vFall.w, 0.1 );
  // Sheets: metres below the lip, p the share of the height. Streams: metres along the flow (it runs
  // downhill both ways off a crest), p from z = -( 1 + the share of the strip from its head ).
  float below = stream > 0.5 ? max( vFall.y, 0.0 ) : clamp( vFall.y, 0.0, H );
  float p = stream > 0.5 ? clamp( H - 1.0, 0.0, 1.0 ) : below / H;
  float x = vFall.x;
  float seed = vSeed.x;
  float curtain = 1.0 - abs( vSeed.z * 2.0 - 1.0 );
  float veil = smoothstep( 0.75, 1.0, vSeed.z );
  // Seconds since the lip: free fall with drag (streams flow at a steady pace).
  float tau = mix( sectFallSeconds( below ), below / SECT_STREAM_SPEED, stream );
  // Patterns ride the water: phase = rate * ( tau - time ). fract() keeps the precision; every texture tiles at 1.
  float k = ${f(SHEET.k)} * ( 0.9 + 0.2 * vSeed.y );
  float kB = k * ${f(SHEET.streakRate)};
  float clumpM = ${f(SHEET.clumpTileM)} * clamp( sqrt( W / ${f(SHEET.clumpRefWidthM)} ), 1.0, ${f(SHEET.clumpMaxScale)} );
  float nA = texture2D( tNoise, vec2( x / clumpM + seed * 7.13, tau * k - fract( uTime * k ) ) ).r;
  float nB = texture2D( tNoise, vec2( x / ${f(SHEET.streakTileM)} + 0.37 + seed * 3.71,
    tau * kB - fract( uTime * kB * ${f(SHEET.streakSpeed)} ) ) ).r;
  float strandRate = mix( ${f(SHEET.strandRate)}, 2.71, vPour );
  float strandAcross = x / ${f(SHEET.strandTileM)} * ( 1.0 + vPour * 1.13 ) + seed * 0.61;
  strandAcross += vPour * ( 0.125 * ( nA - 0.5 ) + 0.043 * ( nB - 0.5 ) );
  float st = texture2D( tStrands, vec2( strandAcross, tau * strandRate - fract( uTime * strandRate ) ) ).r;
  st = mix( 0.45, st, uHasStrands );
  // Far away the tiles' repeats line up into a lattice (a zipper down a far cliff): past about
  // 150 m the patterns give way to long soft streaks that only vary across the fall, drifting down.
  // (Fetched everywhere: an implicit-LOD fetch must stay out of non-uniform control flow.)
  float far = smoothstep( ${f(SHEET.farFrom)}, ${f(SHEET.farTo)}, length( vView ) );
  float soft = texture2D( tNoise, vec2( x / max( W * 0.5, 3.0 ) + seed * 5.3, tau * 0.05 - fract( uTime * 0.05 ) ) ).r * 0.6
    + texture2D( tNoise, vec2( x / max( W * 0.16, 1.5 ) + seed * 2.1, tau * 0.16 - fract( uTime * 0.16 ) ) ).r * 0.4;
  // The ragged sides keep some of the near patterns.
  float nAe = mix( nA, 0.3 + 0.45 * soft, far * 0.6 );
  float ste = mix( st, 0.25 + 0.5 * soft, far * 0.6 );
  nA = mix( nA, 0.3 + 0.45 * soft, far );
  nB = mix( nB, 0.42 + 0.2 * soft, far );
  st = mix( st, 0.25 + 0.5 * soft, far );
  // Along the fall: a glassy lip, white water below it, clumps tearing apart toward the foot.
  float q = mix( p, 0.3, stream );
  float lip = 1.0 - smoothstep( ${f(SHEET.lip * 0.3)}, ${f(SHEET.lip * 1.5)}, q );
  float aer = smoothstep( ${f(SHEET.lip * 0.5)}, ${f(SHEET.lip * 3.5)}, q );
  float streak = smoothstep( 0.35, 0.75, nA * 0.5 + nB * 0.5 );
  float strand = smoothstep( 0.35, 0.8, st );
  float white = mix( streak, strand, 0.6 );
  white = mix( white * 0.35, 0.15 + 0.85 * white, aer );
  white = mix( white, 0.5 + 0.5 * white, smoothstep( 0.5, 1.0, q ) );
  // Clear water between the strands is thinner and darker (it shows the rock behind); foam is dense.
  // The glassy lip is clear water too: see-through, with smooth ridges that catch the light.
  float ridge = smoothstep( 0.45, 0.85, nB );
  float a = mix( uOpacity * ( mix( 0.22, 0.32, aer ) + 0.68 * max( white, streak * 0.8 ) ), 0.34 + 0.3 * ridge, lip );
  // A pour (lib/sect/pour.ts: water leaving a notch): over the edge it is deep, so its lip hides the
  // notch and the water behind it, thinning to the usual see-through water as it falls.
  float deep = vPour * lip * ( 1.0 - stream );
  a = mix( a, max( a, ${f(SHEET.pourOpacity)} ), deep );
  float tear = smoothstep( ${f(SHEET.breakup)}, 1.0, q ) * ( 0.5 + 0.15 * curtain );
  a *= mix( 0.12, 1.0, smoothstep( tear - 0.08, tear + 0.08, nA * 0.55 + st * 0.45 ) );
  // Ragged, stranded sides: the edge (metres from the nearest side at the lip's scale) is pushed in
  // and out by the strands and clumps, more lower down.
  float e = min( vUv.x, 1.0 - vUv.x ) * W;
  float band = clamp( 0.16 * W, 0.4, 3.5 ) * ( 1.0 + 0.8 * q );
  float side = smoothstep( 0.0, band * 0.7, e + ( ( ste - 0.45 ) * 1.2 + ( nAe - 0.5 ) * 1.4 ) * band );
  // A pour is seen from close by, where a torn outline reads as a white ribbon cut out of the rock.
  // Its water thins toward its sides instead: whole in the middle, then separate threads that get
  // fewer and fainter, then a little spray. across is 0 at a side and 1 in the middle; the water
  // thins over the outer reach of each half (little of it at the crest, where the notch's walls
  // hold the water together). Long threads (noise stretched down the fall) and the strands decide
  // where water is left: the threshold falls from above the noise at the side to under it inside.
  float thread = texture2D( tNoise, vec2( x / ${f(SHEET.pourThreadM)} + seed * 1.7, tau * ${f(SHEET.pourThreadRate)} - fract( uTime * ${f(SHEET.pourThreadRate)} ) ) ).r;
  float fallen = smoothstep( 0.3, ${f(SHEET.pourThinOver)}, below );
  // The line where the threads start wanders in and out down the fall (the clumps, metres long).
  float across = clamp( 2.0 * e / W + ( nAe - 0.5 ) * ${f(SHEET.pourWander)} * fallen, 0.0, 1.0 );
  float reach = mix( ${f(SHEET.pourThin[0])}, ${f(SHEET.pourThin[1])}, fallen );
  float thin = smoothstep( 0.0, reach, across );
  float cut = mix( ${f(SHEET.pourCut[0])}, ${f(SHEET.pourCut[1])}, thin );
  float threads = smoothstep( cut - ${f(SHEET.pourEdge)}, cut + ${f(SHEET.pourEdge)}, thread * 0.6 + ste * 0.4 ) * mix( ${f(SHEET.pourFaint)}, 1.0, thin ) * smoothstep( 0.0, 0.04, 2.0 * e / W );
  float pour = vPour * ( 1.0 - stream );
  side = mix( side, threads, pour );
  // A crisp lip (0.4 m), its line a little uneven; the water reaches the pool. A stream fades out at
  // its foot (its lower end) only: its smallest metres along the flow may be on a crest mid-strip.
  // A pour starts on a clean line (the water's level in its notch).
  float head = stream > 0.5 ? 1.0 : smoothstep( 0.0, mix( 0.4, 0.05, vPour ), below + ( nB - 0.5 ) * 0.25 * ( 1.0 - vPour ) );
  float ends = head * ( 1.0 - smoothstep( ${f(1 - SHEET.footFade)}, 1.0, p ) );
  float shape = side * ends * mix( 1.0, 0.72, curtain ) * mix( 1.0, 0.35, veil );
  a *= shape;
  // Fine spray hangs beside a pour's falling water: a faint white haze over its thin sides, none at
  // the crest (the water has not broken yet) and none at the very edge.
  float haze = pour * ${f(SHEET.pourHaze)} * aer * ( 1.0 - thin ) * smoothstep( 0.0, 0.3, across ) * ends * ( 1.0 - veil );
  white = max( white, step( a, haze ) * step( 0.001, haze ) );
  a = max( a, haze );
  vec3 col = mix( mix( uGlass, uColor, 0.55 ), uFoam, white );
  col = mix( col, uGlass * ( 0.75 + 0.6 * ridge ), lip * ( 1.0 - veil ) );
  // The lip's bright bend and shimmer, sparkles in the white water, and the glow toward the sun.
  float bend = smoothstep( 0.05, 0.25, below ) * ( 1.0 - smoothstep( 0.35, max( 0.9, H * 0.015 ), below ) ) * ( 1.0 - stream );
  float shimmer = smoothstep( 0.55, 0.9, nB ) * lip;
  float toward = pow( max( dot( normalize( vView ), uSunDir ), 0.0 ), 5.0 );
  float sparkle = smoothstep( 0.78, 0.94, nB ) * smoothstep( 0.6, 0.85, st ) * aer;
  col += uSunColor * ( ( bend * ( 0.5 + 0.7 * nB ) * 0.6 + shimmer * 0.35 + sparkle * ( 0.45 + 1.1 * toward ) ) * ( 1.0 - veil )
    + toward * ( 0.25 + 0.55 * clamp( 1.0 - a, 0.0, 1.0 ) ) * 0.9 );
  a = max( a, toward * 0.18 * shape );
  vec3 curl = cross(dFdx(vView),dFdy(vView));
  // Localised to the grounded pour. The other falls keep their original
  // stream, fog and thin-sheet shading, with the same shared textures.
  if ( pour > 0.5 ) {
    float levels = clamp( log2( max( 1.0, length(vView) * 0.087 ) ), 0.0, 5.0 );
    float droplets = textureLod( tNoise, vec2( x * 0.84 + nA * 0.29, tau * 3.86 - fract( uTime * 3.86 ) ), levels ).r;
    vec4 body = cascadeSheet( below, tau, vec4( nA, nB, st, thread ), vec2( soft, droplets ), far, side );
    float jet = smoothstep( .036, .71, below );
    float crash = 1. - smoothstep(cascadeDrop+.02,cascadeDrop+.61,below);
    col = mix( col, body.rgb, jet );
    a = mix( a, body.a * crash, jet );
    // A shallow sill between the lobes intercepts streams with the
    // least momentum. Foam returns in bright tongues on either side.
    float tongue = vUv.x + .036*(soft-.5) + .066*(nB-.5);
    float tooth = 1.-smoothstep(.014,.09,abs(tongue-.615));
    float cleft = 1.-smoothstep(.071,.247,min(tongue,1.-tongue));
    float lipShade = (1.-smoothstep(.31,4.43,below)) * max(cleft,tooth);
    float rush = smoothstep(.33,.71,.4*st+.33*thread+.27*nAe);
    col *= mix(.31+.85*rush,1.,smoothstep(.21,2.43,below))*(1.-.72*lipShade);
    if (below<3.46) col = cascadeLip(col,curl,below,nA,nB,thread);
    a *= 1.-lipShade*(.93-.48*rush);
    float slit = (1.-smoothstep(.09,.32,min(tongue,1.-tongue))) * (1.-rush);
    a *= 1.-.66*slit*(1.-smoothstep(6.,22.,below));
  } else if ( vFall.z > 350. && vSeed.x > 1. ) {
    vec4 runoff = iceSheet(below,tau,ends,toward);
    col = runoff.rgb;
    a = runoff.a;
  } else if ( sectIceFall(vFall.z, cameraPosition.xz + vView.xz) ) {
    // Seen against the sky, a constant minimum opacity exposes the
    // rectangular sheet. Separate the outflow into unequal ropes, tearing
    // the thinner ones into windblown spray as they fall. Keep the clumps
    // large enough to resolve from 300+ m, riding the same clock as the water.
    float lod = clamp(log2(length(vView)*.018), 2., 5.);
    float mass = textureLod(tNoise, vec2(.83*vUv.x+2.27*seed, tau*.21-fract(uTime*.21)), lod).r;
    float flecks = textureLod(tNoise, vec2(2.63*vUv.x+.39*mass+seed, tau*.37-fract(uTime*.37)), lod+1.).r;
    float spray = smoothstep(16.,167.,below);
    float u = vUv.x + (.09+.13*spray)*(mass-.5) + .058*(soft-.5);
    float core = 1.-smoothstep(.032,.192,abs(u-.46));
    float forks = max(1.-smoothstep(.008,.095,abs(u-.204)), 1.-smoothstep(.027,.129,abs(u-.708)));
    float flow = .43*soft + .36*flecks + .21*mass;
    float foam = smoothstep(.37,.66,flow);
    float ribbons = smoothstep(.53,.72,flow)*.61 + forks*(.19+.69*foam) + core*(.49+.51*foam);
    float fringe = smoothstep(0.,.22,min(vUv.x,1.-vUv.x));
    float mist = spray*(.046+.086*foam);
    a = ends*fringe*mix(1.,.34,veil)*(mist + uOpacity*min(1.,ribbons)*(1.-.43*spray));
    col = mix(uColor, uFoam, .27+.73*foam)*mix(.68,1.,smoothstep(20.,75.,below));
  }
  gl_FragColor = vec4( col, clamp( a, 0.0, 1.0 ) );
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`,
  });
  enableFogEncodeOnce(material);
  // Share the mist's transmission channel so post AO in the wall's
  // crevices cannot show through a bright, opaque mass of falling water.
  return veilBlending(material);
}

/** Points a sheet material at its strand texture, or back to flat grey strands (null). */
export function setSheetStrands(mat: ShaderMaterial, tex: Texture | null): void {
  mat.uniforms.tStrands.value = tex;
  mat.uniforms.uHasStrands.value = tex ? 1 : 0;
}

const WET_GLSL = wetRockGlsl(WET.max);
const WET_ARRAYS = wetArrays(WET.max);

/**
 * The wet rock's uniforms, shared by every baked material (patchMaterial): the nearest falls as
 * packWetFalls writes them, filled each frame by a WetRock (createWetRock). Count 0 draws no wet rock.
 */
export const SECT_WET = {
  uWetA: { value: WET_ARRAYS.a },
  uWetB: { value: WET_ARRAYS.b },
  uWetC: { value: WET_ARRAYS.c },
  uWetD: { value: WET_ARRAYS.d },
  uWetCount: { value: 0 },
  uWetSun: { value: new Vector3(0, 1, 0) },
  uWetSheen: { value: new Color(0, 0, 0) },
  uWetTime: { value: 0 },
  tWetNoise: { value: null as Texture | null },
};

export interface WetRock {
  /**
   * Picks the falls nearest the camera among the shown sets' (again only once the camera has moved
   * a metre or a set was shown or hidden) and copies the clock. Every frame.
   */
  update(camera: { x: number; y: number; z: number }): void;
  /** A set's roots: its falls are wet while any of them is visible (the render loop shows a set once it is ready). */
  track(id: string, roots: readonly Object3D[]): void;
  untrack(id: string, roots: readonly Object3D[]): void;
  /** Draws no wet rock until the next update. */
  clear(): void;
  /** At most this many falls at once from the next update on (a new tier picked in place). */
  setMax(max: number): void;
}

/**
 * Feeds SECT_WET from the page's falls (lib/sect/waterfall.ts wetFalls): at most `max` of them at
 * once (the tier's share of WET.max), only those whose water is drawn (so a band never shows on a
 * chunk's stand-in before its water arrives), a sun glint in the glow colour unless `sheen` is off.
 */
export function createWetRock(falls: readonly WetFall[], o: { max: number; sunDir: Vector3; time: IUniform<number>; sheen: boolean }): WetRock {
  let max = Math.max(0, Math.min(o.max, WET.max));
  SECT_WET.uWetSun.value.copy(o.sunDir).normalize();
  SECT_WET.uWetSheen.value = o.sheen ? linear(SHEET.glow) : new Color(0, 0, 0);
  SECT_WET.tWetNoise.value = getNoiseTexture();
  const last = new Vector3(Infinity, 0, 0);
  const sets = new Map<string, Object3D[]>();
  // The shown sets' ids in map order, and their falls: rebuilt only when that changes, so a still
  // camera allocates nothing per frame.
  const shown: string[] = [];
  let shownCount = -1;
  let shownFalls: readonly WetFall[] = [];
  return {
    update(camera) {
      SECT_WET.uWetTime.value = o.time.value;
      let n = 0;
      let changed = false;
      for (const [id, roots] of sets) {
        let visible = false;
        for (const r of roots) {
          if (r.visible) {
            visible = true;
            break;
          }
        }
        if (!visible) continue;
        if (shown[n] !== id) {
          shown[n] = id;
          changed = true;
        }
        n++;
      }
      if (n !== shownCount) {
        changed = true;
        shownCount = n;
        shown.length = n;
      }
      if (changed) shownFalls = falls.filter((f) => shown.includes(f.chunk));
      else if (last.distanceToSquared(camera as Vector3) < 1) return;
      last.set(camera.x, camera.y, camera.z);
      SECT_WET.uWetCount.value = shownFalls.length > 0 ? packWetFalls(selectWetFalls(shownFalls, [camera.x, camera.y, camera.z], max), WET_ARRAYS) : 0;
    },
    track(id, roots) {
      sets.set(id, [...(sets.get(id) ?? []), ...roots]);
    },
    untrack(id, roots) {
      const left = (sets.get(id) ?? []).filter((r) => !roots.includes(r));
      if (left.length > 0) sets.set(id, left);
      else sets.delete(id);
    },
    clear() {
      SECT_WET.uWetCount.value = 0;
      last.set(Infinity, 0, 0);
      shownCount = -1;
    },
    setMax(n) {
      max = Math.max(0, Math.min(n, WET.max));
      // Picked again at the next update, wherever the camera is.
      last.set(Infinity, 0, 0);
      shownCount = -1;
    },
  };
}

/**
 * Volume cloud puffs as camera-facing sprites (one instanced draw). Each instance is an
 * ellipsoid (centre + three semi-axes); the quad is sized to the ellipsoid's silhouette (never
 * less than a quarter as tall as it is wide: an edge-on bank needs room for its soft rim), shaded
 * like a soft lit sphere with billowy noise fixed in the world and a wide feathered rim, hazed
 * like the scene, faded out when the camera
 * gets close (the film flies through the opening bank), and faded where it meets geometry (soft
 * particles, from the composer's depth texture) so no straight cut shows against cliffs.
 *
 * Ice-Fire Island's steam (iRise != 0: the puff's rise span in metres, negated on its second copy)
 * climbs in a loop while uSteam is on (lib/sect/steam.ts): each steam puff is two copies half a loop
 * apart that share its density. CloudPuffs turns uSteam off with reduced motion: the first copy is
 * then the still puff and the second is not drawn. Every other puff skips all of it and comes out as
 * before.
 */
export function createCloudPuffMaterial(fog: FogConstants, fogColor: string, look: SectLook = SECT_LOOK): ShaderMaterial {
  return veilBlending(new ShaderMaterial({
    name: "sect.cloudpuff",
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      tNoise: { value: getNoiseTexture() },
      uTime: { value: 0 },
      uSteam: { value: 1 },
      uVolume: { value: 0 },
      uLit: { value: linear(look.puffs.lit) },
      uShade: { value: linear(look.puffs.shade) },
      uRim: { value: linear(look.puffs.rim) },
      uFogColor: { value: linear(fogColor) },
      uOpacity: { value: look.puffs.opacity },
      uSoft: { value: look.puffs.soft },
      ...SOFT_DEPTH,
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
attribute vec3 iCenter;
attribute vec3 iA0;
attribute vec3 iA1;
attribute vec3 iA2;
attribute float iDensity;
attribute float iRise;
uniform vec3 uFogColor;
uniform float uTime;
uniform float uSteam;
uniform float uVolume;
varying vec2 vUv;
varying vec3 vR;
varying vec3 vU;
varying vec3 vF;
varying float vDepth;
varying float vFade;
varying float vWf;
varying float vViewZ;
varying vec2 vSeed;
varying vec3 vWorld;
// The haze, the cloud layer and the sun glow along the ray to the puff's centre: the same for every
// pixel of a sprite, so they are worked out once per vertex here, not per pixel in the fragment.
varying vec3 vHaze;
varying float vHazeMix;
varying float vCloudMix;
varying float vToward;
// 1 on a rising steam sprite (its own noise climbs too), else 0.
varying float vSteam;
${fogLibrary(fog)}
${steamVertexGlsl()}
void main() {
  // The puff as drawn this frame: as packed, but for Ice-Fire Island's steam, whose two copies climb
  // through its place half a loop apart (lib/sect/steam.ts steamLoop) while uSteam is on.
  vec3 puffC = iCenter;
  vec3 puffA0 = iA0;
  vec3 puffA1 = iA1;
  vec3 puffA2 = iA2;
  float puffD = iDensity;
  // Match cloud-banks.mjs's authored bounds. Keep the outlying sprites
  // and both steam copies in the overlay even when the loop is paused.
  bool bank = iRise == 0. && abs(puffC.x-37.) <= 678. && abs(puffC.z+740.) <= 1152. && puffC.y <= 336.;
  vSteam = 0.0;
  // Only the ten puffs above the crater. Overlap their vertical extents
  // and let the same eddy climb through successive puffs. The axis order
  // in clouds.json is two horizontal radii then the vertical radius.
  if ( iRise != 0. && puffC.y > 297. ) {
    float h = puffC.y - 298.;
    float shear = smoothstep(1.,29.,h);
    float phase = h - 1.3*uTime*uSteam;
    float eddy = .84*sin(.37*phase) + .46*sin(.63*phase+.81);
    float width = 1. + .39*shear + .19*eddy;
    puffC.xz += vec2(.87,.49)*(.18*h + (.41+1.19*shear)*eddy);
    puffA0 *= width;
    puffA1 *= width;
    puffA2 *= 1.54 - .23*eddy;
    puffD *= mix(.67,.16,shear)/width;
  }
  ${STEAM_BRANCH}
${steamVertexStatements()}
  }
  vec3 toC = puffC - cameraPosition;
  float dist = max( length( toC ), 1e-3 );
  vec3 f = toC / dist;
  vec3 up = abs( f.y ) > 0.985 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 );
  vec3 r = normalize( cross( f, up ) );
  vec3 u = cross( r, f );
  // Half-extents of the ellipsoid along r, u and the view ray: |M^T e|.
  float wr = length( vec3( dot( puffA0, r ), dot( puffA1, r ), dot( puffA2, r ) ) );
  float wu = length( vec3( dot( puffA0, u ), dot( puffA1, u ), dot( puffA2, u ) ) );
  float wf = length( vec3( dot( puffA0, f ), dot( puffA1, f ), dot( puffA2, f ) ) );
  // A flat bank seen edge on is a strip a few pixels tall: its soft rim has no room and it reads as
  // a length of tape across the cliff. Give the sprite at least a share of its width in height and
  // thin it by what it gained (the same mist over more of the screen), so the strip becomes a low
  // faint veil. Thinned by half of that, the rings round far pillars still read as bright bands.
  float wu0 = wu;
  wu = max( wu, wr * 0.4 );
  float spread = wu0 / wu;
  // The sprite sits on the puff's near side rather than through its centre (scaled to keep its
  // angular size), so what is inside the puff is veiled rather than poking through the sprite.
  float lift = min( 0.6 * wf, 0.5 * dist );
  float k = ( dist - lift ) / dist;
  vec3 wp = puffC - f * lift + ( r * position.x * wr + u * position.y * wu ) * k;
  vUv = position.xy;
  vWorld = wp;
  vR = r;
  vU = u;
  vF = f;
  vWf = wf;
  vHazeMix = 1.0 - exp( - sectHazeDepth( cameraPosition.y, f.y, dist ) );
  vHaze = sectHazeColor( uFogColor, f );
  vCloudMix = 1.0 - exp( - sectCloudDepth( cameraPosition.y, f.y, dist ) );
  vToward = pow( max( dot( f, SECT_SUN_DIR ), 0.0 ), 5.0 );
  // Optical depth through the middle: Blender's normalised density times the chord length.
  vDepth = puffD * wf * 2.0 * spread;
  vFade = smoothstep( 0.55 * wf, 1.6 * wf, dist );
  // A small puff far off is a white disc stuck to its pillar: past 300 m the ones under 36 m across fade out.
  vFade *= mix( 1.0, smoothstep( 10.0, 36.0, wr ), smoothstep( 300.0, 800.0, dist ) );
  vSeed = fract( iCenter.xz * 0.0137 );
  vec4 mv = viewMatrix * vec4( wp, 1.0 );
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
  if ( bank ) vFade *= 1. - uVolume;
  // A steam puff's second copy is not drawn while the steam stands still (lib/sect/steam.ts).
${STEAM_HIDE_STATEMENT}
  // Faded out (the camera is inside or next to the puff): collapse the quad off screen so it
  // costs no fill rate.
  if ( vFade < 0.003 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}
`,
    fragmentShader: /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uRim;
uniform float uOpacity;
uniform float uSoft;
varying vec2 vUv;
varying vec3 vR;
varying vec3 vU;
varying vec3 vF;
varying float vDepth;
varying float vFade;
varying float vWf;
varying float vViewZ;
varying vec2 vSeed;
varying vec3 vWorld;
varying vec3 vHaze;
varying float vHazeMix;
varying float vCloudMix;
varying float vToward;
varying float vSteam;
${SOFT_PARS}
${fogDefines(fog)}
${SCREEN_GRADE_PARS}
void main() {
  float q2 = dot( vUv, vUv );
  if ( q2 > 1.0 || vFade < 0.003 ) discard;
  // The noise is fixed in the world, not in the sprite: neighbouring puffs read one field, so a
  // row of them is one bank of mist and no puff shows its own ellipse. Three scales, stretched
  // along the horizontal (mist lies in bands), drifting slowly downwind.
  vec2 nw = vec2( vWorld.x * 0.82 + vWorld.z * 0.57, vWorld.y * 1.35 ) + vec2( uTime * 0.7, 0.0 );
  // Steam: the field rises with the steam's copies, so its texture climbs (lib/sect/steam.ts).
${steamClimbStatement()}
  float n1 = texture2D( tNoise, nw / 230.0 + vSeed * 0.07 ).r;
  float n2 = texture2D( tNoise, nw / 83.0 + 0.29 ).r;
  float n3 = texture2D( tNoise, nw / 31.0 + 0.61 ).r;
  // The texture's noise sits near 0.5; stretch it so it can cut all the way through.
  float n = clamp( ( n1 * 0.5 + n2 * 0.32 + n3 * 0.18 - 0.5 ) * 3.4 + 0.5, 0.0, 1.0 );
  float fine = clamp( ( n3 - 0.5 ) * 3.0 + 0.5, 0.0, 1.0 );
  // One more field in the sprite's own frame, a few waves across whatever its size: a small thin
  // puff seen edge on is narrower than the world field's waves and would keep its lens outline.
  vec2 nl = vUv * vec2( 1.15, 1.9 ) + vSeed * 9.0 + vec2( uTime * 0.004, 0.0 );
  // Steam: the field slides down the sprite, so its wisps climb (lib/sect/steam.ts).
${steamChurnStatement()}
  float own = clamp( ( texture2D( tNoise, nl * 0.5 ).r * 0.6 + texture2D( tNoise, nl * 1.3 + 0.43 ).r * 0.4 - 0.5 ) * 3.6 + 0.5, 0.0, 1.0 );
  n = mix( n, own, 0.42 );
  // The body is densest in the middle of the ellipsoid; the noise eats in from the rim, deeper
  // where the field is thin, so the outline is torn wisps rather than a lens. The rim is a wide
  // soft band (it starts below zero): a narrow one drew an outline round every puff.
  float body = 1.0 - q2;
  float wisp = body * 1.7 - ( 1.0 - n ) * 0.95 - ( 1.0 - fine ) * 0.16 * ( 1.0 - body );
  float edge = smoothstep( -0.2, 0.8, wisp );
  float chord = sqrt( max( body, 0.0 ) );
  float tau = vDepth * chord * ( 0.55 + 0.7 * n ) * 0.3;
  float alpha = ( 1.0 - exp( - tau ) ) * edge * edge;
  // Where the sprite meets a cliff or the ground: fade over a share of the puff's depth.
  alpha *= sectSoftFade( vViewZ, uSoft * vWf );
  // Soft sphere lighting: low warm sun from the side, brighter tops, warm cream-mauve shade.
  vec3 nrm = normalize( vR * vUv.x + vU * vUv.y - vF * chord );
  float sun = dot( nrm, SECT_SUN_DIR ) * 0.5 + 0.5;
  // The same field a few metres toward the sun: where the mist is thicker here than there, this
  // side of a billow faces the light. A little of it, or a bank near the camera turns blotchy.
  vec2 sunStep = vec2( SECT_SUN_DIR.x * 0.82 + SECT_SUN_DIR.z * 0.57, SECT_SUN_DIR.y * 1.35 ) * 14.0;
  float relief = ( n2 * 0.62 + n3 * 0.38 ) - ( texture2D( tNoise, ( nw + sunStep ) / 83.0 + 0.29 ).r * 0.62 + texture2D( tNoise, ( nw + sunStep ) / 31.0 + 0.61 ).r * 0.38 );
  // Thick parts of the field stand a little proud and catch more light; thin parts sit in shade.
  float light = clamp( sun * 0.6 + ( vUv.y * 0.5 + 0.5 ) * 0.42 + ( n - 0.5 ) * 0.42 + ( fine - 0.5 ) * 0.12 + relief * 1.8 - 0.1, 0.0, 1.0 );
  // Light the plume's billows instead of outlining each sprite's upper rim.
  if ( vSteam > .5 && vWorld.y > 296. ) light = clamp(.33 + .31*sun + .68*(n-.5) + .45*(fine-.5) + .78*relief, 0., 1.);
  vec3 col = mix( uShade, uLit, smoothstep( 0.1, 0.9, light ) );
  col += uRim * vToward * ( 1.0 - edge ) * 0.7;
  col = mix( col, vHaze, vHazeMix );
  col = mix( col, SECT_CLOUD_FOG, vCloudMix );
  gl_FragColor = vec4( col, clamp( alpha * vFade * uOpacity, 0.0, 1.0 ) );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
}
`,
  }));
}

/**
 * Spray mist at the foot of a waterfall: soft round camera-facing sprites (instanced: iCenter,
 * iRadius) with drifting noise, faded where they meet the ground.
 */
export function createMistMaterial(fog: FogConstants, fogColor: string, time: IUniform<number>): ShaderMaterial {
  return veilBlending(new ShaderMaterial({
    name: "sect.mist",
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      tNoise: { value: getNoiseTexture() },
      uTime: time,
      uColor: { value: linear(SECT_LOOK.waterfall.mist) },
      uFogColor: sharedHazeColor(fogColor),
      ...SOFT_DEPTH,
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
attribute vec3 iCenter;
attribute float iRadius;
uniform vec3 uFogColor;
varying vec2 vUv;
varying float vViewZ;
varying float vRadius;
// The haze along the ray to the sprite's centre, the same for every pixel: worked out once per vertex.
varying vec3 vHaze;
varying float vHazeMix;
${fogLibrary(fog)}
void main() {
  vec3 toC = iCenter - cameraPosition;
  float dist = max( length( toC ), 1e-3 );
  vec3 f = toC / dist;
  vec3 r = normalize( cross( f, vec3( 0.0, 1.0, 0.0 ) ) );
  vec3 u = cross( r, f );
  vec3 wp = iCenter + ( r * position.x + u * (position.y * 0.54 - 0.17) ) * iRadius;
  vUv = position.xy;
  vRadius = iRadius;
  vHazeMix = 1.0 - exp( - sectHazeDepth( cameraPosition.y, f.y, dist ) );
  vHaze = sectHazeColor( uFogColor, f );
  vec4 mv = viewMatrix * vec4( wp, 1.0 );
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}
`,
    fragmentShader: /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
varying float vViewZ;
varying float vRadius;
varying vec3 vHaze;
varying float vHazeMix;
${SOFT_PARS}
${SCREEN_GRADE_PARS}
void main() {
  float q = length( vUv );
  if ( q > 1.0 ) discard;
  // A low bed of windblown mist sits behind the individual billows.
  // Erode the upper edge as the little plumes drift apart.
  vec2 lift = vec2( 0.035, -0.079 ) * uTime;
  float n = texture2D( tNoise, vUv * vec2( 0.71, 0.35 ) + lift ).r;
  float w = texture2D( tNoise, vUv * 1.64 + lift * 1.66 + n * 0.23 ).r;
  float plume = smoothstep( 0.27, 0.72, 0.65*n + 0.35*w );
  float edge = 1.0 - smoothstep( 0.28, 1.0, q + ( 0.5 - n ) * 0.51 );
  float a = (0.039 + 0.167*plume) * edge * (1.0 - smoothstep( 0.8, 1.0, q ));
  a *= sectSoftFade( vViewZ, vRadius * 0.6 );
  vec3 col = uColor;
  col = mix( col, vHaze, vHazeMix );
  gl_FragColor = vec4( col, a );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
}
`,
  }));
}

/**
 * Light beams (the formation's columns of light): additive camera-facing vertical strips
 * (instanced: iBase, iTop, iRadius, iColor), brightest in the core, fading out at the top and at
 * the ground (soft depth). From a kilometre off a beam is two pixels wide and reads as a scratch on
 * the sky, so the strip is never narrower than a small angle, and dimmer for the width it gains: a
 * far beam is a faint soft column.
 */
export function createBeamMaterial(fog: FogConstants, fogColor: string, time: IUniform<number>): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.beam",
    transparent: true,
    depthWrite: false,
    ...ADD_LIGHT,
    fog: false,
    uniforms: {
      uTime: time,
      uOpacity: { value: SECT_LOOK.beams.opacity },
      uFogColor: sharedHazeColor(fogColor),
      ...SOFT_DEPTH,
      // The look's haze numbers (its fog library reads them).
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
attribute vec3 iBase;
attribute vec3 iTop;
attribute float iRadius;
attribute vec3 iColor;
varying vec2 vUv;
varying vec3 vColor;
varying float vViewZ;
varying float vRadius;
varying vec3 vDir;
varying float vDist;
varying float vGain;
void main() {
  vec3 axis = iTop - iBase;
  float len = length( axis );
  vec3 a = axis / max( len, 1e-3 );
  vec3 mid = ( iBase + iTop ) * 0.5;
  vec3 toMid = cameraPosition - mid;
  vec3 toCam = normalize( toMid );
  vec3 side = normalize( cross( a, toCam ) );
  float t = position.y * 0.5 + 0.5;
  float half0 = iRadius * 1.6;
  float halfW = max( half0, length( toMid ) * 0.014 );
  vGain = sqrt( half0 / halfW );
  vec3 wp = iBase + axis * t + side * position.x * halfW;
  vUv = vec2( position.x, t );
  vColor = iColor;
  vRadius = iRadius;
  vDir = normalize( wp - cameraPosition );
  vDist = length( wp - cameraPosition );
  vec4 mv = viewMatrix * vec4( wp, 1.0 );
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}
`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform vec3 uFogColor;
varying vec2 vUv;
varying vec3 vColor;
varying float vViewZ;
varying float vRadius;
varying vec3 vDir;
varying float vDist;
varying float vGain;
${SOFT_PARS}
${fogLibrary(fog)}
void main() {
  float core = exp( - vUv.x * vUv.x * 6.0 );
  float along = smoothstep( 0.0, 0.06, vUv.y ) * ( 1.0 - smoothstep( 0.55, 1.0, vUv.y ) );
  float flicker = 0.85 + 0.15 * sin( uTime * 1.7 + vUv.y * 12.0 );
  float a = core * along * flicker * uOpacity * vGain * sectSoftFade( vViewZ, vRadius * 2.0 );
  float od = sectHazeDepth( cameraPosition.y, vDir.y, vDist );
  a *= exp( - od * 0.8 );
  // Linear light, added unencoded (see createGlowMaterial).
  gl_FragColor = vec4( vColor * a, 1.0 );
}
`,
  });
}

/**
 * Soft shafts of light (the formation's core and its eight array eyes; lib/sect/formation.ts
 * formationShafts): additive vertical strips turned to face the camera about their axis
 * (instanced: iBase, iShape = height, fadeIn, halfLife, radius; iLook = opacity, streaks, wave
 * phase, rest share; iColor). A Gaussian across with no hard core line, fading in above the base,
 * halving every halfLife metres and gone by the top (formation.ts shaftProfile), with slow streaks
 * drifting up (uStreaks, off on the Low tier) and, for the eyes' wisps, the wave that runs round the
 * array (idle.ts). Fades where it meets geometry and in the haze. `motion` (IDLE_ON) is 0 with
 * reduced motion: the wisps rest.
 */
export function createShaftMaterial(fog: FogConstants, time: IUniform<number>, motion: IUniform<number>, look: SectLook = SECT_LOOK): ShaderMaterial {
  const F = look.formation;
  return new ShaderMaterial({
    name: "sect.shaft",
    transparent: true,
    depthWrite: false,
    ...ADD_LIGHT,
    fog: false,
    uniforms: {
      uTime: time,
      uMotion: motion,
      uStreaks: { value: 1 },
      tNoise: { value: getNoiseTexture() },
      ...SOFT_DEPTH,
      // The look's haze numbers (its fog library reads them).
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
attribute vec3 iBase;
attribute vec4 iShape;
attribute vec4 iLook;
attribute vec3 iColor;
varying vec2 vUv;
varying vec4 vShape;
varying vec4 vLook;
varying vec3 vColor;
varying float vSeed;
varying float vViewZ;
varying vec3 vDir;
varying float vDist;
void main() {
  float height = iShape.x;
  float radius = iShape.w;
  float h = ( position.y * 0.5 + 0.5 ) * height;
  // Turned to the camera about the vertical axis, its front face toward it (side = up x toCam;
  // from straight above, any side will do).
  vec3 toCam = cameraPosition - iBase;
  toCam.y = 0.0;
  float l = length( toCam );
  vec3 side = l > 1e-3 ? vec3( toCam.z, 0.0, - toCam.x ) / l : vec3( 1.0, 0.0, 0.0 );
  vec3 wp = iBase + vec3( 0.0, h, 0.0 ) + side * position.x * radius * 1.6;
  vUv = vec2( position.x * 1.6, h );
  vShape = iShape;
  vLook = iLook;
  vColor = iColor;
  vSeed = fract( iBase.x * 0.0131 + iBase.z * 0.0077 );
  vec3 d = wp - cameraPosition;
  vDist = length( d );
  vDir = d / max( vDist, 1e-3 );
  vec4 mv = viewMatrix * vec4( wp, 1.0 );
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}
`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform float uMotion;
uniform float uStreaks;
uniform sampler2D tNoise;
varying vec2 vUv;
varying vec4 vShape;
varying vec4 vLook;
varying vec3 vColor;
varying float vSeed;
varying float vViewZ;
varying vec3 vDir;
varying float vDist;
${SOFT_PARS}
${fogLibrary(fog)}
${SCREEN_ADD_GLSL}
void main() {
  float x = vUv.x;
  float h = vUv.y;
  float height = vShape.x;
  // formation.ts shaftProfile.
  float across = exp( - x * x * 2.5 ) * ( 1.0 - smoothstep( 1.3, 1.6, abs( x ) ) );
  float along = smoothstep( 0.0, vShape.y, h ) * exp2( - max( h, 0.0 ) / vShape.z ) * ( 1.0 - smoothstep( height * 0.6, height, h ) );
  float a = across * along * vLook.x;
  if ( uStreaks > 0.5 && vLook.y > 0.0 ) {
    // Long soft streaks drifting up: two noise reads stretched along the shaft.
    float v = h / ( vShape.w * 9.0 ) - uTime * ${glslFloat(F.streakSpeed)};
    float n1 = texture2D( tNoise, vec2( x * 0.1 + vSeed, v ) ).r;
    float n2 = texture2D( tNoise, vec2( x * 0.23 + vSeed * 1.7, v * 2.3 - uTime * ${glslFloat(F.streakSpeed * 1.4)} ) ).r;
    a *= mix( 1.0, 0.35 + 1.3 * n1 * ( 0.55 + 0.9 * n2 ), vLook.y );
  }
  if ( vLook.z >= 0.0 ) {
    // lib/sect/idle.ts wave( t, period, i, n ) for station phase i / n.
    float w = fract( uTime / ${glslFloat(F.wave.period)} - vLook.z );
    // Squared by hand, not pow: at the end of the wave the sine can come out a hair under 0 (glsl.ts POW_BASE_NOTE).
    float litS = sin( 3.14159265 * w / ${glslFloat(F.wave.width)} );
    float lit = w < ${glslFloat(F.wave.width)} ? litS * litS : 0.0;
    a *= vLook.w + ( 1.0 - vLook.w ) * lit * uMotion;
  }
  a *= sectSoftFade( vViewZ, vShape.w );
  float od = sectHazeDepth( cameraPosition.y, vDir.y, vDist );
  a *= exp( - od * 0.8 );
  // Linear light, added unencoded (see createGlowMaterial); on the Low tier's sRGB screen, the step
  // it makes over a mid background.
  gl_FragColor = vec4( sectScreenAdd( vColor * a, ${glslFloat(F.dome.screenBack)} ), 1.0 );
}
`,
  });
}

/**
 * The formation's barrier dome (the bake leaves it out: Blender's glass_shield is a fresnel
 * emission that cannot be baked). A unit hemisphere (y 0..1) drawn additively from both sides, in
 * pale gold: nearly invisible face-on, a thin rim at its silhouette, a seam where it meets the
 * plaza, and two shimmer bands sliding down a tortoise-shell lattice (lib/sect/formation.ts
 * domeAlpha, mirrored by sectDomeAlpha), fading in the haze and softly where it meets the ground.
 * uDetail 0 (the Low tier) keeps the rim and seam only; `motion` (IDLE_ON) stills the shimmer with
 * reduced motion.
 */
export function createDomeMaterial(fog: FogConstants, color: string, time: IUniform<number>, motion: IUniform<number> = { value: 1 }, look: SectLook = SECT_LOOK): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.dome",
    transparent: true,
    depthWrite: false,
    ...ADD_LIGHT,
    side: DoubleSide,
    fog: false,
    uniforms: {
      uTime: time,
      uMotion: motion,
      uDetail: { value: 1 },
      uColor: { value: linear(color) },
      ...SOFT_DEPTH,
      // The look's haze numbers (its fog library reads them). Nothing else writes this dome's
      // uniforms: its colour stays the look's dome colour as built.
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
varying vec3 vNormalW;
varying vec3 vDir;
varying float vDist;
varying float vH;
varying vec2 vXZ;
varying float vViewZ;
void main() {
  vec4 wp = modelMatrix * vec4( position, 1.0 );
  vNormalW = normalize( mat3( modelMatrix ) * normal );
  vec3 d = wp.xyz - cameraPosition;
  vDist = length( d );
  vDir = d / max( vDist, 1e-3 );
  vH = position.y;
  vXZ = position.xz;
  vec4 mv = viewMatrix * wp;
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}
`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform float uMotion;
uniform float uDetail;
uniform vec3 uColor;
varying vec3 vNormalW;
varying vec3 vDir;
varying float vDist;
varying float vH;
varying vec2 vXZ;
varying float vViewZ;
${SOFT_PARS}
${fogLibrary(fog)}
${SCREEN_ADD_GLSL}
${domeGlsl(look.formation)}
void main() {
  float facing = abs( dot( normalize( vNormalW ), vDir ) );
  // The azimuth, safe at the apex (atan( 0, 0 ) is undefined, and a NaN here would bloom).
  float az = atan( vXZ.y, abs( vXZ.x ) + abs( vXZ.y ) > 1e-6 ? vXZ.x : 1.0 );
  // MSAA can run this at a pixel centre outside a grazing base triangle, extrapolating vH far below
  // 0: sectDomeAlpha clamps it, or the seam overflows to Inf and Inf * a zero soft fade is a NaN that
  // bloom spreads over the whole frame (black flashes leaving the formation on the high tier).
  float a = sectDomeAlpha( facing, vH, uTime, az, uDetail, uMotion );
  // The far wall's inner face, seen through the near one, keeps a share (a pale cap from above).
  a *= gl_FrontFacing ? 1.0 : ${glslFloat(look.formation.dome.backFace)};
  a *= sectSoftFade( vViewZ, 2.0 );
  float od = sectHazeDepth( cameraPosition.y, vDir.y, vDist );
  a *= exp( - od * 0.8 );
  // Linear light, added unencoded (see createGlowMaterial): encoded on its own, a faint face turned
  // the whole dome milky white on the Low tier, which gets the step over a mid background instead.
  gl_FragColor = vec4( sectScreenAdd( uColor * a, ${glslFloat(look.formation.dome.screenBack)} ), 1.0 );
}
`,
  });
}

/**
 * Unlit baked materials: fogged, not tone mapped twice, and graded with the look; rock and ground
 * get the tiling detail when the page has the texture.
 */
export function prepareBakedMaterial(mat: MeshBasicMaterial, detail?: DetailUniforms | null): void {
  mat.fog = true;
  mat.toneMapped = false;
  if (mat.customProgramCacheKey().startsWith("sect|")) return;
  if (mat.name.startsWith("baked.craft.") && mat.userData.detail === "rock") {
    patchMaterial(mat, { lit: false, exposure: 1 });
    // The abode already has a blue-hour Cycles bake. Only daylight cliffs
    // and distant spires need the extra cooling as the flight reaches night.
    const daylight = mat.name === "baked.craft.abode.rock" ? { value: 1 } : SECT_PULL.uSectPullAmount;
    sandstone(mat, detail ?? null, getNoiseTexture(), daylight, undefined, detail ? cragShadows(SECT_LIVE) : undefined);
    return;
  }
  // The weathering goes with the detail layers: on the tiers that have their textures.
  patchMaterial(mat, { lit: false, exposure: 1, detail: bakedDetail(mat, detail), weather: detail });
}
