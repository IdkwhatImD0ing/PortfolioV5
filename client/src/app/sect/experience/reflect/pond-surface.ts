import { DataTexture, LinearFilter, type Material, type Object3D, type Vector3 } from "three";
import { POND_GRID } from "@/lib/sect/still-pond";
import { PondWaves, prepareBasin } from "@/lib/sect/pond-wave";
import type { PondReflection } from "../assets";

// Stay with the loaded terrace, including a temporarily hidden one. Release
// the upload on eviction along with the bank's material, even mid-prepare.
const pending = new WeakMap<Object3D, PondReflection>();
const fields = new WeakMap<PondReflection, { waves: PondWaves; texture: DataTexture }>();

export function scheduleBasin(root: Object3D, pond: PondReflection, bank: Material) {
  pending.set(root, pond);
  function release() {
    pending.delete(root);
    fields.get(pond)?.texture.dispose();
    fields.delete(pond);
    for (const u of pond.uniforms) {
      u.tPondWaves.value = null;
      u.uPondPhase.value = -1;
    }
    bank.removeEventListener("dispose", release);
  }
  bank.addEventListener("dispose", release);
}

export function* preparePondSurface(root: Object3D) {
  const pond = pending.get(root);
  if (!pond) return;
  const waves = new PondWaves(yield* prepareBasin());
  if (pending.get(root) !== pond) return;
  pending.delete(root);
  const texture = new DataTexture(waves.pixels, POND_GRID.width, POND_GRID.height);
  texture.name = "sect.pond.heights";
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  fields.set(pond, { waves, texture });
  for (const u of pond.uniforms) {
    u.tPondWaves.value = texture;
    u.uPondPhase.value = 1;
  }
}

export function advancePondSurface(pond: PondReflection, clock: number) {
  const field = fields.get(pond);
  if (!field) return;
  const { waves, texture } = field;
  const p = pond.uniforms[0]?.uPondTap.value as Vector3 | undefined;
  if (!(clock > 0) && p && p.z > 0) {
    for (const u of pond.uniforms) (u.uPondTap.value as Vector3).set(0, 0, -100);
  }
  if (waves.advance(clock, p && { x: p.x, z: p.y, time: p.z })) texture.needsUpdate = true;
  for (const u of pond.uniforms) u.uPondPhase.value = waves.blend;
}
