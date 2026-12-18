import { readFileSync } from "node:fs";
import { DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3, type Vector2 } from "three";
import { describe, expect, it } from "vitest";
import { ridgeGeometry } from "../ridges";
import { SunHazeEffect } from "./aperture";

const { sun } = JSON.parse(readFileSync("public/sect/full/meta.json", "utf8"));
const { frames } = JSON.parse(readFileSync("public/sect/full/camera.json", "utf8"));
const west = new Vector3().fromArray(sun.direction).normalize();

describe("the seven-degree sun", () => {
  it("emerges from behind the summit over the gate and remains visible between the ranges", () => {
    const mat = new MeshBasicMaterial({side:DoubleSide});
    const old = new Mesh(ridgeGeometry(false), mat), pass = new Mesh(ridgeGeometry(), mat);
    const ray = new Raycaster();
    ray.ray.direction.copy(west);
    for (const frame of [27,93,117,144,174,217,352]) {
      ray.ray.origin.fromArray(frames[frame-1].p);
      expect(ray.intersectObject(old).length, "previous skyline "+frame).toBeGreaterThan(0);
      expect(ray.intersectObject(pass).length, "sun path "+frame).toBe(frame===27 ? 1 : 0);
    }
    mat.dispose();
    pass.geometry.dispose();
    old.geometry.dispose();
  });

  it("projects the very same direction as the sky through a shifted portrait lens", () => {
    const haze = new SunHazeEffect(west,"#ffc78a",.34);
    const a = new PerspectiveCamera(43, .62, .05, 9000);
    a.position.set(38,73,-90);
    const target = a.position.clone().addScaledVector(west,3500);
    a.lookAt(target);
    a.rotateX(.07);
    a.rotateY(-.085);
    a.rotateZ(.113);
    a.setViewOffset(840,1350,92,37,682,1200);
    a.updateMatrixWorld(true);
    haze.updateFromCamera(a, .62);
    const u = haze.uniforms;
    const d = u.get("uSource")!.value as Vector3;
    const tan = u.get("uTan")!.value as Vector2;
    const shift = u.get("uShift")!.value as Vector2;
    const projected = target.project(a);
    expect(d.length()).toBeCloseTo(1,9);
    expect(d.x/(d.z*tan.x)-shift.x).toBeCloseTo(projected.x,9);
    expect(d.y/(d.z*tan.y)-shift.y).toBeCloseTo(projected.y,9);
    a.rotateY(Math.PI);
    haze.updateFromCamera(a,.62);
    expect(d.z).toBeLessThan(0);
    haze.dispose();
  });
});
