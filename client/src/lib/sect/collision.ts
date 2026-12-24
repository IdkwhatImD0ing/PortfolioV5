/**
 * A small, invisible copy of the new scene for the pointer: what a ray from the camera meets first, answered
 * at once on the page's own thread. scripts/stage/collision.mjs builds it from the coarsest level of
 * every mesh, puts the hotspot ids on its triangles and sorts them into a tree of boxes, so a pick
 * looks at a few dozen triangles out of tens of thousands.
 *
 * The file: a head of 16 uint32 (magic, version, nodes, triangles, vertices, byte length of the ids,
 * then six float32 of the grid the vertices sit on: its corner and its step on each axis), the ids as a
 * JSON list, the nodes (32 bytes: low corner, first triangle or right child, high corner, triangle
 * count or 0), the vertices (3 uint16), the triangles (3 uint32 packed as vertex numbers) and one byte a
 * triangle: 0 for scenery, else 1 + its place in the ids.
 */
import type { Vec3 } from "./types";

export const COLLISION_MAGIC = 0x4c4f4353; // "SCOL"
export const COLLISION_VERSION = 1;

export interface SolidHit {
  /** Metres along the ray (its direction is a unit vector). */
  distance: number;
  /** The hotspot the surface belongs to, or null for scenery. */
  id: string | null;
}

const pad4 = (n: number) => (n + 3) & ~3;

export class Collision {
  readonly ids: readonly string[];
  readonly triangles: number;
  private readonly nodes: Float32Array;
  private readonly links: Uint32Array;
  private readonly points: Float32Array;
  private readonly corners: Uint32Array;
  private readonly owner: Uint8Array;
  private readonly stack = new Uint32Array(64);

  constructor(file: ArrayBuffer) {
    const head = new Uint32Array(file, 0, 16);
    if (head[0] !== COLLISION_MAGIC || head[1] !== COLLISION_VERSION) throw new Error("not a collision file this page can read");
    const [, , nodes, tris, verts, idBytes] = head;
    const grid = new Float32Array(file, 24, 6);
    let at = 64;
    this.ids = JSON.parse(new TextDecoder().decode(new Uint8Array(file, at, idBytes))) as string[];
    at += pad4(idBytes);
    this.nodes = new Float32Array(file, at, nodes * 8);
    this.links = new Uint32Array(file, at, nodes * 8);
    at += nodes * 32;
    const q = new Uint16Array(file, at, verts * 3);
    at += pad4(verts * 6);
    this.corners = new Uint32Array(file, at, tris * 3);
    at += tris * 12;
    this.owner = new Uint8Array(file, at, tris);
    this.triangles = tris;
    this.points = new Float32Array(verts * 3);
    for (let i = 0; i < q.length; i++) this.points[i] = grid[i % 3] + q[i] * grid[3 + (i % 3)];
  }

  /** The first surface on the ray, or null: sky. Both sides of a surface count. */
  raycast(o: Vec3, d: Vec3, far = Infinity): SolidHit | null {
    const { nodes, links, stack } = this;
    if (links.length === 0) return null;
    const ix = 1 / d[0];
    const iy = 1 / d[1];
    const iz = 1 / d[2];
    /** Where the ray enters node `n`, or Infinity when it misses it or something nearer is known. */
    const enter = (n: number, best: number): number => {
      const k = n * 8;
      const ax = (nodes[k] - o[0]) * ix;
      const bx = (nodes[k + 4] - o[0]) * ix;
      const ay = (nodes[k + 1] - o[1]) * iy;
      const by = (nodes[k + 5] - o[1]) * iy;
      const az = (nodes[k + 2] - o[2]) * iz;
      const bz = (nodes[k + 6] - o[2]) * iz;
      const near = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz), 0);
      const exit = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
      return near <= exit && near < best ? near : Infinity;
    };
    let best = far;
    let hit = -1;
    let top = 0;
    let n = enter(0, best) < Infinity ? 0 : -1;
    while (n >= 0) {
      const link = links[n * 8 + 3];
      const count = links[n * 8 + 7];
      if (count > 0) {
        for (let t = link; t < link + count; t++) {
          const s = this.meet(t, o, d);
          if (s < best) {
            best = s;
            hit = t;
          }
        }
        n = -1;
      } else {
        // The left child follows its parent; the nearer child goes first.
        const left = n + 1;
        const a = enter(left, best);
        const b = enter(link, best);
        const [first, second] = a <= b ? [left, link] : [link, left];
        if (Math.max(a, b) < Infinity) stack[top++] = second;
        n = Math.min(a, b) < Infinity ? first : -1;
      }
      while (n < 0 && top > 0) {
        const next = stack[--top];
        if (enter(next, best) < Infinity) n = next;
      }
    }
    if (hit < 0) return null;
    const own = this.owner[hit];
    return { distance: best, id: own > 0 ? this.ids[own - 1] : null };
  }

  /** Distance along the ray to triangle `t`, or Infinity. */
  private meet(t: number, o: Vec3, d: Vec3): number {
    const { points: p, corners: c } = this;
    const a = c[t * 3] * 3;
    const b = c[t * 3 + 1] * 3;
    const e = c[t * 3 + 2] * 3;
    const ux = p[b] - p[a];
    const uy = p[b + 1] - p[a + 1];
    const uz = p[b + 2] - p[a + 2];
    const vx = p[e] - p[a];
    const vy = p[e + 1] - p[a + 1];
    const vz = p[e + 2] - p[a + 2];
    const hx = d[1] * vz - d[2] * vy;
    const hy = d[2] * vx - d[0] * vz;
    const hz = d[0] * vy - d[1] * vx;
    const det = ux * hx + uy * hy + uz * hz;
    if (Math.abs(det) < 1e-9) return Infinity;
    const f = 1 / det;
    const sx = o[0] - p[a];
    const sy = o[1] - p[a + 1];
    const sz = o[2] - p[a + 2];
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) return Infinity;
    const qx = sy * uz - sz * uy;
    const qy = sz * ux - sx * uz;
    const qz = sx * uy - sy * ux;
    const v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
    if (v < 0 || u + v > 1) return Infinity;
    const s = f * (vx * qx + vy * qy + vz * qz);
    return s > 1e-4 ? s : Infinity;
  }
}
