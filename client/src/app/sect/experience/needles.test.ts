import { Group, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { shapeGateBough } from "./gate-boughs";
import { addNeedles, needleMaterial, setNeedleUV } from "./needles";
import { SPRAY_SIZE } from "./needle-spray";

describe("the foreground pine tips", () => {
  function gate(x = -23, y = 38, z = 45) {
    const root = new Group();
    const bytes = Buffer.alloc(16 * 3);
    for (let i = 0; i < 3; i++) {
      const k = i * 16;
      bytes.writeInt16LE(x * 256, k);
      bytes.writeInt16LE(y * 256, k + 2);
      bytes.writeInt16LE(z * 256, k + 4);
      bytes.writeInt16LE(4096, k + 8);
      bytes.set([26, 47, 24, 123], k + 12);
    }
    const branch = new Group();
    branch.userData.pineSprays = bytes.toString("base64");
    root.add(branch);
    return root;
  }

  it("requires placements, so older packs keep working", () => {
    expect(addNeedles(new Group(), { value: 0 }, false)).toBeUndefined();
  });

  it("keeps the outer fringe rooted in the reshaped gate bough", () => {
    const mesh = addNeedles(gate(44, 46, 38), { value: 0 }, false)!;
    const p = mesh.geometry.attributes.position;
    const root = new Vector3().fromBufferAttribute(p, 0).lerp(new Vector3().fromBufferAttribute(p, 1), .5);
    root.y += .18;
    const anchor = new Vector3(44, 46, 38);
    shapeGateBough(anchor);
    expect(anchor.x).toBeGreaterThan(44);
    expect(root.distanceTo(anchor)).toBeLessThan(1e-5);
  });

  it.each([true, false])("anchors a single indexed cutout mesh to the baked branch with low=%s", (low) => {
    const root = gate();
    const mesh = addNeedles(root, { value: 0 }, low)!;
    expect(root.children[0].userData.pineSprays).toBeUndefined();
    expect(root.children[1]).toBe(mesh);
    const g = mesh.geometry;
    expect(g.index!.count).toBe((low ? 2 : 9) * 6);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    if (!low) {
      const p = g.attributes.position;
      const mid = (i: number) => (p.getX(i) + p.getX(i + 1)) * 0.5;
      expect(mid(14)).toBeLessThan(mid(2));
      expect(mid(26)).toBeGreaterThan(mid(2));
    }
    expect(g.attributes.position.getY(0)).toBeCloseTo(37.82);
    expect(g.attributes.position.getY(2)).toBeCloseTo(39.12);
    expect(g.attributes.color.getY(0)).toBeCloseTo(0.92 * (47 / 255) ** 2);
    expect(g.attributes.uv.getY(0)).toBe(0);
    expect(g.attributes.uv.getY(2)).toBeCloseTo(0.49);
    expect(mesh.material.map!.generateMipmaps).toBe(true);
    expect(mesh.material.customProgramCacheKey()).toMatch(/^sect\|.*sprays$/);
    expect(mesh.material.transparent).toBe(false);
  });

  it("varies and mirrors the branches without crossing an atlas seam in the shadow pass", () => {
    const uv = new Uint8Array(64 * 8);
    const variants = new Set<string>();
    for (let i = 0; i < 64; i++) {
      setNeedleUV(uv, i);
      const [x, y, right, root, left, tip, end, other] = uv.subarray(i * 8, i * 8 + 8);
      expect([left, root, end, other]).toEqual([x, y, right, tip]);
      expect([x < 128, y < 128]).toEqual([right < 128, tip < 128]);
      expect(tip - y).toBeGreaterThan(120);
      expect(Math.abs(right - x)).toBeGreaterThan(120);
      variants.add([x, y, right, tip].join(","));
    }
    expect(variants.size).toBe(8);
  });

  it("retains the area and gaps of every shoot as the fine needles merge in the mip chain", () => {
    const m = needleMaterial({ value: 0 });
    const other = needleMaterial({ value: 1 });
    expect(other.map).not.toBe(m.map);
    expect(other.map!.source).toBe(m.map!.source);
    expect(m.map!.version).toBeGreaterThan(0);
    const { data, width, height } = m.map!.image as { data: Uint8Array; width: number; height: number };
    expect([width, height]).toEqual([SPRAY_SIZE, SPRAY_SIZE]);
    const size = SPRAY_SIZE / 2;
    for (let tile = 0; tile < 4; tile++) {
      const start = (tile & 1) * size + (tile >> 1) * size * width;
      const pixels = new Float32Array(size ** 2);
      let overshoot = 0, wood = 0, needles = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const k = 4 * (start + y * width + x);
        const alpha = data[k + 3];
        // Empty texels must never carry colour into minified needles.
        overshoot = Math.max(overshoot, Math.max(data[k], data[k + 1], data[k + 2]) - alpha);
        if (alpha > 200 && data[k + 1] === 0) wood++;
        if (alpha > 200 && data[k + 1] > 120) needles++;
        pixels[y * size + x] = alpha / 255;
      }
      expect(overshoot).toBe(0);
      expect(wood).toBeGreaterThan(200);
      expect(needles).toBeGreaterThan(6000);
      for (let dim = size; dim >= 8; dim /= 2) {
        let count = 0;
        for (let i = 0; i < dim ** 2; i++) if (pixels[i] >= m.alphaTest) count++;
        expect(count / dim ** 2).toBeGreaterThan(.23);
        expect(count / dim ** 2).toBeLessThan(.44);
        for (let i = 0; i < dim ** 2 / 4; i++) {
          const k = 2 * i + dim * Math.floor(2 * i / dim);
          pixels[i] = (pixels[k] + pixels[k + 1] + pixels[k + dim] + pixels[k + dim + 1]) / 4;
        }
      }
    }
  });

  it("keeps the baked grade after the cutout and handles single-sample reflections", () => {
    const m = needleMaterial({ value: 0 });
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(m.alphaToCoverage).toBe(true);
    expect(shader.vertexShader).toContain("vNeedleP = (modelMatrix");
    const fs = shader.fragmentShader;
    expect(fs).not.toContain("#include <alphatest_fragment>");
    const cut = fs.indexOf("coverage < alphaTest");
    expect(fs.indexOf("fwidth( spray.a )")).toBeGreaterThan(0);
    expect(fs.indexOf("fwidth( spray.a )")).toBeLessThan(cut);
    expect(cut).toBeLessThan(fs.indexOf("sectGrade( sectTexel )"));
    for (const samples of [4, 0, 2]) {
      const renderer = { getRenderTarget: () => ({ samples }) };
      m.onBeforeRender(...[renderer] as unknown as Parameters<typeof m.onBeforeRender>);
      expect(shader.uniforms.uNeedleAA.value).toBe(samples > 0);
    }
  });
});
