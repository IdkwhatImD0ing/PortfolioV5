import {
  BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type IUniform, type Texture,
} from "three";
import { WIND_GLSL } from "@/lib/sect/wind";
import { cragShadows, cragUniforms, CRAG_PARS } from "../crags";
import { getNoiseTexture, patchMaterial, prepareBakedMaterial, SECT_LIVE } from "../materials";
import { boundsSliced } from "../prepare";

export type Tint = readonly [number, number, number];
export type Garden = "mirror" | "abode";
type GardenSite = Garden | "summit" | "library" | "arena" | "lotus" | "formation" | "gate";

/** Keep growth typed. The long walk can produce 200,000 indices while the
 * other stops are loading. Avoid a large boxed array and a collection here. */
export class GardenIndices {
  private values = new Uint32Array(16384);
  length = 0;

  push(a: number, b: number, c: number, d?: number, e?: number, f?: number) {
    if (this.length + 6 > this.values.length) {
      const values = new Uint32Array(this.values.length * 2);
      values.set(this.values);
      this.values = values;
    }
    const i = this.length;
    this.values[i] = a;
    this.values[i + 1] = b;
    this.values[i + 2] = c;
    if (d !== undefined) {
      this.values[i + 3] = d;
      this.values[i + 4] = e!;
      this.values[i + 5] = f!;
      this.length += 6;
    } else this.length += 3;
  }

  get(i: number) {
    return this.values[i];
  }

  pack(vertices: number) {
    const view = this.values.subarray(0, this.length);
    return new BufferAttribute(vertices >= 65535 ? view.slice() : new Uint16Array(view), 1);
  }
}

/** World-space batches for the garden, shore and fine planting. The tint
 * reaches 1.5 linear for backlit blossom tips. Use 20 bytes per vertex and
 * an additional four for the texture coordinates on foliage. */
export class GardenMesh {
  private capacity = 4096;
  private pos = new Float32Array(this.capacity * 3);
  private rgb = new Uint8Array(this.capacity * 3);
  private normal = new Int8Array(this.capacity * 3);
  private masks = new Uint8Array(this.capacity * 2);
  private uv?: Uint16Array;
  readonly index = new GardenIndices();
  count = 0;

  constructor(private readonly sprigs?: Texture) {
    if (sprigs) this.uv = new Uint16Array(this.capacity * 2);
  }

  private grow() {
    const { pos, rgb, normal, masks, uv } = this;
    this.capacity *= 2;
    this.pos = new Float32Array(this.capacity * 3);
    this.pos.set(pos);
    this.rgb = new Uint8Array(this.capacity * 3);
    this.rgb.set(rgb);
    this.normal = new Int8Array(this.capacity * 3);
    this.normal.set(normal);
    this.masks = new Uint8Array(this.capacity * 2);
    this.masks.set(masks);
    if (uv) {
      this.uv = new Uint16Array(this.capacity * 2);
      this.uv.set(uv);
    }
  }

  vertex(
    x: number, y: number, z: number, base: Tint, gain: number,
    nx: number, ny: number, nz: number, wet = 0, bend = 0, u = 0.875, v = 0.875,
  ) {
    if (this.count === this.capacity) this.grow();
    const i = this.count++, a = 3 * i, b = 2 * i;
    this.pos[a] = x;
    this.pos[a + 1] = y;
    this.pos[a + 2] = z;
    const tint = gain * 170;
    this.rgb[a] = Math.min(255, Math.round(tint * base[0]));
    this.rgb[a + 1] = Math.min(255, Math.round(tint * base[1]));
    this.rgb[a + 2] = Math.min(255, Math.round(tint * base[2]));
    const k = 127 / Math.max(1e-6, Math.sqrt(nx * nx + ny * ny + nz * nz));
    this.normal[a] = Math.round(nx * k);
    this.normal[a + 1] = Math.round(ny * k);
    this.normal[a + 2] = Math.round(nz * k);
    this.masks[b] = Math.round(wet * 255);
    this.masks[b + 1] = Math.round(Math.min(1, bend) * 255);
    if (this.uv) {
      this.uv[b] = Math.round(65535 * u);
      this.uv[b + 1] = Math.round(65535 * v);
    }
    return i;
  }

  /** Two consecutive rings around y, positive angle from x towards z. */
  join(lower: number, upper: number, sides: number) {
    for (let i = 0; i < sides; ++i) {
      const j = (i + 1) % sides;
      this.index.push(lower + i, upper + i, lower + j, lower + j, upper + i, upper + j);
    }
  }

  *build(
    id: GardenSite, time: IUniform<number>, low: boolean, finish?: () => MeshBasicMaterial,
    highlight?: IUniform<number>,
  ) {
    if (!this.index.length) return;
    const geo = new BufferGeometry();
    const a = this.count * 3, b = this.count * 2;
    geo.setAttribute("position", new BufferAttribute(this.pos.slice(0, a), 3));
    geo.setAttribute("color", new BufferAttribute(this.rgb.slice(0, a), 3, true));
    geo.setAttribute("normal", new BufferAttribute(this.normal.slice(0, a), 3, true));
    yield;
    geo.setAttribute("garden", new BufferAttribute(this.masks.slice(0, b), 2, true));
    if (this.uv) geo.setAttribute("uv", new BufferAttribute(this.uv.slice(0, b), 2, true));
    geo.setIndex(this.index.pack(this.count));
    yield* boundsSliced(geo);
    if (this.sprigs && geo.boundingSphere) geo.boundingSphere.radius += 0.16;
    const mat = finish ? finish() : gardenMaterial(id, time, low, this.sprigs, highlight);
    const mesh = new Mesh(geo, mat);
    mesh.name = mat.name;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

const varyings = /* glsl */ `
varying vec2 vGarden;
varying vec3 vGardenNormal;
varying vec3 vGardenWorld;
`;

const sunlight = /* glsl */ `
uniform float uGardenNight, uGardenWater;
uniform sampler2D tGardenNoise;
vec3 gardenLight(vec3 base) {
  vec3 p = vGardenWorld;
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 face = normalize(cross(dx,dy) + vec3(0., 1e-9, 0.));
  vec3 n = normalize(vGardenNormal + vec3(0., 1e-6, 0.));
  if (dot(face,n) < 0.) face = -face;
  vec3 l = mix(vec3(-.944,.122,.307), vec3(-.840,.469,.273), uGardenNight);
  vec3 key = mix(vec3(1.50,1.07,.65), vec3(.39,.50,.76), uGardenNight);
  vec3 sky = mix(vec3(.59,.64,.74), vec3(.15,.25,.44), uGardenNight);
  float clear = 1.;
  #ifdef CRAG_SHADOW
    clear -= cragUmbra(p,n);
  #endif
  vec2 uv = p.xz + vec2(.73,-.47) * p.y;
  float fleck = texture2D(tGardenNoise,uv * .68).r;
  float cloud = texture2D(tGardenNoise,uv * .092).r;
  vec3 v = normalize(p-cameraPosition);
  vec3 fill;
  #ifdef GARDEN_LEAVES
    n = normalize(mix(n,face,.38));
    float sun = abs(dot(n,l));
    float through = pow(max(dot(v,l),0.),4.);
    vec3 leaf = base * mix(vec3(.82,.85,.69),vec3(1.24,1.09,.82),fleck);
    fill = leaf * (sky * (.69+.27*n.y) + key * (sun+.33*through) * clear);
    // Light transmitted by the bamboo and blossom sprays at the Abode.
    // Keep the pink reflected wavelengths under a sky that is mostly blue.
    float peach = smoothstep(.68,.86,vGarden.x);
    float translucent = smoothstep(.28,.51,vGarden.x);
    vec3 tint = mix(vec3(.27,.32,.17),vec3(.426,.309,.388),peach);
    float canopy = mix(1.,.38+.62*clear,peach);
    fill += leaf * tint * translucent * uGardenNight * canopy * (.48+.47*n.y+.45*through+.30*sun);
    float wax = pow(max(0.,1.-abs(dot(v,n))),4.) * min(.24,vGarden.x);
    fill += vec3(.042,.058,.054) * wax * clear;
  #else
    n = normalize(mix(n,face,.50));
    float exposed = max(0.,dot(n,l));
    float up = max(0.,n.y);
    float moss = smoothstep(.48,.83,.68*cloud+.32*fleck+.17*up);
    vec3 mineral = base * mix(vec3(1.03,1.01,1.),vec3(.56,.70,.36),moss*vGarden.x);
    mineral *= (.69+.65*fleck);
    #ifdef CRAG_SHADOW
      vec3 stone = cragLight(p*3.4,dx*3.4,dy*3.4,n,l,vec2(cloud,fleck)-.5,vGarden.x);
      mineral *= mix(vec3(1.),clamp(stone,.24,2.36),uSplit*(.33+.47*vGarden.x));
    #else
      // The light tier has no scanned normal or lichen maps. Recover a
      // smaller-scale chip and some darker seams from the shared noise.
      float chip = texture2D(tGardenNoise,uv*2.07+.38*cloud).r;
      float worn = smoothstep(.32,.72,vGarden.x);
      mineral *= mix(1.,.79+.82*(chip-.5)+.40*(cloud-.5),worn);
    #endif
    fill = mineral * (sky * (.52+.55*up) + key * exposed * clear);
    // Water saturates the lower part of the rock and turns the stone
    // glossy where the moving surface laps against its foot.
    float height = p.y - uGardenWater;
    float damp = (1.-smoothstep(.035,.56,height+.31*(cloud-.5)+.12*(fleck-.5))) * vGarden.x;
    vec3 r = reflect(v,n);
    float f = .016+.23*pow(max(0.,1.-abs(dot(v,n))),4.);
    float shine = pow(max(0.,dot(r,l)),72.) * clear;
    fill += damp * (-.55*fill + f*sky*(.21+.42*max(0.,r.y)) + key*shine*.62);
    // On the masonry batch the otherwise unused wind channel marks
    // floating lily pads. Their waxy upper face returns the open sky.
    vec3 pad = base * (sky + key*exposed*clear) + sky*(.008+.18*f);
    // The cupped lotus petals transmit low sunlight. Distinguish
    // the folded pink edges from the cooler, waxy upper leaf surface.
    float rose = smoothstep(.68,.91,vGarden.x);
    vec3 transmitted = vec3(.74,.26,.16)*max(0.,-dot(n,l));
    vec3 bloom = base*(sky*(.62+.28*up)+key*(.54*exposed+transmitted)*clear);
    fill = mix(fill,mix(pad,bloom,rose),vGarden.y);
  #endif
  return sectGrade(max(vec3(.0), fill));
}
`;

const bend = /* glsl */ `
  float gust = sectGust(position,uGardenTime);
  float sway = sin(1.7*uGardenTime+position.x*1.9+position.z*2.2);
  transformed.xz += (.022 + .088 * gust) * garden.y * vec2(.45*sway-.24, .4*sway+gust);
`;

function gardenMaterial(
  id: GardenSite, time: IUniform<number>, low: boolean, plants?: Texture, highlight?: IUniform<number>,
) {
  const name = plants ? "sect.garden.undergrowth" : "sect.garden.masonry";
  const mat = new MeshBasicMaterial({ name, vertexColors: true, side: DoubleSide });
  const aa = { value: false };
  if (plants) {
    mat.map = plants;
    mat.alphaTest = 0.31;
    mat.alphaToCoverage = true;
    mat.onBeforeRender = (renderer) => {
      aa.value = (renderer.getRenderTarget()?.samples ?? 0) > 0;
    };
  }
  if (highlight) {
    mat.toneMapped = false;
    patchMaterial(mat, { lit: false, exposure: 1, highlight });
  } else prepareBakedMaterial(mat);
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|" + name + (low ? "|low" : "");
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    shader.uniforms.uGardenTime = time;
    shader.uniforms.uGardenNight = { value: id === "abode" || id === "summit" ? 1 : 0 };
    shader.uniforms.uGardenWater = { value: id === "gate" ? 38.5 : id === "lotus" ? 164.82 : id === "abode" ? 249.82 : 69.82 };
    shader.uniforms.tGardenNoise = { value: getNoiseTexture() };
    if (!low) {
      Object.assign(shader.uniforms, cragShadows(SECT_LIVE));
      if (!plants) Object.assign(shader.uniforms, cragUniforms("baked.craft.mirror.rock"));
    }
    // The flowering tree is a visitor hotspot. The idle plan sways its
    // branches and blossom together and already supplies the wind GLSL.
    const moving = plants && !mat.userData.sectSway;
    const wind = moving ? WIND_GLSL + "\nuniform float uGardenTime;\n" : "";
    shader.vertexShader = varyings + wind + "attribute vec2 garden;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      (moving ? bend : "") + `
      vGarden = garden;
      vGardenNormal = mat3(modelMatrix) * normal;
      vGardenWorld = (modelMatrix * vec4(transformed,1.)).xyz;
      #include <project_vertex>`,
    );
    const pars = (low ? "" : "#define CRAG_SHADOW\n" + CRAG_PARS) + (plants ? "\n#define GARDEN_LEAVES\n" : "");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", varyings + pars + sunlight + "\nvoid main() {")
      .replace("vec3 sectGraded = sectGrade( sectTexel );", "vec3 sectGraded = gardenLight(sectTexel * 1.5);");
    if (plants) {
      shader.uniforms.uSprigAA = aa;
      shader.fragmentShader = "uniform bool uSprigAA;\n" + shader.fragmentShader.replace(
        "#include <alphatest_fragment>", /* glsl */ `
        vec2 du = dFdx(vMapUv), dv = dFdy(vMapUv);
        float span = dot(du,du)+dot(dv,dv);
        float skew = span / max(1e-9,abs(du.x*dv.y-du.y*dv.x));
        float edge = smoothstep(6.,20.,skew) * smoothstep(.001,.015,span);
        float coverage = diffuseColor.a * (1.-.94*edge);
        float band = clamp(fwidth(diffuseColor.a)*.63,.14,.33);
        if (uSprigAA) {
          diffuseColor.a = smoothstep(alphaTest-band,alphaTest+band,coverage);
          if (diffuseColor.a < .035) discard;
        } else if (coverage < alphaTest) discard;`,
      );
    }
  };
  return mat;
}
