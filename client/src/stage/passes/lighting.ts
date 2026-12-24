/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, fullscreen, layout, RENDERED, seldom, texture, type Seldom } from "../gpu/make";
import { viewBlock } from "../geo/layout";
import { FULLSCREEN, LAMP_BUFFER_BYTES, LIGHTING, LIGHTING_ANSWERING, SCREEN_HEAD } from "../wgsl/light";
import type { FrameContext, Pass, Targets } from "./frame";

const F = 2; // GPUShaderStage.FRAGMENT

/** Soft darkening where surfaces meet, from the depth picture at half size. */
export const SHADE = /* wgsl */ `
${SCREEN_HEAD}
${FULLSCREEN}
@group(0) @binding(2) var tDepth: texture_depth_2d;
@group(0) @binding(3) var tNormal: texture_2d<f32>;
fn viewPos(uv: vec2f, d: f32) -> vec3f {
  let z = view.forward.w / max(d, 1e-7);
  let ndc = (uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0));
  return vec3f(ndc / view.proj.xy * z, -z);
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let full = vec2i(at.xy) * 2;
  let d = textureLoad(tDepth, full, 0);
  if (d <= 0.0) { return vec4f(1.0); }
  let uv = (vec2f(full) + 0.5) * view.size.zw;
  let p = viewPos(uv, d);
  let n = (view.view * vec4f(octDecode(textureLoad(tNormal, full, 0).xy), 0.0)).xyz;
  let v = normalize(-p);
  let noise = ign(at.xy, u32(env.clock.y));
  let noise2 = ign(at.yx + 31.0, u32(env.clock.y));
  // Reaches as far as 1.6 m near the lens and wider in the distance, held to a sane size on screen.
  let reach = clamp(1.6 + -p.z * 0.02, 1.6, 9.0);
  let px = clamp(reach * view.proj.y * 0.5 * view.size.y / -p.z, 6.0, 160.0);
  var seen = 0.0;
  const SLICES = 2u; const STEPS = 5u;
  for (var s = 0u; s < SLICES; s++) {
    let phi = (f32(s) + noise) * PI / f32(SLICES);
    let dir = vec2f(cos(phi), sin(phi));
    let dirV = vec3f(dir.x, -dir.y, 0.0);
    let ortho = dirV - dot(dirV, v) * v;
    let axis = normalize(cross(ortho, v));
    let pn = n - axis * dot(n, axis);
    let pl = length(pn);
    let sgn = sign(dot(ortho, pn));
    let gamma = sgn * acos(sat(dot(pn, v) / max(pl, 1e-4)));
    var h = vec2f(-1.0);
    for (var side = 0u; side < 2u; side++) {
      let sg = select(-1.0, 1.0, side == 1u);
      for (var i = 0u; i < STEPS; i++) {
        let t = pow((f32(i) + noise2) / f32(STEPS), 1.7) * px + 1.2;
        let q = uv + sg * dir * t * view.size.zw;
        if (any(q < vec2f(0.0)) || any(q > vec2f(1.0))) { break; }
        let qd = textureLoad(tDepth, vec2i(q * view.size.xy), 0);
        if (qd <= 0.0) { continue; }
        let w = viewPos(q, qd) - p;
        let l = length(w);
        let fall = sat(1.0 - l / reach);
        h[side] = max(h[side], mix(-1.0, dot(w / l, v), smoothstep(0.0, 0.35, fall)));
      }
    }
    let h0 = -acos(clamp(h.x, -1.0, 1.0)); let h1 = acos(clamp(h.y, -1.0, 1.0));
    let a0 = gamma + clamp(h0 - gamma, -PI * 0.5, PI * 0.5);
    let a1 = gamma + clamp(h1 - gamma, -PI * 0.5, PI * 0.5);
    let arc = (cos(gamma) + 2.0 * a0 * sin(gamma) - cos(2.0 * a0 - gamma) + cos(gamma) + 2.0 * a1 * sin(gamma) - cos(2.0 * a1 - gamma)) * 0.25;
    seen += pl * arc;
  }
  return vec4f(sat(seen / f32(SLICES)));
}
`;

/**
 * The same light from fewer samples, for phones (quality.ts lean): what each count is now, and what it becomes. The
 * smoothing over time adds up several frames, so fewer a frame only makes it settle a little later.
 */
export const LEAN: Record<"shade" | "light", [from: string, to: string][]> = {
  shade: [["const SLICES = 2u; const STEPS = 5u;", "const SLICES = 1u; const STEPS = 4u;"]],
  light: [
    ["i < 6u; i++) {\n    let d = textureLoad(tShadow, vec2i((uv + vogel(i, 6u, turn)", "i < 4u; i++) {\n    let d = textureLoad(tShadow, vec2i((uv + vogel(i, 4u, turn)"],
    ["i < 10u; i++) { lit += textureSampleCompareLevel(tShadow, sShadow, uv + vogel(i, 10u, turn)", "i < 5u; i++) { lit += textureSampleCompareLevel(tShadow, sShadow, uv + vogel(i, 5u, turn)"],
    ["return lit / 10.0;", "return lit / 5.0;"],
    ["const STEPS = 40u;", "const STEPS = 18u;"],
    ["for (var k = 0u; k < 6u; k++) { seen +=", "for (var k = 0u; k < 2u; k++) { seen +="],
    ["uv + vogel(k, 6u, turn) * wide", "uv + vogel(k, 2u, turn) * wide"],
    ["vec4f(seen / 6.0,", "vec4f(seen / 2.0,"],
  ],
};
/** `code` with those counts. One that is not there (the shader has been rewritten) stays as it is; lighting.test.ts tells. */
export const leaner = (code: string, list: [string, string][]) => list.reduce((s, [a, b]) => s.replace(a, b), code);

/** Lights the drawn surfaces: sun with soft shadows, baked light, lanterns, reflections. */
export class Lighting implements Pass {
  shade!: GPUTexture;
  readonly lamps: GPUBuffer;
  /** Set by the stage before the first resize. */
  shadow!: GPUTexture;
  sky!: GPUTexture;
  cloudShade!: GPUTexture;
  /** The last finished frame, for reflections. */
  last!: () => GPUTexture;
  private pShade!: GPURenderPipeline;
  private pLight!: GPURenderPipeline;
  private pAnswering!: Seldom<GPURenderPipeline>;
  /** Something that was tapped is not over yet (env.touched.y says the same to the shader). */
  answering = false;
  private lShade!: GPUBindGroupLayout;
  private lLight!: GPUBindGroupLayout;
  private groups = new Map<GPUTexture, GPUBindGroup>();
  private gShade?: GPUBindGroup;
  private linear: GPUSampler;
  private compare: GPUSampler;

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer, private lean = false) {
    this.lamps = gpu.device.createBuffer({ label: "lamps", size: LAMP_BUFFER_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.linear = gpu.device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    this.compare = gpu.device.createSampler({ compare: "greater-equal", magFilter: "linear", minFilter: "linear" });
  }

  async prepare(gpu: Gpu) {
    this.lShade = layout(gpu, { 0: "uniform", 1: "uniform", 2: "depth", 3: "tex" }, F, "shade");
    this.lLight = layout(
      gpu,
      { 0: "uniform", 1: "uniform", 2: "depth", 3: "tex", 4: "tex", 5: "tex", 6: "tex", 7: "tex", 8: "depth-array", 9: "compare", 10: "tex", 11: "sampler", 12: "tex", 13: "read", 14: "tex" },
      F,
      "lighting",
    );
    const light = (code: string, label: string) => fullscreen(gpu, this.lean ? leaner(code, LEAN.light) : code, [this.lLight], ["rgba16float"], label);
    this.pAnswering = seldom(gpu, () => light(LIGHTING_ANSWERING, "lighting, answering"));
    [this.pShade, this.pLight] = await Promise.all([
      fullscreen(gpu, this.lean ? leaner(SHADE, LEAN.shade) : SHADE, [this.lShade], ["r8unorm"], "shade"),
      light(LIGHTING, "lighting"),
      this.pAnswering.ready,
    ]);
  }

  resize(gpu: Gpu, t: Targets) {
    this.shade?.destroy();
    this.shade = texture(gpu, "shade", Math.ceil(t.width / 2), Math.ceil(t.height / 2), "r8unorm", RENDERED);
    this.groups.clear();
    this.gShade = bind(gpu, this.lShade, { 0: { buffer: this.views, size: viewBlock().size }, 1: this.env, 2: t.depth, 3: t.normal });
  }

  private group(t: Targets) {
    const last = this.last();
    let g = this.groups.get(last);
    if (!g) {
      g = bind(this.gpu, this.lLight, {
        0: { buffer: this.views, size: viewBlock().size },
        1: this.env,
        2: t.depth,
        3: t.color,
        4: t.normal,
        5: t.ambient,
        6: t.extra,
        7: this.shade,
        8: this.shadow.createView({ dimension: "2d-array" }),
        9: this.compare,
        10: this.sky,
        11: this.linear,
        12: last,
        13: this.lamps,
        14: this.cloudShade,
      });
      this.groups.set(last, g);
    }
    return g;
  }

  encode(ctx: FrameContext) {
    const { enc, timers, targets } = ctx;
    let p = enc.beginRenderPass({
      label: "shade",
      colorAttachments: [{ view: this.shade.createView(), loadOp: "clear", clearValue: [1, 1, 1, 1], storeOp: "store" }],
      timestampWrites: timers.pass("shade"),
    });
    p.setPipeline(this.pShade);
    p.setBindGroup(0, this.gShade!);
    p.draw(3);
    p.end();
    p = enc.beginRenderPass({
      label: "lighting",
      colorAttachments: [{ view: targets.hdr.createView(), loadOp: "clear", clearValue: [0, 0, 0, 1], storeOp: "store" }],
      timestampWrites: timers.pass("lighting"),
    });
    p.setPipeline((this.answering && this.pAnswering.get()) || this.pLight);
    p.setBindGroup(0, this.group(targets));
    p.draw(3);
    p.end();
  }

  /** Baked maps or the last-frame picture were swapped. */
  refresh() {
    this.groups.clear();
  }

  dispose() {
    this.shade?.destroy();
    this.lamps.destroy();
  }
}
