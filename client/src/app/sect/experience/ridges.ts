import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from "three";
import { fogLibrary, SCREEN_GRADE_GLSL, type FogConstants } from "@/lib/sect/glsl";
import { seededRandom } from "@/lib/sect/travel";
import { DETAIL_NOISE } from "@/lib/sect/detail";
import { getGroundNoiseTexture, SCREEN_DITHER_GLSL, SECT_ENV, SECT_LOOK_GPU } from "./materials";

// The same broad basins as the original skyline, periodic around the valley.
function contour(n: number, random: () => number) {
  const heights = new Float32Array(n);
  const start = n / 32;
  for (let i = 0; i < n; i += start) heights[i] = random();
  for (let step = start, gain = 0.69; step > 1; step /= 2, gain *= 0.63) {
    for (let i = 0; i < n; i += step) {
      heights[i + step / 2] = (heights[i] + heights[(i + step) % n]) * 0.5 + gain * (random() - 0.5);
    }
  }
  return heights;
}

// Smooth periodic fields at physical scales ranging from narrow gorges to
// entire watersheds. Samples straddle the seam, including at the largest scale.
function mean(a: Float32Array, width: number) {
  const n = a.length, result = new Float32Array(n);
  let total = 0;
  for (let i = -width; i < width; i++) total += a[(i + n) % n];
  for (let i = 0; i < n; i++) {
    total += a[(i + width) % n];
    result[i] = total / (2 * width + 1);
    total -= a[(i + n - width) % n];
  }
  return result;
}

// In the Tianzi photograph the long crests are softly wooded. The hard
// strata are exposed below the shoulder, in runs interrupted by deep cuts.
// Keep the three ranges in one draw and leave the innermost gorge open.
const rows = [0, .44, .59, .73, .84, .936, 1] as const;

export function ridgeGeometry() {
  const n = 2048;
  const random = seededRandom(4201);
  // Put the extra two vertices where the skyline is visible. The lowest
  // slopes are under the cloud deck and need only a single long descent.
  const stride = rows.length + 2;
  const count = 3 * n * stride;
  const positions = new Float32Array(count * 3);
  const shape = new Float32Array(count * 2);
  const weathering = new Float32Array(count * 2);
  const indices = new Uint16Array(n * rows.length * 6 * 3);
  let at = 0;
  function triangle(a: number, b: number, c: number) {
    indices[at++] = a;
    indices[at++] = b;
    indices[at++] = c;
  }
  for (let k = 0; k < 3; k++) {
    const peaks = contour(n, random);
    const folds = contour(n, random);
    const detail = seededRandom(56318 + 193 * k);
    const spurs = contour(n, detail);
    const summit = mean(peaks, 5), massif = mean(summit, 19);
    const front = mean(folds, 15), valleys = mean(spurs, 29);
    const cuts = mean(spurs, 3);
    const fault = mean(contour(n, detail), 4);
    const scale = 1 + .44 * k;
    for (let i = 0; i < n; i++) {
      const angle = 2 * Math.PI * i / n;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      const radius = 1370 + k * 840 + (front[i] - .5) * 332;
      const mountain = Math.max(.03, .12 * peaks[i] + .44 * summit[i] + .44 * massif[i]);
      const crest = 98 + 75 * k + (212 + 116 * k) * mountain ** 1.29 - 68 * sin;
      const width = (280 + 122 * k) * (.79 + .42 * valleys[i]);
      const strike = (front[(i + 57) % n] - .5) * 31;
      const v = (n * k + i) * stride;
      const next = (n * k + (i + 1) % n) * stride;
      const tooth = (detail() - .5) * 4.6;
      for (let j = 0; j < rows.length; j++) {
        const t = rows[j], down = 1 - t;
        // Gullies fork as they descend. A channel crossing hard beds cuts
        // back into the face, leaving the shoulders on either side in light.
        const shift = Math.round(down * strike);
        const a = (n + i + shift) % n;
        const b = (n + i - Math.round(shift * .79) + 7) % n;
        const drainage = cuts[a] + down * .46 * (cuts[b] - valleys[b]);
        const hollow = Math.max(0, 1 - 5.4 * Math.abs(drainage - .49));
        const relief = (drainage - valleys[a]) * 1.8 + .37 * (spurs[a] - cuts[a]);
        const stone = Math.min(1, Math.max(0, 1.8 * fault[a] - .22));
        const bed = 3 + Math.round(2.4 * (front[b] - .1));
        const scarp = (j === bed ? .071 : j === bed - 1 ? -.062 : 0) * stone;
        const reach = down - scarp + (.085 + down * .26) * (relief - hollow * .57);
        const r = radius - width * reach - (folds[a] - front[a]) * 62 * scale;
        const shoulder = (.42 - hollow + .48 * relief) * (1 - Math.abs(t - .74));
        const y = j === 0 ? -112 : -112 + t * (crest + 112)
          + scale * (shoulder * 19 + (detail() - .5) * 5) + t * tooth;
        const p = (v + j) * 3;
        positions[p] = r * cos;
        positions[p + 1] = y;
        positions[p + 2] = (r + 660) * sin - 730;
        shape[(v + j) * 2] = k;
        shape[(v + j) * 2 + 1] = t;
        weathering[(v + j) * 2] = hollow;
        weathering[(v + j) * 2 + 1] = stone;
        if (j === rows.length - 1) continue;
        const u = v + j, w = next + j;
        if (j === rows.length - 2) {
          triangle(u, w, u + 2);
          triangle(u, u + 2, u + 1);
          triangle(u + 2, w, u + 3);
          triangle(u + 3, w, w + 1);
        } else {
          triangle(u, w, u + 1);
          triangle(w, w + 1, u + 1);
        }
      }
    }
    // Short irregular crowns between the coarser flank samples. Break
    // the crest less on bare shoulders where trees cannot gain a hold.
    for (let i = 0; i < n; i++) {
      const a = (n * k + i) * stride + rows.length - 1;
      const b = (n * k + (i + 1) % n) * stride + rows.length - 1;
      const amplitude = (4.2 - 2.1 * weathering[a * 2 + 1]) * (1 + .22 * k);
      const tuft = (detail() - .4) * amplitude;
      for (let h = 1; h <= 2; h++) {
        const v = a + h;
        const f = (h + .66 * (detail() - .5)) / 3;
        for (let c = 0; c < 3; c++) {
          positions[3*v+c] = (1-f) * positions[3*a+c] + f * positions[3*b+c];
        }
        positions[3*v+1] += .53 * tuft + (detail() - .43) * amplitude;
        shape[v * 2] = k;
        shape[v * 2 + 1] = 1;
        for (let c = 0; c < 2; c++) {
          weathering[2*v+c] = (1-f) * weathering[2*a+c] + f * weathering[2*b+c];
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(positions, 3));
  g.setAttribute("uv", new BufferAttribute(shape, 2));
  g.setAttribute("weathering", new BufferAttribute(weathering, 2));
  g.setIndex(new BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}

export function makeRidges(fog: FogConstants) {
  const { offset, size } = DETAIL_NOISE.ground;
  const mat = new ShaderMaterial({
    name: "sect.ridges",
    uniforms: {
      ...SECT_LOOK_GPU,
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
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec4 vShape;
      ${fogLibrary(fog)}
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
        float layer = vShape.x, t = vShape.y;
        float canyon = vShape.z, hard = vShape.w;
        // Broken stone merges into the surrounding rock mass as the air
        // column lengthens. Keep broad lighting differences on the ridges.
        float detail = 1. - .77 * smoothstep(1310., 2980., dist);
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
        bare *= .53 + .47*detail;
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
        vec3 col = mix(air, land, direct);
        gl_FragColor = vec4(col, 1.);
        ${SCREEN_GRADE_GLSL}
        #include <colorspace_fragment>
        ${SCREEN_DITHER_GLSL}
      }`,
  });
  const m = new Mesh(ridgeGeometry(), mat);
  m.name = mat.name;
  m.renderOrder = 998;
  return m;
}
