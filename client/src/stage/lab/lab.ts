/// <reference types="@webgpu/types" />
import { sampleCamera } from "../../lib/sect/camera-path";
import { Collision } from "../../lib/sect/collision";
import type { HotspotInfo } from "../../lib/sect/types";
import { ANSWERS, answerOf } from "../scene/answers";
import { momentAt } from "../scene/day";
import { pushOf } from "../scene/kicks";
import { createSolids } from "../scene/meta";
import { openWater, poked, strokedCloud } from "../scene/poke";
import { turnOn, type WheelClock } from "../scene/wheel";
import type { SceneIndex } from "../scene/types";
import { HIGH, Stage, type Moment, type Pose, type StageQuality } from "../stage";
import { rotate, type Vec3 } from "../gpu/math";
import { LOW } from "../quality";

/**
 * A bare page for looking at the stage: no interface, any point of the path, any turn of the head.
 * Driven by scripts/stage/lab.mjs. Not part of the site.
 */
interface CameraFile {
  frames: { f: number; p: Vec3; q: [number, number, number, number]; fovY: number }[];
}
const params = new URLSearchParams(location.search);
const base = params.get("scene") ?? "/out/spike/";

function turned(q: number[], yaw: number, pitch: number): number[] {
  const mul = (a: number[], b: number[]) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const y = (yaw * Math.PI) / 360;
  const x = (pitch * Math.PI) / 360;
  return mul(mul(q, [0, Math.sin(y), 0, Math.cos(y)]), [Math.sin(x), 0, 0, Math.cos(x)]);
}

async function main() {
  const canvas = document.querySelector("canvas")!;
  const t0 = performance.now();
  // The level for phones, on no more than every WebGPU browser has: the folder low-packs.mjs wrote its copies to.
  const low = params.get("low");
  const [index, camera] = await Promise.all([
    fetch(`${low ?? base}scene.json`).then((r) => r.json() as Promise<SceneIndex>),
    fetch("/public/sect/stage/camera.json").then((r) => r.json() as Promise<CameraFile>),
  ]);
  if (low) index.packs = index.packs.map((p) => (p.low ? { ...p, ...p.low, file: `${low}${p.low.file}` } : p));
  // --leave isle-dawn: without these packs, as the page has it on some screens.
  const leave = params.get("leave")?.split(",") ?? [];
  index.packs = index.packs.filter((p) => !leave.includes(p.id));
  const quality: StageQuality = low ? structuredClone(LOW) : { ...HIGH, renderScale: Number(params.get("rs") ?? 1), air: (params.get("air") as StageQuality["air"]) ?? "high" };
  const stage = await Stage.create(canvas, index, base, { debug: true, quality, bare: !!low });
  if (!stage) throw new Error("no WebGPU");
  const errors: string[] = [];
  stage.gpu.device.onuncapturederror = (e) => {
    if (errors.length < 12) errors.push(e.error.message);
    console.error(e.error.message);
  };
  const prepared = performance.now();
  stage.resize(Number(params.get("w") ?? 1600), Number(params.get("h") ?? 900));
  const poseAt = (f: number, yaw = 0, pitch = 0, up = 0): Pose => {
    const a = sampleCamera(camera.frames, f);
    return { position: a.p.map((v, i) => v + (i === 1 ? up : 0)) as Vec3, quaternion: turned(a.q, yaw, pitch), fovY: a.fovY };
  };
  const loads = [...index.packs.map((p) => stage.loader.loadPack(p.id)), ...index.textures.map((t) => stage.loader.loadTexture(t))];
  let loaded = false;
  Promise.all(loads).then(() => (loaded = true));
  while (!loaded) {
    stage.loader.pump(30);
    await new Promise((r) => setTimeout(r, 0));
  }
  const ready = performance.now();
  let clock = 0;
  /**
   * What a visitor does during a film: seconds from its start, then a tap on a thing, or a stroke or a click of the pointer.
   * `picture`: point and to are places on the picture (0 to 1, from the top left), not in the world.
   */
  type Act = { at: number; tap?: string; click?: boolean; picture?: boolean; point: Vec3; to?: Vec3; lasts?: number };
  let acts: Act[] = [];
  let actsFrom = 0;
  /** The forge's wheel as the page keeps it, once there is something that may push it. */
  let wheel: WheelClock | null = null;
  let stirred = -1;
  let solids: ReturnType<typeof createSolids> = () => null;
  const act = (before: number, pose: Pose, f: number) => {
    const eye = pose.position;
    const tan = Math.tan((pose.fovY * Math.PI) / 360);
    const toward = (a: Act, p: Vec3): Vec3 => {
      const d = a.picture ? rotate(pose.quaternion, [(p[0] * 2 - 1) * tan * (stage.targets.outWidth / stage.targets.outHeight), (1 - p[1] * 2) * tan, -1]) : p.map((v, i) => v - eye[i]);
      return d.map((v) => v / Math.hypot(...d)) as Vec3;
    };
    for (const a of acts) {
      const [was, now] = [before - actsFrom - a.at, clock - actsFrom - a.at];
      if (a.tap && was < 0 && now >= 0) {
        const name = ANSWERS.some((x) => x.name === a.tap) ? a.tap : answerOf(a.tap)?.name;
        if (name) stage.answer(name, a.point);
        else stage.touchWater(a.point[0], a.point[2]);
      }
      const k = now / (a.lasts ?? 1);
      const click = a.click && was < 0 && now >= 0;
      // The page tells the scene of a pointer at most every 60 ms (hotspot-pointer.ts).
      const moves = a.to && k >= 0 && k <= 1 && (clock - stirred > 0.058 || clock < stirred);
      if (!click && !moves) continue;
      const dir = toward(a, a.to ? (a.point.map((v, i) => v + (a.to![i] - v) * k) as Vec3) : a.point);
      // As StageScene.stir and poke.
      const solid = solids(eye, dir)?.distance ?? Infinity;
      if (moves) {
        stirred = clock;
        stage.breathe(eye, dir, strokedCloud(eye, dir, solid, f));
        const wet = openWater(eye, dir, solid);
        if (wet) stage.stir(wet[0], wet[2], 0.5);
        continue;
      }
      const hit = poked(eye, dir, solid, f);
      if ("water" in hit) stage.touchWater(hit.water[0], hit.water[2]);
      else stage.answer(hit.name, hit.at);
    }
  };
  let creep = 0;
  let ahead = 0;
  let lastStep = 0;
  const api = {
    stage,
    errors,
    timing: { prepared: prepared - t0, ready: ready - t0, bytes: stage.loader.bytes },
    poseAt,
    /** Draws `settle` frames standing still, 1/60 s apart, and waits for the card. */
    async shoot(f: number, o: { glow?: { center: Vec3; size: Vec3; amount: number }[]; touch?: [number, number]; yaw?: number; pitch?: number; up?: number; settle?: number; moment?: Partial<Moment>; pose?: Pose; fov?: number; ahead?: number } = {}) {
      stage.cut();
      stage.glows = o.glow ?? [];
      const pose = o.pose ?? poseAt(f, o.yaw, o.pitch, o.up);
      if (o.fov) pose.fovY = o.fov;
      for (let i = 0; i < (o.settle ?? 48); i++) {
        clock += 1 / 60;
        stage.render(pose, { ...momentAt(f, o.ahead), ...o.moment }, f, clock);
        if (o.touch && i === 8) stage.touchWater(...o.touch);
        if (i % 8 === 7) await stage.gpu.queue.onSubmittedWorkDone();
        await new Promise((r) => requestAnimationFrame(r));
      }
      await stage.gpu.queue.onSubmittedWorkDone();
      return { counts: Array.from(await stage.readCounts()), ms: Object.fromEntries(stage.timers.ms) };
    },
    /** Draws `n` frames in flight, `step` path positions apart, without a cut, and stops on the last one. */
    async walk(from: number, step: number, n: number, o: { yaw?: number; pitch?: number } = {}) {
      for (let i = 0; i < n; i++) {
        clock += 1 / 60;
        const f = from + step * i;
        stage.render(poseAt(f, o.yaw, o.pitch), momentAt(f), f, clock);
        await new Promise((r) => requestAnimationFrame(r));
      }
      await stage.gpu.queue.onSubmittedWorkDone();
    },
    /** Sets the clock wind, water and clouds run by, so a film made in parts joins up. */
    setClock: (seconds: number) => void (clock = seconds),
    async setActs(list: Act[]) {
      const [meta, shapes] = await Promise.all([fetch(`${base}meta.json`).then((r) => r.json()), fetch(`${base}collision.bin`).then((r) => r.arrayBuffer())]);
      solids = createSolids((meta as { hotspots: HotspotInfo[] }).hotspots, new Collision(shapes));
      acts = list;
      actsFrom = clock;
      wheel = { seconds: clock, pace: 1 };
    },
    /** The day goes on while the view rests, so many path frames a second (scene/day.ts, DRIFT). For films and --steady. */
    setCreep: (rate: number) => void ((creep = rate), (ahead = 0)),
    /** The view at rest with the clock standing still. */
    async settleAt(f: number, frames: number, moment: Partial<Moment> = {}) {
      stage.cut();
      for (let i = 0; i < frames; i++) {
        stage.render(poseAt(f), { ...momentAt(f), ...moment }, f, clock);
        if (i % 8 === 7) await stage.gpu.queue.onSubmittedWorkDone();
        await new Promise((r) => requestAnimationFrame(r));
      }
      await stage.gpu.queue.onSubmittedWorkDone();
    },
    /** Exactly one frame, `dt` seconds after the last one, without a cut. */
    async tick(f: number, dt: number, o: { yaw?: number; pitch?: number; moment?: Partial<Moment>; pose?: Pose } = {}) {
      clock += dt;
      ahead += creep * dt;
      stage.render(o.pose ?? poseAt(f, o.yaw, o.pitch), { ...momentAt(f, ahead), ...o.moment }, f, clock);
      await new Promise((r) => requestAnimationFrame(r));
      await stage.gpu.queue.onSubmittedWorkDone();
    },
    /** One picture of a film: a few frames of 1/60 s ending at this point of the path. */
    async step(f: number, frames: number, moment: Partial<Moment> = {}, yaw = 0, pitch = 0) {
      const start = lastStep || f;
      for (let i = 1; i <= frames; i++) {
        clock += 1 / 60;
        ahead += creep / 60;
        const at = start + ((f - start) * i) / frames;
        const pose = poseAt(at, yaw, pitch);
        act(clock - 1 / 60, pose, at);
        if (wheel) stage.wheel = (wheel = turnOn(wheel, 1 / 60, false, pushOf(stage.touches.hands(clock)))).seconds;
        stage.render(pose, { ...momentAt(at, ahead), ...moment }, at, clock);
        await new Promise((r) => requestAnimationFrame(r));
      }
      lastStep = f;
      await stage.gpu.queue.onSubmittedWorkDone();
    },
    /** Card time of each pass at rest: the lower quartile of `n` frames, so that what else runs on the card says little. `tap`: while this answers. */
    async cost(f: number, n: number, tap?: { name: string; point: Vec3 }) {
      await api.shoot(f, { settle: 24 });
      const seen = new Map<string, number[]>();
      actsFrom = clock;
      for (let i = 0; i < n; i++) {
        clock += 1 / 60;
        if (tap && i % 100 === 0) stage.answer(tap.name, tap.point);
        act(clock - 1 / 60, poseAt(f), f);
        stage.render(poseAt(f), momentAt(f), f, clock);
        // Kept busy: a card that waits between frames slows its clock, and every pass seems to take longer.
        if (i % 6 === 5) await stage.gpu.queue.onSubmittedWorkDone();
        await new Promise((r) => requestAnimationFrame(r));
        if (i < n * 0.4) continue;
        for (const [k, ms] of stage.timers.ms) seen.set(k, [...(seen.get(k) ?? []), ms]);
      }
      return Object.fromEntries([...seen].map(([k, v]) => [k, v.sort((a, b) => a - b)[v.length >> 2]]));
    },
    /** Flies from one path position to another as fast as the page can draw and reports the times. */
    /** What the culling counted at each picture of a flight: `runs, solid, leaf, hidden, solid triangles, leaf triangles`. */
    async count(from: number, to: number, frames: number) {
      const rows: number[][] = [];
      for (let i = 0; i < frames; i++) {
        clock += 1 / 60;
        const f = from + ((to - from) * i) / (frames - 1);
        stage.render(poseAt(f), momentAt(f), f, clock);
        const c = await stage.readCounts();
        rows.push([Number(f.toFixed(2)), c[0], c[1], c[2], c[3], Math.round(c[4] / 3), Math.round(c[5] / 3)]);
      }
      return rows;
    },
    async fly(from: number, to: number, frames: number) {
      const cpu: number[] = [];
      const gaps: number[] = [];
      stage.timers.history.length = 0;
      let last = performance.now();
      for (let i = 0; i < frames; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const a = performance.now();
        gaps.push(a - last);
        last = a;
        clock += 1 / 60;
        const f = from + ((to - from) * i) / (frames - 1);
        stage.render(poseAt(f), momentAt(f), f, clock);
        cpu.push(performance.now() - a);
      }
      await stage.gpu.queue.onSubmittedWorkDone();
      await new Promise((r) => setTimeout(r, 100));
      const q = (v: number[]) => {
        const s = [...v].sort((x, y) => x - y);
        const at = (p: number) => Number(s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2));
        return { median: at(0.5), p95: at(0.95), worst: at(1) };
      };
      // Where it stuck: the longest pauses, with the place on the path.
      const slow = gaps
        .map((ms, i) => ({ at: Math.round(from + ((to - from) * i) / (frames - 1)), ms: Math.round(ms), cpu: Math.round(cpu[i - 1] ?? 0) }))
        .slice(2)
        .sort((x, y) => y.ms - x.ms)
        .slice(0, 12);
      return { cpu: q(cpu), gap: q(gaps.slice(2)), gpu: q(stage.timers.history), slow };
    },
  };
  (window as unknown as { lab: typeof api }).lab = api;
  document.body.dataset.ready = "1";
}
main().catch((e) => {
  console.error(e);
  document.body.dataset.failed = String(e?.stack ?? e);
});
