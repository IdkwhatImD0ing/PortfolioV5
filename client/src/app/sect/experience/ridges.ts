import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from "three";
import { fogLibrary, SCREEN_GRADE_GLSL, type FogConstants } from "@/lib/sect/glsl";
import { seededRandom } from "@/lib/sect/travel";
import { getNoiseTexture, SCREEN_DITHER_GLSL, SECT_ENV, SECT_LOOK_GPU } from "./materials";

// Cyclic midpoint displacement. Each octave splits the previous contour so
// that even the closest pass has narrow saddles against the sky. No polar seam.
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

/** Three folded ridges beyond the islands, lower on the approach end of the
 * valley. Fixed in the world so their silhouettes move against one another. */
export function ridgeGeometry() {
  const n = 2048;
  const random = seededRandom(4201);
  const positions = new Float32Array(n * 3 * 3 * 3);
  const shape = new Float32Array(n * 3 * 3 * 2);
  const indices = new Uint16Array(n * 12 * 3);
  let at = 0;
  for (let k = 0; k < 3; k++) {
    const peaks = contour(n, random);
    const folds = contour(n, random);
    for (let i = 0; i < n; i++) {
      const angle = 2 * Math.PI * i / n;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      const radius = 1370 + k * 840 + (folds[i] - 0.5) * 385;
      const mountain = Math.max(0, peaks[i]);
      const high = 129 + 79 * k + (142 + k * 76) * mountain - 74 * sin;
      const v = (n * k + i) * 3;
      const next = (n * k + (i + 1) % n) * 3;
      for (let j = 0; j < 3; j++) {
        const r = radius - (2 - j) * (65 + 62 * folds[i]);
        const y = j === 0 ? -90 : j === 1 ? high * 0.55 : high;
        const p = (v + j) * 3;
        positions[p] = r * cos;
        positions[p + 1] = y;
        positions[p + 2] = (r + 660) * sin - 730;
        shape[(v + j) * 2] = k;
        shape[(v + j) * 2 + 1] = j * 0.5;
        if (j === 2) continue;
        const a = v + j, b = next + j;
        indices.set([a, b, a + 1, b, b + 1, a + 1], at);
        at += 6;
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(positions, 3));
  g.setAttribute("uv", new BufferAttribute(shape, 2));
  g.setIndex(new BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}

export function makeRidges(fog: FogConstants) {
  const mat = new ShaderMaterial({
    name: "sect.ridges",
    uniforms: {
      ...SECT_LOOK_GPU,
      uHaze: SECT_ENV.uSectEnvHaze,
      uStone: SECT_ENV.uSectEnvMountains,
      uSun: SECT_ENV.uSectEnvSunColor,
      uNoise: { value: getNoiseTexture() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec2 vShape;
      void main() {
        vWorld = position;
        vNormal = normal;
        vShape = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze;
      uniform vec3 uStone;
      uniform vec3 uSun;
      uniform sampler2D uNoise;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec2 vShape;
      ${fogLibrary(fog)}
      void main() {
        vec3 ray = vWorld - cameraPosition;
        float dist = length(ray);
        vec3 d = ray / dist;
        vec3 air = sectHazeColor(uHaze, d);
        // Fine folds crossing the ridgeline, softened towards the foot in mist.
        // Avoid vertical bands from interpolated normals on the tall triangles.
        vec2 p = d.xz * (9. + d.y * 8.);
        float bank = texture2D(uNoise, p * 1.16).r * .65 + texture2D(uNoise, p * 3.8).r * .35;
        float height = smoothstep(.14, 1.02, vShape.y + (bank - .5) * .12);
        float sun = max(0., dot(vNormal, SECT_SUN_DIR)) * height;
        vec3 rock = uStone * vec3(.31,.42,.58) * (.85 + .3 * bank) + uSun * sun * sun * .105;
        float visible = height * exp(-dist * .00029) * (.77 - .17 * vShape.x);
        vec3 col = mix(air, rock, visible);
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
