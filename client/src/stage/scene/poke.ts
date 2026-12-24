import type { Vec3 } from "../gpu/math";
import { waterUnder } from "../wgsl/water-events";
import type { AnswerName } from "./answers";
import { fallUnder } from "./falls";
import { FORMATION_DOME, rowUnder } from "./kicks";
import { seaUnder } from "./sea";

/**
 * What the pointer is over where no hotspot lies, for its breath and for its clicks. Everywhere `solid` is how far along the
 * ray the first solid thing stands, metres (Infinity: none), and `frame` where the flight is.
 */
/** From this film frame on the night sky takes lanterns; and it is open where nothing solid is nearer than this, metres. */
const LANTERNS_FROM = 1500;
const OPEN_M = 120;
/** A click on nothing at all is a clap in the open air, this far from the eye, metres. */
const AIR_M = 60;

const along = (origin: Vec3, dir: Vec3, far: number) => origin.map((v, i) => v + dir[i] * far) as Vec3;

/** The place where the ray meets a pond with nothing solid before it. */
export function openWater(origin: Vec3, dir: Vec3, solid: number): Vec3 | null {
  const water = waterUnder(origin, dir);
  return !water || solid < water.distance - 0.6 ? null : water.point;
}

/** The place where it goes into the open sea of cloud. */
export function openCloud(origin: Vec3, dir: Vec3, solid: number, frame: number): Vec3 | null {
  const far = seaUnder(origin, dir, frame);
  return far !== null && far < solid ? along(origin, dir, far) : null;
}
/** The same for a hand that goes along: one that strokes the jade does not dig in the cloud behind its gaps. */
export const strokedCloud = (origin: Vec3, dir: Vec3, solid: number, frame: number) => openCloud(origin, dir, Math.min(solid, rowUnder(origin, dir)?.distance ?? Infinity), frame);

/** Over the summit, above the horizon, with nothing near before it. */
export const openSky = (dir: Vec3, solid: number, frame: number) => frame >= LANTERNS_FROM && dir[1] > 0.01 && solid > OPEN_M;

/** What a click there does: rings on the water, or one of the answers, and where. */
export function poked(origin: Vec3, dir: Vec3, solid: number, frame: number): { water: Vec3 } | { name: AnswerName; at: Vec3 } {
  const water = openWater(origin, dir, solid);
  if (water) return { water };
  const fall = fallUnder(origin, dir);
  if (fall && fall.distance < solid + 3) return { name: "FALL", at: fall.point };
  if (openSky(dir, solid, frame)) return { name: "LANTERN", at: along(origin, dir, 200) };
  if (solid < Infinity) {
    const at = along(origin, dir, solid);
    if (Math.hypot(...at.map((v, i) => v - FORMATION_DOME.at[i])) < FORMATION_DOME.radius) return { name: "ARRAY", at };
  }
  const cloud = openCloud(origin, dir, solid, frame);
  if (cloud) return { name: "CLOUD", at: cloud };
  return { name: "CLAP", at: along(origin, dir, Math.min(solid, AIR_M)) };
}
