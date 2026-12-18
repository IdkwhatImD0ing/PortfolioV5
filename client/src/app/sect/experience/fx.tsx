"use client";

/**
 * Decoration the style frames have and the bake does not: peach petals drifting around the camera,
 * a few cranes circling high over the two areas, the forge cauldron's fire (a flickering glow and
 * rising sparks; the film's emission and particles cannot be baked) and the formation core's
 * breathing glow. Each is one draw. Motion follows lib/sect/fx.ts (petalOffset is mirrored in the
 * petal vertex shader). The holy fire on the altars and braziers is flames.tsx's.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {

  Box3,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
} from "three";
import { CRANE_VERTEX, craneAttitude, craneShape } from "@/lib/sect/crane";
import { craneFlights, cranePose, PETAL_STRIDE, PETAL_WIND, petalSeeds } from "@/lib/sect/fx";
import { fogLibrary, SCREEN_GRADE_GLSL, SCREEN_GRADE_PARS, type FogConstants } from "@/lib/sect/glsl";
import { breathe } from "@/lib/sect/idle";
import { SECT_LOOK } from "@/lib/sect/look";
import type { SectMeta, Vec3 } from "@/lib/sect/types";
import type { LoadedSet } from "./assets";
import { ADD_LIGHT, SECT_LOOK_GPU, sharedHazeColor } from "./materials";
import { keepShaderProgramsBeforeFree, materialsOf, primePrograms, programsReady } from "./program-prime";
import type { SectStore } from "./store";

/**
 * A stop's own decoration (the forge fire, the formation core, the incense) gets its program linked
 * and its first use run off the frame (program-prime.ts); the ref turns true once that is done, and
 * the piece is not drawn before. When it goes (with its set), its program is kept for the page first:
 * call this before the effect that frees the piece, so this one's cleanup runs first. three's compile skips hidden objects, and
 * these are hidden until their set is drawn, so the scene's decoration warm-up (scene.tsx WarmDecor)
 * compiled nothing for them: their first frame linked the program and waited for it (52 to 102 ms
 * on the forge fire at the first stop). `post`: compiled for the composer's buffer, as WarmDecor does.
 */
function usePrimed(object: Object3D | null, post: boolean): RefObject<boolean> {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const primed = useRef(false);
  const keepWith = useRef({ gl, camera, scene, post });
  keepWith.current = { gl, camera, scene, post };
  useEffect(() => {
    if (!object) return;
    return () => {
      const k = keepWith.current;
      keepShaderProgramsBeforeFree(k.gl, [object], k.camera, k.scene, k.post);
    };
  }, [object]);
  useEffect(() => {
    primed.current = false;
    if (!object) return;
    let cancelled = false;
    // A display frame on: the object is in the scene by then (mounted in this commit).
    const raf = requestAnimationFrame(() => {
      if (cancelled) return;
      const shown = object.visible;
      object.visible = true;
      const target = post ? new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }) : null;
      const prev = gl.getRenderTarget();
      try {
        gl.setRenderTarget(target);
        const mats = materialsOf([object]);
        void gl
          .compileAsync(object, camera, scene)
          .then(() => programsReady(gl, mats))
          .then(() => (cancelled ? 0 : primePrograms(gl, mats)))
          .catch((e) => console.warn("[sect] decoration warm-up failed", e))
          .finally(() => {
            if (!cancelled) primed.current = true;
          });
      } catch (e) {
        primed.current = true;
        console.warn("[sect] decoration warm-up failed", e);
      } finally {
        gl.setRenderTarget(prev);
        target?.dispose();
        object.visible = shown;
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [object, post, gl, scene, camera]);
  return primed;
}

/** The petals (exported, with the other materials here, for the tests). */
export function petalMaterial(sunDir: Vector3): ShaderMaterial {
  const p = SECT_LOOK.petals;
  return new ShaderMaterial({
    name: "sect.petals",
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uRadius: { value: p.radius },
      uSize: { value: p.size },
      uWind: { value: new Vector3(...PETAL_WIND) },
      uColorA: { value: new Color(p.colorA) },
      uColorB: { value: new Color(p.colorB) },
      uSun: { value: sunDir },
      // The look's frame grade, for the Low tier's screen.
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
attribute vec3 iSeed;
attribute vec3 iData;
uniform float uTime;
uniform float uRadius;
uniform float uSize;
uniform vec3 uWind;
uniform vec3 uSun;
varying vec2 vUv;
varying float vMix;
varying float vShade;
varying float vFade;
vec3 wrapv( vec3 a, float n ) { return a - n * floor( a / n ); }
mat3 rotX( float a ) { float c = cos( a ), s = sin( a ); return mat3( 1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c ); }
mat3 rotY( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }
void main() {
  float phase = iData.x;
  float spin = iData.y;
  // lib/sect/fx.ts petalOffset: seed point carried by the wind with a sideways flutter, wrapped
  // into a cube that always surrounds the camera.
  vec3 flutter = vec3( sin( uTime * 1.3 + phase ), 0.0, sin( uTime * 1.3 + phase + 2.0 ) ) * 0.6;
  vec3 p = iSeed * uRadius + uWind * uTime + flutter;
  vec3 local = wrapv( p - cameraPosition + uRadius, 2.0 * uRadius ) - uRadius;
  mat3 R = rotY( uTime * spin + phase ) * rotX( uTime * spin * 0.7 + phase * 1.3 );
  vec3 wp = cameraPosition + local + R * vec3( position.x * uSize, position.y * uSize * 0.62, 0.0 );
  vec3 n = R * vec3( 0.0, 0.0, 1.0 );
  vShade = 0.62 + 0.38 * abs( dot( n, uSun ) );
  vMix = iData.z;
  vUv = position.xy;
  float edge = max( max( abs( local.x ), abs( local.y ) ), abs( local.z ) ) / uRadius;
  // Gone near the camera (closer than about 10 m a petal stops reading as a petal and becomes a pink
  // blot) and at the cube's faces, where it wraps.
  vFade = ( 1.0 - smoothstep( 0.7, 1.0, edge ) ) * smoothstep( 8.0, 12.0, length( local ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( wp, 1.0 );
}
`,
    fragmentShader: /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec2 vUv;
varying float vMix;
varying float vShade;
varying float vFade;
${SCREEN_GRADE_PARS}
void main() {
  // A peach petal: an egg shape with a small notch at the wide end.
  vec2 q = vUv;
  float d = length( vec2( q.x * ( 1.0 + 0.35 * q.y ), q.y ) );
  float notch = smoothstep( 0.18, 0.0, abs( q.x ) ) * smoothstep( 0.55, 0.95, q.y );
  float a = ( 1.0 - smoothstep( 0.82, 1.0, d ) ) * ( 1.0 - notch ) * vFade;
  if ( a < 0.02 ) discard;
  // Two tones: deeper pink at the narrow base where it held the flower, paler toward the wide tip,
  // with a faint midrib.
  vec3 tint = mix( uColorA, uColorB, vMix );
  vec3 col = mix( tint * vec3( 0.86, 0.62, 0.7 ), mix( tint, vec3( 1.0, 0.95, 0.95 ), 0.35 ), smoothstep( -0.9, 0.6, q.y ) );
  col *= 1.0 - 0.08 * ( 1.0 - smoothstep( 0.0, 0.07, abs( q.x ) ) ) * smoothstep( -0.8, 0.4, q.y );
  col *= vShade;
  gl_FragColor = vec4( col, a * 0.92 );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
}
`,
  });
}

export function Petals({ count, store, sunDir }: { count: number; store: SectStore; sunDir: Vec3 }) {
  const built = useMemo(() => {
    if (count <= 0) return null;
    const seeds = petalSeeds(count);
    const quad = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.setIndex(quad.getIndex());
    geo.setAttribute("position", quad.getAttribute("position"));
    const seed = new Float32Array(count * 3);
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seed.set(seeds.subarray(i * PETAL_STRIDE, i * PETAL_STRIDE + 3), i * 3);
      data.set(seeds.subarray(i * PETAL_STRIDE + 3, i * PETAL_STRIDE + 6), i * 3);
    }
    geo.setAttribute("iSeed", new InstancedBufferAttribute(seed, 3));
    geo.setAttribute("iData", new InstancedBufferAttribute(data, 3));
    geo.instanceCount = count;
    const material = petalMaterial(new Vector3(...sunDir).normalize());
    const mesh = new Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.name = "sect.petals";
    return { mesh, material, quad };
  }, [count, sunDir]);
  useEffect(
    () => () => {
      built?.mesh.geometry.dispose();
      built?.quad.dispose();
      built?.material.dispose();
    },
    [built],
  );
  useFrame((state) => {
    if (built) built.material.uniforms.uTime.value = store.reducedMotion ? 0 : state.clock.elapsedTime;
  });
  return built ? <primitive object={built.mesh} /> : null;
}

export function craneMaterial(fog: FogConstants, fogColor: string): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.cranes",
    side: DoubleSide,
    fog: false,
    toneMapped: false,
    uniforms: {
      uColor: { value: new Color(SECT_LOOK.cranes.color) },
      uDark: { value: new Color(SECT_LOOK.cranes.dark) },
      uCrown: { value: new Color(SECT_LOOK.cranes.crown) },
      uFogColor: sharedHazeColor(fogColor),
      ...SECT_LOOK_GPU,
    },
    vertexShader: CRANE_VERTEX,
    fragmentShader: /* glsl */ `
uniform vec3 uColor, uDark, uCrown;
uniform vec3 uFogColor;
varying vec3 vWorld;
varying vec2 vKind;
${fogLibrary(fog)}
void main() {
  vec3 toBird = vWorld - cameraPosition;
  float range = max(1.e-4,length(toBird));
  vec3 ray = toBird / range;
  vec3 normal0 = cross(dFdx(vWorld),dFdy(vWorld));
  vec3 n = normal0 * inversesqrt(max(1.e-20,dot(normal0,normal0)));
  float sun = dot(n,SECT_SUN_DIR);
  vec3 feather = vKind.x < .5 ? uColor : vKind.x < 1.5 ? uDark : vKind.x < 2.5 ? uCrown : vec3(.268,.161,.072);
  float day = smoothstep(.01,.37,dot(uFogColor,SECT_LUMA));
  vec3 light = mix(vec3(.031,.044,.086),vec3(.599,.642,.774),day)*(.602+.263*n.y);
  light += day*(max(sun,0.)+.391*max(-sun,0.))*vec3(1.11,.733,.498);
  vec3 col = vKind.y * feather * light;
  col = sectAerial(col,uFogColor,ray,sectHazeDepth(cameraPosition.y,ray.y,range));
  gl_FragColor = vec4( col, 1. );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
}
`,
  });
}

// ---------------------------------------------------------------------------------------------
// Forge fire

/** Sparks rising from the cauldron, and how high they go (m). */
const SPARKS = 138;
const SPARK_HEIGHT = 7.4;

/** A fire material's shape: how high sparks rise, their size and sideways wander, the glow's size per radius. */
interface FireShape {
  rise: number;
  sparkSize: number;
  wander: number;
  glowSize: number;
  core: string;
  hot: string;
}

const FORGE_FIRE: FireShape = { rise: SPARK_HEIGHT, sparkSize: 0.028, wander: 0.46, glowSize: 2.38, core: "#f0550a", hot: "#ffc861" };

/**
 * The cauldron glow's strength (1 as it always was): flames.tsx lowers it while its flames stand
 * over the cauldron and carry the light themselves (the big soft glow washed them out).
 */
export const FORGE_FIRE_GLOW = { value: 1 };

/**
 * Fires as one instanced draw of camera-facing sprites. Each instance has a seed (iSeed; w < 0 is
 * a fire's glow, w < -1.5 a breathing glow) and its fire (iFire: the fire's foot in the mesh's
 * frame and its radius), so one draw holds many fires. A fire at the mesh's origin flickers in the
 * forge's original phase.
 */
export function fireMaterial(shape: FireShape = FORGE_FIRE, glow: { value: number } = { value: 1 }): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.forgefire",
    transparent: true,
    depthWrite: false,
    ...ADD_LIGHT,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSparks: { value: 1 },
      uRise: { value: shape.rise },
      uSparkSize: { value: shape.sparkSize },
      uWander: { value: shape.wander },
      uGlowSize: { value: shape.glowSize },
      uCore: { value: new Color(shape.core) },
      uHot: { value: new Color(shape.hot) },
      uBreath: { value: 0 },
      uGlow: glow,
    },
    vertexShader: /* glsl */ `
attribute vec4 iSeed;
attribute vec4 iFire;
uniform float uTime;
uniform float uSparks;
uniform float uRise;
uniform float uSparkSize;
uniform float uWander;
uniform float uGlowSize;
varying vec2 vUv;
varying float vLife;
varying float vKind;
varying float vPhase;
void main() {
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vUv = position.xy;
  vKind = iSeed.w;
  // Fires flicker out of step (0 for a fire at the origin: the forge as it always was).
  vPhase = dot( iFire.xyz, vec3( 0.37, 0.11, 0.53 ) );
  float radius = iFire.w;
  vec2 trail = vec2(0.);
  vec3 c;
  float size;
  if ( iSeed.w < -1.5 ) {
    // A breathing glow (the formation's sun-fire core): one soft sprite, radius iFire.w.
    c = iFire.xyz;
    size = radius;
    vLife = 0.0;
  } else if ( iSeed.w < 0.0 ) {
    // The glow over the bowl: one large soft sprite.
    c = iFire.xyz + vec3( 0.0, radius * 0.7, 0.0 );
    size = radius * uGlowSize;
    vLife = 0.0;
  } else {
    // Vary the launch site at each emission. The track bends as the
    // eddy decays. Project a short interval of travel onto the sensor,
    // so a receding spark is foreshortened like the rest of the scene.
    float rate = .69 + .81 * iSeed.z;
    float age = uTime * rate + iSeed.w;
    float life = fract(age);
    float phi = 6.2831853 * iSeed.x + floor(age)*2.399963;
    vec2 arc = vec2(cos(phi),sin(phi));
    float r = radius * (.064 + .715*sqrt(iSeed.y));
    float lift = uRise * (.32 + .68*iSeed.y*iSeed.y);
    float slope = .23+iSeed.z;
    float spin = 9.*life+phi;
    vec2 drift = vec2(.41,.02) + arc * slope;
    vec2 roll = vec2(cos(spin),sin(spin));
    vec2 xz = arc*r + life*(drift+roll*uWander);
    c = iFire.xyz + vec3(xz.x,lift*life*(1.51-.51*life),xz.y);
    vec2 lateral = (drift+uWander*(roll+9.*life*vec2(-roll.y,roll.x)))*rate;
    vec3 velocity=vec3(lateral.x,lift*(1.51-1.02*life)*rate,lateral.y);
    trail = vec2(dot(right,velocity),dot(up,velocity))*(.007+.009*iSeed.w)*uSparks;
    size = uSparkSize * (.86 + .58*iSeed.x) * (1. - life*.34) * uSparks;
    vLife = life;
  }
  vec4 wp = modelMatrix * vec4( c, 1.0 );
  float lng = length(trail);
  vec2 dir = lng < .0001 ? vec2(0.,1.) : trail/lng;
  vec2 px = dir*position.y*(size+lng) + vec2(dir.y,-dir.x)*position.x*size;
  wp.xyz += right*px.x + up*px.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform vec3 uCore;
uniform vec3 uHot;
uniform float uBreath;
uniform float uGlow;
varying vec2 vUv;
varying float vLife;
varying float vKind;
varying float vPhase;
void main() {
  float q = length( vUv );
  if ( q > 1.0 ) discard;
  vec3 col;
  if ( vKind < -1.5 ) {
    col = uHot * exp( - q * q * 4.0 ) * uBreath;
  } else if ( vKind < 0.0 ) {
    float flicker = 0.85 + 0.1 * sin( uTime * 7.3 + vPhase ) + 0.06 * sin( uTime * 13.1 + 1.7 + vPhase * 2.3 );
    col = uCore * exp( - q * q * 4.5 ) * 1.25 * flicker * uGlow;
  } else {
    float a = exp(-3.74*q*q) * (1. + .53*vUv.y) * smoothstep(.0,.047,vLife);
    float heat = pow(max(.0,1.-vLife),1.23);
    float pulse = .71+.26*sin(vKind*71.+uTime*17.);
    col = mix(uCore,uHot,heat*heat)*a*pulse*heat*5.2;
  }
  // Linear light, added unencoded (as the moon's halo, materials.ts createGlowMaterial): straight
  // onto the sRGB screen (the Low tier) an encoded glow's faint edge is many times too bright.
  gl_FragColor = vec4( col, 1.0 );
}
`,
  });
}

/**
 * The forge cauldron's fire, over the bowl of its glowing embers (the ".glow.ember" meshes): drawn
 * while the forge chunk is. Sparks stop (and hide) with reduced motion; the glow stays.
 */
export function ForgeFire({ set, store, post }: { set: LoadedSet | null; store: SectStore; post: boolean }) {
  const built = useMemo(() => {
    if (!set) return null;
    // The packed .ember material includes the two chimney tops and
    // three kiln linings. Only the ding's circular molten surface defines
    // *this* light. The old still-frame particles above it are replaced.
    const bowl = set.hotspotMeshes.get("forge") ?? [];
    const molten = bowl.find(m => !Array.isArray(m.material) && /\.glow\.molten$/i.test(m.material.name));
    if (!molten) return null;
    molten.updateWorldMatrix(true, false);
    const box = new Box3().setFromObject(molten,true);
    if (box.isEmpty()) return null;
    const size = box.getSize(new Vector3());
    const fixed = bowl.filter(m => !Array.isArray(m.material) && /\.glow\.ember$/i.test(m.material.name));
    const quad = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.setIndex(quad.getIndex());
    geo.setAttribute("position", quad.getAttribute("position"));
    // Instance 0 is the glow (w < 0); the rest are sparks with fixed random seeds.
    const seeds = new Float32Array((SPARKS + 1) * 4);
    seeds.set([0, 0, 0, -1], 0);
    let s = 7;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 1; i <= SPARKS; i++) seeds.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    geo.setAttribute("iSeed", new InstancedBufferAttribute(seeds, 4));
    // Every instance belongs to the one fire at the mesh's origin (the bowl).
    const radius = Math.max(0.8, Math.min(size.x, size.z) * 0.45);
    const fire = new Float32Array((SPARKS + 1) * 4);
    for (let i = 0; i <= SPARKS; i++) fire[i * 4 + 3] = radius;
    geo.setAttribute("iFire", new InstancedBufferAttribute(fire, 4));
    geo.instanceCount = SPARKS + 1;
    const material = fireMaterial(FORGE_FIRE, FORGE_FIRE_GLOW);
    const mesh = new Mesh(geo, material);
    mesh.position.set((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
    mesh.updateMatrixWorld(true);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    mesh.name = "sect.forgefire";
    mesh.visible = false;
    return { mesh, material, quad, fixed };
  }, [set]);
  useEffect(() => {
    const fixed = built?.fixed.filter(m => m.visible);
    fixed?.forEach(m => { m.visible = false; });
    return () => fixed?.forEach(m => { m.visible = true; });
  }, [built]);
  // Before the effect that frees the piece: its program is kept first (usePrimed).
  const primed = usePrimed(built?.mesh ?? null, post);
  useEffect(
    () => () => {
      built?.mesh.geometry.dispose();
      built?.quad.dispose();
      built?.material.dispose();
    },
    [built],
  );
  useFrame((state) => {
    if (!built || !set) return;
    built.mesh.visible = set.drawn && primed.current;
    if (!set.drawn) return;
    built.material.uniforms.uTime.value = store.reducedMotion ? 0 : state.clock.elapsedTime;
    built.material.uniforms.uSparks.value = store.reducedMotion ? 0 : 1;
  });
  return built ? <primitive object={built.mesh} /> : null;
}

// ---------------------------------------------------------------------------------------------
// The formation's core

/**
 * The formation's sun-fire core: a warm glow at the `formation` hotspot, breathing with its 4 s
 * breath (idle.ts). One sprite, while the formation chunk is drawn; still with reduced motion. The
 * holy fire in its braziers is flames.tsx's, as every carved flame's is.
 */
export function FormationCore({ set, store, meta, post }: { set: LoadedSet | null; store: SectStore; meta: SectMeta; post: boolean }) {
  const built = useMemo(() => {
    if (!set) return null;
    const look = SECT_LOOK.formation;
    const core = meta.hotspots.find((h) => h.id === "formation");
    if (!core) return null;
    const quad = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.setIndex(quad.getIndex());
    geo.setAttribute("position", quad.getAttribute("position"));
    geo.setAttribute("iSeed", new InstancedBufferAttribute(new Float32Array([0, 0, 0, -2]), 4));
    geo.setAttribute("iFire", new InstancedBufferAttribute(new Float32Array([core.center[0], core.center[1], core.center[2], look.coreGlow.radius]), 4));
    geo.instanceCount = 1;
    const material = fireMaterial({ rise: 0, sparkSize: 0, wander: 0, glowSize: 1, core: look.coreGlow.color, hot: look.coreGlow.color });
    const mesh = new Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    mesh.name = "sect.formationcore";
    mesh.visible = false;
    return { mesh, material, quad };
  }, [set, meta]);
  // Before the effect that frees the piece: its program is kept first (usePrimed).
  const primed = usePrimed(built?.mesh ?? null, post);
  useEffect(
    () => () => {
      built?.mesh.geometry.dispose();
      built?.quad.dispose();
      built?.material.dispose();
    },
    [built],
  );
  useFrame((state) => {
    if (!built || !set) return;
    built.mesh.visible = set.drawn && primed.current;
    if (!set.drawn) return;
    const t = store.reducedMotion ? 0 : state.clock.elapsedTime;
    const g = SECT_LOOK.formation.coreGlow;
    built.material.uniforms.uBreath.value = g.strength * (g.rest + (1 - g.rest) * breathe(t, g.period));
  });
  return built ? <primitive object={built.mesh} /> : null;
}

// ---------------------------------------------------------------------------------------------
// Incense smoke

/** Wisps rising from the mirror terrace's censer, and how high they go (m). */
const WISPS = 18;
const WISP_HEIGHT = 3.6;

export function smokeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: "sect.incense",
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new Color("#e9e2d6") },
      // The look's frame grade, for the Low tier's screen.
      ...SECT_LOOK_GPU,
    },
    vertexShader: /* glsl */ `
attribute vec4 iSeed;
uniform float uTime;
varying vec2 vUv;
varying float vLife;
void main() {
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vUv = position.xy;
  float life = fract( uTime * ( 0.07 + 0.04 * iSeed.z ) + iSeed.w );
  vLife = life;
  // A thin column that curls and spreads as it rises.
  float h = life * ${WISP_HEIGHT.toFixed(1)};
  vec3 c = vec3(
    sin( uTime * 0.7 + iSeed.x * 6.28 + h * 1.3 ) * 0.12 * ( 0.3 + life * 2.2 ),
    h,
    cos( uTime * 0.6 + iSeed.y * 6.28 + h * 1.1 ) * 0.12 * ( 0.3 + life * 2.2 )
  );
  float size = 0.08 + life * 0.42;
  vec4 wp = modelMatrix * vec4( c, 1.0 );
  wp.xyz += ( right * position.x + up * position.y ) * size;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
    fragmentShader: /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
varying float vLife;
${SCREEN_GRADE_PARS}
void main() {
  float q = length( vUv );
  if ( q > 1.0 ) discard;
  float a = exp( - q * q * 3.0 ) * smoothstep( 0.0, 0.12, vLife ) * pow( max( 1.0 - vLife, 0.0 ), 1.6 ) * 0.32;
  gl_FragColor = vec4( uColor, a );
${SCREEN_GRADE_GLSL}
  #include <colorspace_fragment>
}
`,
  });
}

/**
 * A thread of incense smoke over the mirror terrace's censer (its ".glow.ember" bowl), drawn while
 * the mirror chunk is. Hidden with reduced motion.
 */
export function IncenseSmoke({ set, store, post }: { set: LoadedSet | null; store: SectStore; post: boolean }) {
  const built = useMemo(() => {
    if (!set) return null;
    const box = new Box3();
    for (const root of set.scenes) {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && /\.glow\.ember$/i.test((m.material as { name?: string }).name ?? "")) box.expandByObject(m);
      });
    }
    if (box.isEmpty()) return null;
    const quad = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.setIndex(quad.getIndex());
    geo.setAttribute("position", quad.getAttribute("position"));
    const seeds = new Float32Array(WISPS * 4);
    let s = 11;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < WISPS; i++) seeds.set([rnd(), rnd(), rnd(), i / WISPS + rnd() * 0.04], i * 4);
    geo.setAttribute("iSeed", new InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = WISPS;
    const material = smokeMaterial();
    const mesh = new Mesh(geo, material);
    mesh.position.set((box.min.x + box.max.x) / 2, box.max.y + 0.05, (box.min.z + box.max.z) / 2);
    mesh.updateMatrixWorld(true);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    mesh.name = "sect.incense";
    mesh.visible = false;
    return { mesh, material, quad };
  }, [set]);
  // Before the effect that frees the piece: its program is kept first (usePrimed).
  const primed = usePrimed(built?.mesh ?? null, post);
  useEffect(
    () => () => {
      built?.mesh.geometry.dispose();
      built?.quad.dispose();
      built?.material.dispose();
    },
    [built],
  );
  useFrame((state) => {
    if (!built || !set) return;
    built.mesh.visible = set.drawn && !store.reducedMotion && primed.current;
    if (built.mesh.visible) built.material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return built ? <primitive object={built.mesh} /> : null;
}

export function Cranes({ areas, store, fog, fogColor }: { areas: Vec3[]; store: SectStore; fog: FogConstants; fogColor: string }) {
  const built = useMemo(() => {
    const flights = craneFlights(areas, SECT_LOOK.cranes.count);
    if (flights.length === 0) return null;
    const geo = craneShape();
    const pos = new InstancedBufferAttribute(new Float32Array(flights.length * 3), 3);
    pos.setUsage(DynamicDrawUsage);
    const flap = new InstancedBufferAttribute(new Float32Array(flights.length * 4), 4);
    flap.setUsage(DynamicDrawUsage);
    const heading = new InstancedBufferAttribute(new Float32Array(flights.length), 1);
    heading.setUsage(DynamicDrawUsage);
    geo.setAttribute("iPos", pos);
    geo.setAttribute("iFlap", flap);
    geo.setAttribute("iHeading", heading);
    geo.instanceCount = flights.length;
    const material = craneMaterial(fog, fogColor);
    const mesh = new Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.name = "sect.cranes";
    return { mesh, material, flights, pos, flap, heading };
  }, [areas, fog, fogColor]);
  useEffect(
    () => () => {
      built?.mesh.geometry.dispose();
      built?.material.dispose();
    },
    [built],
  );
  useFrame((state) => {
    if (!built) return;
    const t = store.reducedMotion ? 0 : state.clock.elapsedTime;
    built.flights.forEach((f, i) => {
      const { p, heading } = cranePose(f, t);
      const { roll, pitch, arm, hand, bob } = craneAttitude(f, t);
      built.pos.setXYZ(i, p[0], p[1] + bob, p[2]);
      built.flap.setXYZW(i, arm, hand, roll, pitch);
      built.heading.setX(i, heading);
    });
    built.pos.needsUpdate = true;
    built.flap.needsUpdate = true;
    built.heading.needsUpdate = true;
  });
  return built ? <primitive object={built.mesh} /> : null;
}
