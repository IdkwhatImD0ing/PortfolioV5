import {
  Color, LinearMipmapLinearFilter, Matrix4, type Mesh, type PerspectiveCamera, type Scene,
  type Texture, Vector2, Vector4, type WebGLRenderer,
} from "three";
import type { LoadedSet } from "./assets";
import { PondReflector, type PondPlane } from "./reflect/pond";
import { courtModel } from "./court-model";

// The outer flags, woodwork and stone lanterns fit in one small oblique view.
// Transparent pixels see the same horizon as the dry part of each slab. Leave
// layer 21 to the shaft shadow camera. No floor, lettering on the ground,
// other areas, interaction objects or screen-space effects in this pass.
const LAYER = 22;
const slab: PondPlane = { level: 40, min: [-20,-36], max: [20,46] };
const drawing = new Vector2(384, 216);

export const COURT_VIEW = {
  tCourt: { value: null as Texture | null },
  uCourtVP: { value: new Matrix4() },
  uCourtClamp: { value: new Vector4() },
  uCourtReflect: { value: 0 },
};

export function castsOnCourt(name: string) {
  return name === "baked.gate_A0" || name === "baked.gate_A0.glow.paper_screen_lit" ||
    name === "baked.gate_A0.surface.metal" || name === "baked.gate_A0.detail.tiles.surface.glaze" ||
    name === "gate.lacquer" || name === "gate.joinery" || name === "gate.bronze" ||
    name === "gate.footgate";
}

export class CourtMirror {
  private readonly view = new PondReflector(1);
  private readonly vp = new Matrix4();
  private readonly last = new Matrix4();
  private readonly bg = new Color();
  // The full-resolution branch is a local comparison against the same
  // moving mirror. The normal visitor gets one short indexed draw.
  private readonly full = typeof window !== "undefined" && /[?&]courtMirror=full\b/.test(location.search);
  private readonly model = this.full ? null : courtModel();
  private gate?: LoadedSet;
  private refreshed = -Infinity;
  private readonly enabled = typeof window === "undefined" || !/[?&](court|courtMirror)=0\b/.test(location.search);

  constructor() {
    const t = this.view.target.texture;
    t.name = "sect.court";
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    if (this.full) this.view.camera.layers.set(LAYER);
  }

  update(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, sets: LoadedSet[], frame: number, now: number) {
    COURT_VIEW.uCourtReflect.value = 0;
    if (!this.enabled || frame < 57 || frame > 168) return;
    const gate = sets.find(s => s.id === "gate" && s.drawn && s.ready && !s.freed && !s.dropped);
    if (!gate) return;
    if (this.gate !== gate) {
      this.gate = gate;
      this.refreshed = -Infinity;
      if (this.full) for (const root of gate.scenes) root.traverse(obj => {
        const m = obj as Mesh;
        if (m.isMesh && !Array.isArray(m.material) && castsOnCourt(m.material.name)) m.layers.enable(LAYER);
      });
    }
    const pass = this.view;
    const eye = camera.position;
    const weight = Math.min(1, Math.max(0, (eye.y-40.1)*.43), (frame-57)*.065, (168-frame)*.05);
    if (weight <= 0) return;
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const world = this.model?.scene ?? scene;
    if (!this.vp.equals(this.last) || !Number.isFinite(this.refreshed) || (this.full && now-this.refreshed > 480)) {
      const image = pass.aim(camera, slab, drawing);
      if (!image) return;
      const bg = world.background, alpha = gl.getClearAlpha();
      gl.getClearColor(this.bg);
      try {
        // Downsample the whole target with transparent gutters. Stale
        // highlights outside the new viewport must not enter the mip tail.
        world.background = null;
        gl.setClearColor(0, 0);
        pass.target.scissorTest = false;
        pass.draw(gl, world);
      } finally {
        world.background = bg;
        gl.setClearColor(this.bg, alpha);
      }
      COURT_VIEW.uCourtVP.value.copy(image.matrix);
      COURT_VIEW.uCourtClamp.value.copy(image.clamp);
      COURT_VIEW.tCourt.value = pass.target.texture;
      this.refreshed = now;
      this.last.copy(this.vp);
    }
    COURT_VIEW.uCourtReflect.value = weight;
  }

  dispose() {
    if (COURT_VIEW.tCourt.value === this.view.target.texture) {
      COURT_VIEW.tCourt.value = null;
      COURT_VIEW.uCourtReflect.value = 0;
    }
    this.view.dispose();
    this.model?.dispose();
  }
}
