import { InstancedMesh, type MeshBasicMaterial } from "three";
import { gateJoineryMaterial } from "./gate-bay";
import { gateCollarMatrices, getGateCollarGeometry } from "./gate-collar-geometry";

function cast(upper: boolean, material: MeshBasicMaterial) {
  const geometry = getGateCollarGeometry(upper);
  const transforms = gateCollarMatrices(upper);
  const mesh = new InstancedMesh(geometry, material, transforms.length);
  mesh.name = upper ? "gate.collar.neck" : "gate.collar.foot";
  transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  // disposeObjects owns the chunk's geometries. Each collar also owns its instance buffer.
  geometry.addEventListener("dispose", () => mesh.dispose());
  return mesh;
}

export function gateCollars(low = false) {
  const material = gateJoineryMaterial(low, true);
  return [cast(false, material), cast(true, material)];
}
