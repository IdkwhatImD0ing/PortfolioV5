/**
 * Real reflections at the Heart-Mirror stop, on High and Medium (Low keeps the analytic sky and
 * disc, materials.ts): the mirror's face samples a cube map of its surroundings (probe.ts), and the
 * Still Pond samples a planar reflection of the scene (pond.ts). Both run only while the mirror's
 * area is drawn: the cube a face a frame when the mirror comes near and every few seconds while it
 * stays near, the pond only while its open water is on screen and near. Elsewhere in the flight
 * update() returns at its first test.
 *
 * Each pass draws the loaded sets with the sky, moon, cloud sea and grass (isolate.ts), soft edges
 * off (they read the main view's depth), and the samplers it writes into unbound from the materials
 * that read them: the pond's image while the pond is drawn, the mirror's cube while a face of it is.
 */
import { Frustum, Matrix4, Sphere, Vector2, Vector3, type PerspectiveCamera, type Scene, type Vector4, type WebGLRenderer } from "three";
import { BANK, bankRadius } from "@/lib/sect/still-pond";
import type { LoadedSet, PondReflection } from "../assets";
import { SECT_MIRROR, SOFT_DEPTH, type WaterUniforms } from "../materials";
import { isolateForReflection, reflectView } from "./isolate";
import { KoiMirror } from "./koi-mirror";
import { PondReuse, REFLECT, type ReflectTier } from "./plan";
import { PondReflector, type PondImage } from "./pond";
import { MirrorProbe } from "./probe";
import { advancePondSurface } from "./pond-surface";
import type { SpanTimer } from "./timer";

/** Called only after the regular click picker has rejected drags, obscured
 * hot spots and taps on controls. Reject lotus pads and the bank itself. */
export function tapPond(sets: readonly LoadedSet[], point: Vector3): boolean {
  const pond = sets.find((s) => s.drawn && !s.dropped && !s.freed && s.pond)?.pond;
  if (!pond || Math.abs(point.y - pond.level) > 0.016) return false;
  const dx = point.x - BANK.x, dz = point.z - BANK.z;
  if (Math.hypot(dx, dz) >= bankRadius(Math.atan2(dz, dx)) - 0.18) return false;
  const now = pond.uniforms[0]?.uWaterTime.value as number;
  if (!(now > 0)) return false;
  for (const u of pond.uniforms) (u.uPondTap.value as Vector3).set(point.x, point.z, now);
  return true;
}

export interface ReflectFrame {
  gl: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** The canvas's sets (global and chunks). */
  sets: readonly LoadedSet[];
  /** The ripples' clock (s; 0 with reduced motion). */
  time: number;
  /** performance.now() and the frame's length (ms). */
  now: number;
  dt: number;
  /** What else changes what a capture sees (the quality step). */
  quality: string;
  /**
   * The quality ladder has stepped down to drawing the other areas as stand-ins (a device short of
   * time): the pond keeps its analytic reflection, which costs no second scene render.
   */
  lean: boolean;
  /** Fast travel's ink covers the view: a finished capture shows at once instead of fading in. */
  snap?: boolean;
}

/** What the last update did (the debug probe shows it). */
export interface ReflectStatus {
  tier: ReflectTier;
  /** The pond's reflection was rendered, and its texels. */
  pond: boolean;
  pondTexels: number;
  /** The cube face captured (-1: none), whether a whole capture exists, and its fade. */
  face: number;
  complete: boolean;
  fade: number;
  /** Main-thread time of this frame's passes (ms). */
  cpuMs: number;
  /** The targets hold GPU memory (released while the mirror's area is not loaded). */
  allocated: boolean;
  /**
   * The mirror's area is drawn and its cube is being captured, or the capture is still fading in:
   * fast travel's ink waits for it (lib/sect/settle.ts).
   */
  settling: boolean;
}

export class SectReflections {
  private readonly planar: PondReflector;
  private readonly probe: MirrorProbe;
  private readonly koi?: KoiMirror;
  /** Pond uniforms pointed at the planar image last frame. */
  private readonly fed = new Set<WaterUniforms>();
  private readonly drawing = new Vector2();
  private readonly frustum = new Frustum();
  private readonly viewProj = new Matrix4();
  private readonly mirrorAt = new Vector3();
  private readonly mirrorSphere = new Sphere();
  /** Camera and projection matrices at the last update that found the pond's area drawn (rest or motion). */
  private readonly lastPose = new Float64Array(32);
  private hasPose = false;
  private readonly reuse = new PondReuse();
  /** GPU time of the passes (?debug=1 only). */
  timer: SpanTimer | null = null;
  /** Inspection switches for the big pond, sky mirror and small pools. */
  readonly enabled = { pond: true, mirror: true, pools: true };
  readonly status: ReflectStatus;

  constructor(readonly tier: ReflectTier) {
    this.planar = new PondReflector(REFLECT.pond.scale[tier]);
    this.probe = new MirrorProbe(REFLECT.mirror.size[tier]);
    if (tier === "high") this.koi = new KoiMirror();
    this.status = { tier, pond: false, pondTexels: 0, face: -1, complete: false, fade: 0, cpuMs: 0, allocated: false, settling: false };
  }

  update(f: ReflectFrame): ReflectStatus {
    this.koi?.update(f,this.enabled.pools,this.timer);
    const st = this.status;
    st.pond = false;
    st.pondTexels = 0;
    st.face = -1;
    st.cpuMs = 0;
    st.settling = false;
    // Last frame's pond reads the analytic path again unless it is rendered below.
    for (const u of this.fed) {
      u.uHasReflect.value = 0;
      u.tReflect.value = null;
    }
    this.fed.clear();
    let pond: PondReflection | null = null;
    let loaded = false;
    for (const s of f.sets) {
      if (!s.pond || s.dropped || s.freed) continue;
      loaded = true;
      if (s.drawn) {
        pond = s.pond;
        break;
      }
    }
    // Away from the mirror's area the targets give their GPU memory back; a later visit captures again.
    if (!loaded && st.allocated) this.release();
    if (!pond) {
      this.reuse.invalidate();
      this.hasPose = false;
      return st;
    }
    const still = this.settlePose(f.camera);
    const mirror = pond.mirror;
    this.viewProj.multiplyMatrices(f.camera.projectionMatrix, f.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    let face = -1;
    if (mirror && this.enabled.mirror) {
      // The first capture as soon as the mirror is within reach (before it is on screen); fresh ones
      // only near its stop while it is on screen.
      this.mirrorAt.fromArray(mirror.center);
      this.mirrorSphere.set(this.mirrorAt, mirror.radius * 1.5);
      const d = f.camera.position.distanceTo(this.mirrorAt);
      const near = this.probe.schedule.complete
        ? d < REFLECT.mirror.refreshDistance && this.frustum.intersectsSphere(this.mirrorSphere)
        : d < REFLECT.mirror.maxDistance;
      // The probe sees the same distant silhouettes when a full area
      // arrives. Repeating all six faces on every arrival stalls the flight.
      const signature = near ? f.quality : "";
      const sched = this.probe.schedule;
      face = sched.next(f.now, near, signature, f.dt, f.snap === true, !still);
      st.settling = sched.face >= 0 || face >= 0 || (sched.complete && sched.fade < 1);
    }
    let img: PondImage | null = null;
    const distance = pond.box.distanceToPoint(f.camera.position);
    const visible = distance <= REFLECT.pond.maxDistance && this.frustum.intersectsBox(pond.box);
    if (visible && distance <= 130) advancePondSurface(pond, f.time);
    if (this.enabled.pond && !f.lean && visible) {
      f.gl.getDrawingBufferSize(this.drawing);
      img = this.planar.aim(f.camera, { level: pond.level, min: pond.water.min, max: pond.water.max }, this.drawing);
    }
    // Medium at rest reuses the last image two idle renders in three (High renders every frame).
    let drawPond = false;
    if (img) {
      const key = `${f.sets.map((s) => (s.drawn ? s.id : "")).join(",")}|${f.quality}|${this.drawing.x}x${this.drawing.y}|${img.texels}`;
      drawPond = this.reuse.shouldRender(key, still, this.tier === "mid");
    } else {
      this.reuse.invalidate();
    }
    if (img && !drawPond && face < 0) {
      this.bindPond(pond, img, f.time);
      this.applyMirror(pond);
    } else if (face >= 0 || drawPond) {
      const t0 = performance.now();
      st.allocated = true;
      // Matrices once for both passes (three would update the whole scene graph for each).
      f.scene.updateMatrixWorld();
      const autoUpdate = f.scene.matrixWorldAutoUpdate;
      f.scene.matrixWorldAutoUpdate = false;
      const hadDepth = SOFT_DEPTH.uHasDepth.value;
      SOFT_DEPTH.uHasDepth.value = 0;
      try {
        if (face >= 0 && mirror) {
          const restore = isolateForReflection(f.scene, reflectView(f.sets, pond, REFLECT.mirror.view[this.tier], mirror.hide));
          try {
            this.capture(f, pond, face);
          } finally {
            restore();
          }
        }
        this.applyMirror(pond);
        if (img && drawPond) {
          const restore = isolateForReflection(f.scene, reflectView(f.sets, pond, REFLECT.pond.view));
          try {
            this.renderPond(f, pond, img);
          } finally {
            restore();
          }
        } else if (img) {
          this.bindPond(pond, img, f.time);
        }
      } finally {
        SOFT_DEPTH.uHasDepth.value = hadDepth;
        f.scene.matrixWorldAutoUpdate = autoUpdate;
        st.cpuMs = performance.now() - t0;
      }
    } else {
      this.applyMirror(pond);
    }
    st.face = face;
    st.complete = this.probe.schedule.complete;
    st.fade = this.probe.schedule.fade;
    return st;
  }

  /** One cube face, with the face and its ring hidden, the pond showing only its sky, the cube unbound. */
  private capture(f: ReflectFrame, pond: PondReflection, face: number): void {
    const mirror = pond.mirror!;
    const discs = pond.uniforms.map((u) => u.uDiscR.value as number);
    for (const u of pond.uniforms) u.uDiscR.value = 0;
    SECT_MIRROR.tSectMirrorEnv.value = null;
    this.timer?.begin("mirror");
    try {
      this.probe.renderFace(f.gl, f.scene, { x: mirror.capture[0], y: mirror.capture[1], z: mirror.capture[2] }, face);
    } finally {
      this.timer?.end();
      pond.uniforms.forEach((u, i) => (u.uDiscR.value = discs[i]));
    }
  }

  /** The face reads the cube once a whole capture exists, faded in. */
  private applyMirror(pond: PondReflection): void {
    const mirror = pond.mirror;
    const s = this.probe.schedule;
    if (!mirror || !s.complete || !this.enabled.mirror) {
      SECT_MIRROR.uSectMirrorEnvOn.value = 0;
      SECT_MIRROR.tSectMirrorEnv.value = null;
      return;
    }
    SECT_MIRROR.tSectMirrorEnv.value = this.probe.target.texture;
    SECT_MIRROR.uSectMirrorEnvOn.value = s.fade;
    SECT_MIRROR.uSectMirrorEnvP.value.fromArray(mirror.capture);
    SECT_MIRROR.uSectMirrorEnvC.value.fromArray(mirror.center);
    SECT_MIRROR.uSectMirrorEnvN.value.fromArray(mirror.normal);
    SECT_MIRROR.uSectMirrorEnvR.value = mirror.radius;
  }

  private renderPond(f: ReflectFrame, pond: PondReflection, img: PondImage): void {
    this.timer?.begin("pond");
    try {
      this.planar.draw(f.gl, f.scene);
    } finally {
      this.timer?.end();
    }
    this.bindPond(pond, img, f.time);
    this.status.pond = true;
    this.status.pondTexels = img.texels;
  }

  /** The water reads the planar image (this frame's, or the last one kept) and its ripples' clock advances. */
  private bindPond(pond: PondReflection, img: PondImage, time: number): void {
    for (const u of pond.uniforms) {
      u.uHasReflect.value = 1;
      u.tReflect.value = this.planar.target.texture;
      (u.uReflectMatrix.value as Matrix4).copy(img.matrix);
      (u.uReflectClamp.value as Vector4).copy(img.clamp);
      (u.uReflectTexel.value as Vector2).copy(img.texel);
      u.uWaterTime.value = time;
      this.fed.add(u);
    }
  }

  /** True when the camera's pose and projection are exactly what they were at the last call. */
  private settlePose(camera: PerspectiveCamera): boolean {
    camera.updateMatrixWorld();
    const a = camera.matrixWorld.elements;
    const b = camera.projectionMatrix.elements;
    let same = this.hasPose;
    for (let i = 0; i < 16; i++) {
      if (this.lastPose[i] !== a[i] || this.lastPose[16 + i] !== b[i]) same = false;
      this.lastPose[i] = a[i];
      this.lastPose[16 + i] = b[i];
    }
    this.hasPose = true;
    return same;
  }

  /** Frees both targets' GPU memory (three allocates them again on their next use). */
  private release(): void {
    if (SECT_MIRROR.tSectMirrorEnv.value === this.probe.target.texture) SECT_MIRROR.tSectMirrorEnv.value = null;
    SECT_MIRROR.uSectMirrorEnvOn.value = 0;
    this.probe.schedule.reset();
    this.planar.target.dispose();
    this.probe.target.dispose();
    this.status.allocated = false;
    this.reuse.invalidate();
    // update() returns early from here on, so the debug status says now that the capture is gone.
    this.status.complete = false;
    this.status.fade = 0;
  }

  dispose(): void {
    for (const u of this.fed) {
      u.uHasReflect.value = 0;
      u.tReflect.value = null;
    }
    this.fed.clear();
    if (SECT_MIRROR.tSectMirrorEnv.value === this.probe.target.texture) SECT_MIRROR.tSectMirrorEnv.value = null;
    SECT_MIRROR.uSectMirrorEnvOn.value = 0;
    this.koi?.dispose();
    this.planar.dispose();
    this.probe.dispose();
  }
}
