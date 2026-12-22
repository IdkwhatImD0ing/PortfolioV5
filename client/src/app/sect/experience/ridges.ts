import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from "three";
import { fogLibrary, SCREEN_GRADE_GLSL, type FogConstants } from "@/lib/sect/glsl";
import { seededRandom } from "@/lib/sect/travel";
import { foothills } from "@/lib/sect/foothills";
import { watershed } from "@/lib/sect/watershed";
import { DETAIL_NOISE } from "@/lib/sect/detail";
import { CLOUD_SEA_GLSL, getGroundNoiseTexture, SCREEN_DITHER_GLSL, SECT_ENV } from "./materials";

export function ridgeGeometry(passes = true) {
  return surfaceGeometry(watershed(seededRandom, passes));
}

export function surfaceGeometry({ positions, shape, weathering, indices }: ReturnType<typeof watershed>) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(positions, 3));
  g.setAttribute("uv", new BufferAttribute(shape, 2));
  g.setAttribute("weathering", new BufferAttribute(weathering, 2));
  g.setIndex(new BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}

export function makeRidges(fog: FogConstants, sea: ShaderMaterial, level: number) {
  const { offset, size } = DETAIL_NOISE.ground;
  const args = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const mat = new ShaderMaterial({
    name: "sect.ridges",
    uniforms: {
      ...sea.uniforms,
      uAirScale: { value: 1 },
      uDeckHeight: { value: level },
      uHaze: SECT_ENV.uSectEnvHaze,
      uStone: SECT_ENV.uSectEnvMountains,
      uSun: SECT_ENV.uSectEnvSunColor,
      uNoise: { value: getGroundNoiseTexture() },
    },
    vertexShader: /* glsl */ `
      attribute vec2 weathering;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec4 vShape;
      void main() {
        vWorld = position;
        vNormal = normal;
        vShape = vec4(uv, weathering);
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze;
      uniform vec3 uStone;
      uniform vec3 uSun;
      uniform sampler2D uNoise;
      uniform float uDeckHeight;
      uniform float uAirScale;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec4 vShape;
      ${fogLibrary(fog)}
      ${CLOUD_SEA_GLSL}
      // The ground texture stores adjacent depth slices in R/G. Read the
      // volume in metres, without stretching a tile down the slope. Take
      // derivatives before moving to a different slice for stable filtering.
      float ridgeNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3. - 2. * f);
        vec2 stepUV = vec2(${offset[0]}., ${offset[1]}.);
        vec2 uv = (i.xy + f.xy + .5 + i.z * stepUV) / ${size}.;
        float dx = length(dFdx(p)) / ${size}.;
        float dy = length(dFdy(p)) / ${size}.;
        vec2 value = textureGrad(uNoise, uv, vec2(dx, 0.), vec2(0., dy)).rg;
        return mix(value.r, value.g, f.z);
      }
      void main() {
        vec3 ray = vWorld - cameraPosition;
        float dist = length(ray);
        vec3 d = ray / dist;
        vec3 air = sectHazeColor(uHaze, d);
        vec3 n = vNormal * inversesqrt(max(.0001, dot(vNormal, vNormal)));
        float spur = 1. - step(0., vShape.x);
        float layer = max(0., vShape.x), t = vShape.y;
        float canyon = vShape.z, hard = vShape.w;
        // Broken stone merges into the surrounding rock mass as the air
        // column lengthens. Keep broad lighting differences on the ridges.
        float detail = 1. - .86 * smoothstep(676., 2390., dist);
        // Ground B/A hold two independent smooth fields, for forest cover
        // and exposed faults. The tilted strata cut across vertical joints.
        vec2 wood = texture2D(uNoise, vWorld.xz * .00103).ba;
        float grove = .17 + .66 * wood.x;
        float cover = mix(.5, ridgeNoise(vWorld * .196), detail);
        vec3 p = vWorld + vec3(12., 22., -10.) * (wood.y - .5) + vec3(1., -2., 2.) * (cover - .5);
        float joints = ridgeNoise(p * vec3(.143, .038, .139));
        float chips = mix(.5, ridgeNoise(p * vec3(.384, .509, .410)), detail);
        p.y += .18 * p.x - .29 * p.z;
        float shale = ridgeNoise(p * vec3(.023, .064, .031));
        float crown = smoothstep(.86, 1.02, t + .19 * (cover - .5));
        float slope = 1. - smoothstep(.24, .80, n.y);
        float bare = smoothstep(.52, .78, .51*joints + .49*shale + .59*(chips - .5)
                       + .18*(hard - .48) + .17*(slope - .58) - .105*canyon - .20*crown);
        // At a kilometre the exposed quartz veins stop resolving as
        // individual white chips. Keep the larger geology in silhouette.
        bare *= .36 + .64*detail;
        float facing = clamp(dot(n, SECT_SUN_DIR) * .94 + .06, 0., 1.);
        float exposed = (1. - .65 * canyon) * smoothstep(.11, .77, grove + .16 * t);
        vec3 forest = uStone * vec3(.096, .216, .173) * (.24 + 1.43 * cover);
        vec3 ledge = uStone * vec3(.46, .46, .41) * (.27 + 1.36*chips);
        vec3 land = mix(forest, ledge, bare) * (.47 + .53 * exposed);
        land += uSun * facing * exposed * mix(.058, .257, bare) * vec3(1., .94, .81);
        // The summit looks almost into the moon. Keep a trace of light
        // on broken, upward-facing edges once direct sunlight has gone.
        float night = 1. - smoothstep(.02, .30, uSun.r);
        float moon = max(0., dot(n, vec3(.36, .29, -.887)));
        land += uStone * night * exposed * (.52*moon + .21*crown) * (.37 + .63*bare);
        // A layer of humid air pools in the notches. Leave unbroken clear
        // light on higher shoulders, including those of the distant range.
        float bank = texture2D(uNoise, vWorld.xz * .00041 + .017 * grove).a;
        float altitude = vWorld.y + 122.*(bank - .5) - 32.*canyon;
        float pool = 1. - smoothstep(-34., 142. + 39.*layer, altitude);
        float optical = .000242*dist + .19*layer + .37*sectHazeDepth(cameraPosition.y, d.y, dist);
        optical += pool * 1.12 + (1.-t) * (.60 + .24*canyon);
        float direct = exp(-optical);
        // A backlit slope receives the open northern sky. Separate that
        // cool, high air from the illuminated mist collected at its feet.
        // Light scattered in each intervening valley reduces the contrast
        // of the next range. Keep the actual face lighting on its rim.
        float against = sectBacklight(d);
        // Let the same humid notches lift the warm air above the sea.
        // A constant transition height makes a bright stripe across all
        // of the receding slopes, even across gaps between the ridges.
        float shoulder = mix(vWorld.y,altitude,.84);
        air = sectValleyAir(air,uHaze,shoulder,dist,against);
        // White cloud reflects light into the face below the crest.
        land += uHaze * vec3(.017,.026,.045) * spur * (1.28-.69*n.y) * (.39+.86*cover);
        land *= 1.-against*(1.-facing)*vec3(.62,.51,.27);
        land *= 1.-against*bare*(1.-.53*facing)*.53;
        vec3 col = mix(air, land, direct);
        if (spur > .5) {
          // Share the exact optical depth, grading of the air and
          // cloud transition with the nearer floating islands. The
          // distant ranges retain their own high-altitude falloff.
          float od = sectHazeDepth(cameraPosition.y,d.y,dist)
                   + (uAirScale-1.)*sectHazeSpan(cameraPosition.y,d.y,SECT_HAZE_CLEAR,dist);
          float through = exp(-sectCloudDepth(cameraPosition.y,d.y,dist));
          col = sectAerial(mix(SECT_CLOUD_FOG,land,through),uHaze,d,od,vWorld.y,dist);
        }
        // Project onto the real cloud surface along the same ray. Match
        // its colour exactly at the intersection, losing the last rocky
        // fragments gradually as the cloud laps up the gullies.
        float above = vWorld.y - uDeckHeight;
        vec3 deck = cameraPosition + d * clamp((cameraPosition.y-uDeckHeight) / max(.001,-d.y), 0., 8800.);
        vec2 dx = dFdx(deck.xz), dy = dFdy(deck.xz);
        float reach = 17. + 23.*bank + 12.*mix(canyon,shale,spur);
        if (above < reach && d.y < 0.) {
          float density = 1. - smoothstep(0.,reach,above);
          col = mix(col, sectSeaColor(deck,dx,dy), density);
        }
        gl_FragColor = vec4(col, 1.);
        ${SCREEN_GRADE_GLSL}
        #include <colorspace_fragment>
        ${SCREEN_DITHER_GLSL}
      }`,
  });
  const passes = args.get("passes") !== "0";
  const m = new Mesh(ridgeGeometry(passes), mat);
  m.name = mat.name;
  m.renderOrder = 998;
  if (args.get("foothills") !== "0") {
    const lower = new Mesh(surfaceGeometry(foothills(seededRandom)), mat);
    lower.name = "sect.foothills";
    lower.renderOrder = m.renderOrder - 1;
    m.add(lower);
    // The scene owns the parent's geometry and this shared material.
    m.geometry.addEventListener("dispose", () => lower.geometry.dispose());
  }
  return m;
}
