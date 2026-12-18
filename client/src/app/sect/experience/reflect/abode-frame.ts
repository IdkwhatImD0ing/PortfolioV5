import { seededRandom } from "@/lib/sect/travel";
import { GardenMesh, type Tint } from "./garden-mesh";

/** Abode construction axes. X is along the deck, Y is height over
 * the grass, and Z follows the two flights of steps down the hill. */
export const C = 0.75939988, S = 0.65062418;
export type Point = readonly [number, number, number];
export type Finish = { color: Tint; surface: number };
export const granite: Finish = { color: [0.232, 0.216, 0.199], surface: 0 };
export const slate: Finish = { color: [0.107, 0.121, 0.127], surface: 0 };
export const mortar: Finish = { color: [0.061, 0.063, 0.052], surface: 0 };
export const marble: Finish = { color: [0.403, 0.372, 0.300], surface: 0.17 };
export const cedar: Finish = { color: [0.236, 0.109, 0.046], surface: 0.34 };
export const ebony: Finish = { color: [0.087, 0.039, 0.023], surface: 0.34 };
export const cinnabar: Finish = { color: [0.286, 0.041, 0.021], surface: 0.51 };
export const bronze: Finish = { color: [0.164, 0.136, 0.066], surface: 0.68 };
export const gilt: Finish = { color: [0.482, 0.238, 0.051], surface: 0.82 };
export const paper: Finish = { color: [1.31, 0.733, 0.299], surface: 1 };

export class AbodeFrame extends GardenMesh {
  private readonly random = seededRandom(392);

  point(x: number, y: number, z: number, finish: Finish, light: number, sky = 1) {
    return this.vertex(214.082 + x*C - z*S, 250.005 + y, -1346.046 + x*S + z*C,
      finish.color, light, 0, 1, 0, finish.surface, sky);
  }

  cap(start: number, n: number) {
    for (let i = 1; i < n - 1; ++i) this.index.push(start, start+i, start+i+1);
  }

  box(
    paint: Finish, x: number, y: number, z: number, width: number, height: number, depth: number,
    bevel = 0, slope = 0, turn = 0, light = 1,
  ) {
    const w = width * .5, h = height * .5, d = depth * .5;
    const b = Math.min(w*.56, d*.56, h*.56, bevel);
    const gain = light * (.86 + .28*this.random());
    const c = Math.cos(turn), s = Math.sin(turn);
    const sides = b > 0 ? 8 : 4;
    const bottom = this.count;
    const row = (up: number, inset: number, tone: number) => {
      const r = b - inset, a = w-inset, l = d-inset;
      const p = (u: number, v: number) => this.point(
        x + c*u-s*v, y + up + slope*v, z + s*u+c*v, paint, gain*tone, .72+.28*(up+h)/height,
      );
      if (b) {
        p(-a+r,-l); p(a-r,-l); p(a,-l+r); p(a,l-r);
        p(a-r,l); p(-a+r,l); p(-a,l-r); p(-a,-l+r);
      } else {
        p(-a,-l); p(a,-l); p(a,l); p(-a,l);
      }
      if (this.count-bottom > sides) this.join(this.count-sides*2,this.count-sides,sides);
    };
    row(-h, b*.68, .71);
    if (b) {
      row(-h+b,0,.87);
      row(h-b,0,1);
    }
    row(h,b*.68,1.08);
    this.cap(bottom,sides);
    this.cap(this.count-sides,sides);
  }

  /** Horizontal rings in ascending order. A profile can flare into a
   * pedestal or neck down to a raised course under a seat. */
  turn(paint: Finish, x: number, z: number, profile: readonly Point[], sides: number, gain = 1) {
    const base = this.count;
    for (const [y, radius, value] of profile) {
      const first = this.count;
      for (let i = 0; i < sides; ++i) {
        const a = (i + .5)*Math.PI*2 / sides;
        this.point(x+radius*Math.cos(a), y, z+radius*Math.sin(a), paint, gain*value);
      }
      if (first !== base) this.join(first-sides,first,sides);
    }
    this.cap(base,sides);
    this.cap(this.count-sides,sides);
  }
}
