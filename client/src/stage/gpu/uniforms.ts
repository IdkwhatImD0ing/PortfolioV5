/// <reference types="@webgpu/types" />
/**
 * Uniform blocks written once: the field list makes both the WGSL struct and the typed writer, so the
 * two can never disagree about an offset.
 */
type Scalar = "f32" | "u32" | "i32" | "vec2f" | "vec3f" | "vec4f" | "vec2u" | "vec4u" | "mat4x4f";
export type FieldType = Scalar | `array<vec4f,${number}>` | `array<mat4x4f,${number}>`;
export type Fields = Record<string, FieldType>;

const SCALARS: Record<Scalar, { floats: number; align: number; size: number; int?: boolean }> = {
  f32: { floats: 1, align: 4, size: 4 },
  u32: { floats: 1, align: 4, size: 4, int: true },
  i32: { floats: 1, align: 4, size: 4, int: true },
  vec2f: { floats: 2, align: 8, size: 8 },
  vec2u: { floats: 2, align: 8, size: 8, int: true },
  vec3f: { floats: 3, align: 16, size: 12 },
  vec4f: { floats: 4, align: 16, size: 16 },
  vec4u: { floats: 4, align: 16, size: 16, int: true },
  mat4x4f: { floats: 16, align: 16, size: 64 },
};

function layoutOf(type: FieldType) {
  const m = /^array<(vec4f|mat4x4f),(\d+)>$/.exec(type);
  if (!m) return SCALARS[type as Scalar];
  const e = SCALARS[m[1] as Scalar];
  const n = Number(m[2]);
  return { floats: e.floats * n, align: 16, size: e.size * n, int: false };
}

export interface UniformBlock<F extends Fields> {
  /** `struct <name> { ... }` */
  wgsl: string;
  /** Bytes, rounded up to 16. */
  size: number;
  data: ArrayBuffer;
  set(values: Partial<Record<keyof F, number | ArrayLike<number>>>): void;
}

export function defineUniforms<F extends Fields>(name: string, fields: F): UniformBlock<F> {
  const at = new Map<string, { offset: number; floats: number; int: boolean }>();
  let offset = 0;
  const lines: string[] = [];
  for (const [key, type] of Object.entries(fields)) {
    const l = layoutOf(type);
    offset = Math.ceil(offset / l.align) * l.align;
    at.set(key, { offset, floats: l.floats, int: !!l.int });
    lines.push(`  ${key}: ${type},`);
    offset += l.size;
  }
  const size = Math.ceil(offset / 16) * 16;
  const data = new ArrayBuffer(size);
  const f = new Float32Array(data);
  const u = new Uint32Array(data);
  return {
    wgsl: `struct ${name} {\n${lines.join("\n")}\n}`,
    size,
    data,
    set(values) {
      for (const key in values) {
        const slot = at.get(key);
        const v = values[key];
        if (!slot || v === undefined) continue;
        const into = slot.int ? u : f;
        const i = slot.offset / 4;
        if (typeof v === "number") into[i] = v;
        else into.set(v.length > slot.floats ? Array.prototype.slice.call(v, 0, slot.floats) : v, i);
      }
    },
  };
}
