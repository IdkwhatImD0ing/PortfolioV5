/**
 * Limit motion filtering to the top desktop tier. Four independent
 * half-float frames and one resolved frame fit in 96 MiB at 1080p. At
 * 1440p keep the opposite pair. Above the ceiling the camera is centred
 * and MSAA works alone. The frame count always refers to buffer pixels.
 */
import { Vector3, type PerspectiveCamera } from "three";
import type { SectMeta, Vec3 } from "@/lib/sect/types";

const MAX_BYTES = 96 * 1024 * 1024;
const QUARTET = [[-3, 1], [3, -1], [1, 3], [-1, -3]] as const;
const PAIR = [[-2, 2], [2, -2]] as const;

export function exposurePattern(width: number, height: number) {
  if (width <= 1 || height <= 1) return null;
  const size = 8 * width * height;
  if (5 * size <= MAX_BYTES) return QUARTET;
  return 3 * size <= MAX_BYTES ? PAIR : null;
}

export function temporalDesktop(msaa: number, diagnostics: boolean) {
  if (!msaa || diagnostics || typeof window === "undefined") return false;
  const flag = new URLSearchParams(window.location.search).get("taa");
  if (flag === "0") return false;
  if (flag === "1") return true;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return !!window.matchMedia?.("(pointer: fine)").matches && (nav.deviceMemory ?? 8) >= 8 &&
    (nav.hardwareConcurrency ?? 8) >= 6;
}

/**
 * At a reduced-motion stop the scene can draw only twice a second.
 * The four views still agree. Retain them through those long intervals,
 * but invalidate them for a jump, composer resize or animation switch.
 */
export function keepExposure(delta: number, unchanged: boolean, reduced: boolean, switched: boolean) {
  return !switched && (delta <= 0.13 || (reduced && unchanged));
}

/**
 * The water sheet, steam and embers change rapidly, independent of depth.
 * Project their actual endpoints. This also works for particles sampled
 * over the depth of the cliff several metres behind them. Limit exposure
 * there to roughly a film frame and keep the quieter masonry samples.
 */
export class SprayExposure {
  readonly a = new Vector3(0, 0, 0);
  readonly b = new Vector3(0, 0, 0);
  readonly retention = new Vector3();
  private previous = 0;
  private before = 0;
  private meta?: SectMeta;
  private fall?: SectMeta["waterfalls"][number];
  private fire?: NonNullable<SectMeta["fires"]>[number];

  private project(out: Vector3, p: Vec3, up: number, radius: number, camera: PerspectiveCamera, w: number, h: number) {
    out.set(p[0], p[1] + up, p[2]).applyMatrix4(camera.matrixWorldInverse);
    const z = -out.z;
    if (z <= camera.near) return false;
    out.applyMatrix4(camera.projectionMatrix);
    out.set((.5 + .5*out.x)*w, (.5 + .5*out.y)*h, radius*.5*h*camera.projectionMatrix.elements[5]/z);
    return true;
  }

  set(meta: SectMeta, frame: number, reduced: boolean, dt: number, camera: PerspectiveCamera, w: number, h: number) {
    this.a.z = 0;
    if (reduced) return;
    this.retention.set(Math.exp(-dt*44), Math.exp(-(dt+this.previous)*44), Math.exp(-(dt+this.previous+this.before)*44));
    this.before = this.previous;
    this.previous = dt;
    if (meta !== this.meta) {
      this.meta = meta;
      this.fall = meta.waterfalls.find(s => s.name === "abode.waterfall.sheet");
      this.fire = meta.fires?.find(s => s.id === "forge.fire.ding");
    }
    const fall = this.fall, fire = this.fire;
    if (frame > 1200 && frame < 1580 && fall?.lip && fall.foot) {
      if (!this.project(this.a, fall.lip, 0, fall.size[0]*.69, camera, w, h) ||
          !this.project(this.b, fall.foot, 0, fall.size[0], camera, w, h)) this.a.z = 0;
    } else if (frame > 230 && frame < 510 && fire) {
      if (!this.project(this.a, fire.position, 0, fire.width*.66, camera, w, h) ||
          !this.project(this.b, fire.position, fire.height*2, fire.width*.87, camera, w, h)) this.a.z = 0;
    }
  }
}
