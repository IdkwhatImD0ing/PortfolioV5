/**
 * Point motion for the orbit at the forge. All eleven artifacts turn by
 * the same angle, but each bobs independently. Their live pick boxes fit
 * the actual material groups, including hollows in the rings. Surface
 * depth keeps the courtyard behind an opening fixed.
 *
 * No second draw. The previous position of a material point is the old
 * centre plus its offset from the current centre, turned back through
 * just the angle the hoop travelled between these two samples.
 */
import { Matrix4, Uniform, Vector2, Vector3 } from "three";
import type { LoadedSet } from "../assets";
import type { IdlePlan } from "../idle";

type Ring = IdlePlan["rigid"][number];
const MAX = 12;

export const RIGID_GLSL = /* glsl */ `
uniform int uParts;
uniform mat4 uUnproject;
uniform mat4 uPastLens[3];
uniform vec3 uTurnAxis;
uniform vec2 uTurn[3];
uniform vec3 uCentre[${MAX}];
uniform vec3 uHalfBox[${MAX}];
uniform vec3 uStep[${3*MAX}];

int partAt(vec3 p) {
  for (int i=0;i<${MAX};++i) {
    if(i>=uParts)break;
    if (all(lessThanEqual(abs(p-uCentre[i]),uHalfBox[i]))) return i;
  }
  return -1;
}
vec4 motion(int part,int frame,vec3 world,float z) {
  vec3 arm=world-uCentre[part];
  vec3 tangent=cross(uTurnAxis,arm);
  vec3 moved=uStep[frame*${MAX}+part]+tangent*uTurn[frame].x+cross(uTurnAxis,tangent)*uTurn[frame].y;
  return uPastLens[frame]*vec4(moved/z,0.);
}
`;

export class TurningFrames {
  private ring: Ring | null = null;
  private readonly frames = Array.from({length:4}, () => ({
    ring: null as Ring | null, angle: 0, centres: new Float32Array(MAX*3),
  }));
  private readonly centres = new Float32Array(MAX*3);
  private readonly halfBox = new Float32Array(MAX*3);
  private readonly step = new Float32Array(MAX*3*3);
  private readonly angle = [new Vector2(), new Vector2(), new Vector2()];
  private readonly previous = [new Matrix4(), new Matrix4(), new Matrix4()];

  readonly uniforms = {
    uParts: new Uniform(0),
    uUnproject: new Uniform(new Matrix4()),
    uPastLens: new Uniform(this.previous),
    uTurnAxis: new Uniform(new Vector3()),
    uTurn: new Uniform(this.angle),
    uCentre: new Uniform(this.centres),
    uHalfBox: new Uniform(this.halfBox),
    uStep: new Uniform(this.step),
  };

  observe(sets: readonly LoadedSet[], frame: number, still: boolean) {
    this.ring = null;
    if (still || frame < 222 || frame > 508) return;
    for (const s of sets) {
      if (s.id !== "forge" || !s.ready || !s.drawn || s.dropped || s.freed) continue;
      const r = s.idle?.rigid.find((q) => q.name === "forge.ring");
      if (r && r.groups.length <= MAX && r.groups.every(g=>g.box)) this.ring = r;
      break;
    }
  }

  capture(slot: number, views: readonly Matrix4[], nFrames: 2 | 4) {
    const r = this.ring;
    const saved = this.frames[slot];
    saved.ring = r;
    this.uniforms.uParts.value = 0;
    if (!r) return;
    const n = r.groups.length;
    saved.angle = r.angle;
    for (let i=0; i<n; i++) {
      const box = r.groups[i].box!;
      for (let k=0; k<3; k++) {
        this.centres[3*i+k] = box.c[k];
        this.halfBox[3*i+k] = box.s[k]*.5+.035;
      }
    }
    saved.centres.set(this.centres);
    this.uniforms.uTurnAxis.value.copy(r.axis);
    this.uniforms.uUnproject.value.copy(views[slot]).invert();
    let moving = false;
    for (let j=0; j<3; j++) {
      const old = (slot + nFrames*2 - j - 1) % nFrames;
      this.previous[j].copy(views[old]);
      const f = this.frames[old];
      const delta = f.ring === r ? f.angle - r.angle : 0;
      this.angle[j].set(Math.sin(delta),1-Math.cos(delta));
      if (delta) moving=true;
      for (let k=0;k<n*3;k++) {
        const d = f.ring === r ? f.centres[k]-this.centres[k] : 0;
        if (d) moving=true;
        this.step[j*3*MAX+k] = d;
      }
    }
    if (moving) this.uniforms.uParts.value=n;
  }
}
