import { describe, expect, it, afterEach, vi } from "vitest";
import {
  DepthTexture, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget,
  type ShaderMaterial, type WebGLRenderer,
} from "three";
import type { SectMeta } from "@/lib/sect/types";
import type { LoadedSet } from "../assets";
import { exposurePattern, keepExposure, SprayExposure, temporalDesktop } from "./temporal";
import { TurningFrames } from "./shutter-rigid";
import { ExposurePass, TemporalResolve } from "./shutter";

const meta = {
  waterfalls: [{ name: "abode.waterfall.sheet", size: [4, 12, 4], lip: [0, 6, -10], foot: [0, -6, -10] }],
  fires: [{ id: "forge.fire.ding", position: [0, -1, -4], width: 1.4, height: 1.5 }],
} as unknown as SectMeta;

function setup() {
  const camera = new PerspectiveCamera(60, 16 / 9, .07, 1400);
  const source = new ExposurePass(camera);
  const resolve = new TemporalResolve(camera, () => source);
  const pass = (resolve as unknown as { pass: { fullscreenMaterial: ShaderMaterial } }).pass;
  const uniforms = pass.fullscreenMaterial.uniforms;
  const input = new WebGLRenderTarget(1, 1), output = new WebGLRenderTarget(1, 1);
  const targets: (WebGLRenderTarget | null)[] = [];
  const gl = {
    setRenderTarget(t: WebGLRenderTarget | null) { targets.push(t); },
    render() {},
  } as unknown as WebGLRenderer;
  source.setDepthTexture(new DepthTexture(1, 1));
  let w = 0, h = 0;
  function resize(width: number, height: number) {
    w = width;
    h = height;
    input.setSize(w, h);
    output.setSize(w, h);
    source.setSize(w, h);
    resolve.setSize(w, h);
  }
  function render(reduced = false, dt = 1 / 60) {
    camera.updateMatrixWorld();
    resolve.observe([], meta, 117, reduced, dt, w, h);
    resolve.offset(w, h);
    try {
      source.render(gl, input, output, dt);
      resolve.render(gl, input, output, dt);
    } finally {
      resolve.restore();
    }
  }
  resize(1600, 900);
  return { camera, source, resolve, uniforms, resize, render, targets, output };
}

describe("flight exposures", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("samples air once in every depth stratum, falling back to cell centres without temporal sampling", () => {
    const { source, resolve, render, resize } = setup();
    expect(source.cloudPhase).toBe(.5);
    for (const [w,h,count] of [[1600,900,4],[2560,1440,2]]) {
      resize(w,h);
      const phases: number[] = [];
      for (let i = 0; i < count; ++i) {
        render();
        phases.push(source.cloudPhase);
      }
      expect(phases.sort()).toEqual(Array.from({ length: count }, (_, i) => (i + .5) / count));
    }
    resolve.active = false;
    render();
    expect(source.cloudPhase).toBe(.5);
    resolve.dispose();
    source.dispose();
  });

  it("uses a centered, nonrepeating pattern, within 96 MiB including the resolve", () => {
    for (const [w, h, n] of [[1600, 900, 4], [1920, 1080, 4], [2560, 1440, 2], [2048, 2048, 2]]) {
      const p = exposurePattern(w, h)!;
      expect(p).toHaveLength(n);
      expect((1 + n) * w * h * 8).toBeLessThanOrEqual(96 * 1024 * 1024);
      for (const k of [0, 1]) {
        expect(new Set(p.map(x => x[k])).size).toBe(n);
        expect(p.reduce((a, v) => a + v[k], 0)).toBe(0);
        expect(p.every(q => Math.abs(q[k]) < 4)).toBe(true);
      }
    }
    expect(exposurePattern(3840, 2160)).toBeNull();
    expect(exposurePattern(2048, 2049)).toBeNull();
    expect(exposurePattern(1, 1)).toBeNull();
  });

  it("avoids the extra passes on touch screens, low memory, diagnostic and lower tiers", () => {
    const browser = (search: string, matches: boolean, cores: number, gb: number) => {
      vi.stubGlobal("window", { location: { search }, matchMedia: () => ({ matches }) });
      vi.stubGlobal("navigator", { deviceMemory: gb, hardwareConcurrency: cores });
    };
    browser("", true, 8, 8);
    expect(temporalDesktop(4, false)).toBe(true);
    browser("", true, 16, 4);
    expect(temporalDesktop(4, false)).toBe(false);
    browser("", false, 12, 16);
    expect(temporalDesktop(4, false)).toBe(false);
    browser("", true, 4, 16);
    expect(temporalDesktop(4, false)).toBe(false);
    browser("?taa=0", true, 16, 16);
    expect(temporalDesktop(4, false)).toBe(false);
    browser("?taa=1", false, 4, 4);
    expect(temporalDesktop(4, false)).toBe(true);
    expect(temporalDesktop(4, true)).toBe(false);
    expect(temporalDesktop(0, false)).toBe(false);
  });

  it("keeps a still reduced-motion frame across a sleep and discards cuts and motion switches", () => {
    expect(keepExposure(.5, true, true, false)).toBe(true);
    expect(keepExposure(.5, false, true, false)).toBe(false);
    expect(keepExposure(.5, true, false, false)).toBe(false);
    expect(keepExposure(.016, true, true, true)).toBe(false);
    expect(keepExposure(.016, false, false, false)).toBe(true);
  });

  it("restores the exact asymmetric portrait projection and inverse, including on failure", () => {
    const { camera, resolve } = setup();
    camera.setViewOffset(942, 1710, 33, 4, 810, 1600);
    const lens = camera.projectionMatrix.clone(), inv = camera.projectionMatrixInverse.clone();
    const sample = new Vector3(2, .5, -21);
    const ref = sample.clone().project(camera);
    try {
      expect(resolve.offset(810, 1600)).toBe(true);
      const xy = sample.clone().project(camera);
      expect((xy.x - ref.x) * 405).toBeCloseTo(3 / 8, 9);
      expect((xy.y - ref.y) * 800).toBeCloseTo(-1 / 8, 9);
      expect(xy.unproject(camera).distanceTo(sample)).toBeLessThan(1e-10);
      throw new Error("shader failure");
    } catch (e) {
      expect((e as Error).message).toBe("shader failure");
    } finally {
      resolve.restore();
      resolve.restore();
    }
    expect(camera.projectionMatrix.equals(lens)).toBe(true);
    expect(camera.projectionMatrixInverse.equals(inv)).toBe(true);
  });

  it("keeps past lighting out of the new world draw, restores the lens, and reads each older frame once", () => {
    const { render, uniforms: u, source, camera, targets, output } = setup();
    const lens = camera.projectionMatrix.clone();
    for (let i = 0; i < 6; i++) {
      render();
      const n = i % 4;
      expect(camera.projectionMatrix.equals(lens)).toBe(true);
      expect(source.slot).toBe(n);
      expect(u.uSteady.value).toBe(i >= 3);
      expect(u.uFrames.value).toBe(Math.min(i, 3));
      expect(u.tFrame.value).toBe(source.frames[n].texture);
      if (i >= 3) {
        expect(u.tA.value).toBe(source.frames[(n + 3) % 4].texture);
        expect(u.tB.value).toBe(source.frames[(n + 2) % 4].texture);
        expect(u.tC.value).toBe(source.frames[(n + 1) % 4].texture);
      }
      expect(targets[3*i]).toBe(source.frames[n]);
      expect(targets[3*i+1]?.texture.name).toBe("SectFlight.Exposure4");
      expect(targets[3*i+2]).toBe(output);
    }
    camera.position.x = .4;
    render();
    expect(u.uSteady.value).toBe(false);
    render(false, .4);
    expect(u.uFrames.value).toBe(0);
    render(true);
    expect(u.uFrames.value).toBe(0);
    render(true, .5);
    expect(u.uFrames.value).toBe(1);
  });

  it("invalidates history when resized or taken off the top rung and releases the five targets", () => {
    const { resize, render, source, resolve, targets, uniforms: u } = setup();
    for (let i = 0; i < 4; i++) render();
    resize(2560, 1440);
    expect(source.slot).toBe(-1);
    render();
    expect(u.uFrames.value).toBe(0);
    render();
    expect(u.uFrames.value).toBe(1);
    expect(u.uSteady.value).toBe(true);
    expect(u.uSize.value.toArray()).toEqual([2560, 1440]);
    resolve.active = false;
    render();
    expect(source.count).toBe(0);
    resolve.active = true;
    render();
    expect(u.uFrames.value).toBe(0);
    const disposed = vi.fn();
    for (const t of [...source.frames, targets[1]!]) t.addEventListener("dispose", disposed);
    source.dispose();
    resolve.dispose();
    expect(disposed).toHaveBeenCalledTimes(5);
  });
});

describe("local motion in the live scene", () => {
  it("tracks turning and bobbing together through the angular wrap, without moving the background", () => {
    const t = new TurningFrames(), u = t.uniforms;
    const views = [0, 1, 2, 3].map(k => new Matrix4().makeTranslation(k, k, k));
    const box = { c: [0, 2, 3], s: [1, 2, 3] };
    const ring = { name: "forge.ring", angle: 2 * Math.PI - .01, axis: new Vector3(0, 1, 0), groups: [{ box }] };
    const s = { ready: true, drawn: true, id: "forge", idle: { rigid: [ring] } } as unknown as LoadedSet;
    t.observe([s], 352, false);
    t.capture(0, views, 4);
    expect(u.uParts.value).toBe(0);
    box.c = [.125, 1.75, 2.5];
    ring.angle = .01;
    t.capture(1, views, 4);
    expect(u.uParts.value).toBe(1);
    expect(u.uTurn.value[0].x).toBeCloseTo(Math.sin(-.02), 8);
    expect(u.uTurn.value[0].y).toBeCloseTo(1 - Math.cos(-.02), 8);
    expect([...u.uStep.value.slice(0, 3)]).toEqual([-.125, .25, .5]);
    expect(u.uHalfBox.value[0]).toBeCloseTo(.535);
    expect(u.uPastLens.value[0].equals(views[0])).toBe(true);
    expect(u.uUnproject.value.equals(views[1].clone().invert())).toBe(true);
    for (const [frame, still, drawn] of [[100, false, true], [352, true, true], [352, false, false]] as const) {
      t.observe([{ ...s, drawn }], frame, still);
      t.capture(2, views, 4);
      expect(u.uParts.value).toBe(0);
    }
  });

  it("shortens exposure only over the projected fire or waterfall, using actual frame durations", () => {
    const s = new SprayExposure();
    const camera = new PerspectiveCamera(90, 2, .1, 100);
    s.set(meta, 1380, false, .012, camera, 1000, 500);
    s.set(meta, 1380, false, .020, camera, 1000, 500);
    s.set(meta, 1380, false, .017, camera, 1000, 500);
    expect(s.a.x).toBeCloseTo(500);
    expect(s.a.y).toBeCloseTo(400);
    expect(s.b.y).toBeCloseTo(100);
    expect(s.a.z).toBeCloseTo(69);
    expect(s.b.z).toBeCloseTo(100);
    expect(s.retention.x).toBeCloseTo(Math.exp(-44 * .017));
    expect(s.retention.y).toBeCloseTo(Math.exp(-44 * .037));
    expect(s.retention.z).toBeCloseTo(Math.exp(-44 * .049));
    s.set(meta, 352, false, .025, camera, 1000, 500);
    expect(s.a.z).toBeGreaterThan(0);
    s.set(meta, 352, true, .025, camera, 1000, 500);
    expect(s.a.z).toBe(0);
    s.set(meta, 217, false, .025, camera, 1000, 500);
    expect(s.a.z).toBe(0);
    camera.rotateY(Math.PI);
    camera.updateMatrixWorld();
    s.set(meta, 1380, false, .025, camera, 1000, 500);
    expect(s.a.z).toBe(0);
  });
});
