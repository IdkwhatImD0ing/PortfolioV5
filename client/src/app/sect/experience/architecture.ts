/** One indexed batch per area, streamed and disposed with its set. */
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import { architectureGeometry } from "./architecture-geometry";
import { gatePlinthLight } from "./gate-plinth";
import { weatherStone } from "./bridges";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";

export function addArchitecturalDetail(root: Object3D, area: string, detail?: DetailUniforms | null) {
  if (area === "library" && root.userData.scripture) return;
  const workshop = architectureGeometry(area, !detail);
  if (!workshop) return;
  const name = `sect.joinery.${area}`;
  const geometry = new BufferGeometry();
  geometry.setIndex(workshop.index);
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(workshop.pos), 3));
  geometry.setAttribute("color", new BufferAttribute(new Uint16Array(workshop.rgb), 3, true));
  geometry.computeBoundingBox();
  geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new Sphere());
  const material = new MeshBasicMaterial({ name, vertexColors: true });
  prepareBakedMaterial(material);
  if (detail && area !== "library") weatherStone(material, detail);
  if (detail && area === "gate" && workshop.pos.length === 13632 * 3 && workshop.index.length === 74592) {
    gatePlinthLight(material);
  }
  const mesh = new Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  mesh.name = name;
  root.add(mesh);
}
