import { BufferAttribute, InstancedMesh, type IUniform, Mesh, type Object3D } from "three";
import { gateBracketGeometry } from "./ridge-brackets";
import { gateCornerGeometry } from "./ridge-corners";
import { ridgeMaterial } from "./ridge-light";
import { ridgeMoulds } from "./ridge-moulds";
import { separateBrackets, separateCorners, separateRidgeFigures } from "./ridge-sites";
import { cornerMaterial, lightRafters } from "./ridge-soffit";

export function addRoofCraft(root: Object3D, low: boolean, picks?: Mesh[], highlight?: IUniform<number>) {
  if (!picks || !separateRidgeFigures(root,picks)) return;
  const mat = ridgeMaterial(low,highlight);
  const { figures, crests } = ridgeMoulds(low);
  for (const [station,cast] of [...figures,...crests].entries()) {
    const { g, matrices } = cast;
    const mesh = new InstancedMesh(g,mat,matrices.length);
    mesh.name = "gate.ridge." + ("name" in cast ? cast.name : ["immortal","dragon","lion"][station]);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    g.addEventListener("dispose",()=>mesh.dispose());
    root.add(mesh);
  }
  const joinery = root.getObjectByName("gate.joinery");
  if (joinery instanceof Mesh) {
    const stock = separateBrackets(root);
    if (!stock) return;
    const brackets = new Mesh(gateBracketGeometry(low,stock.plates),joinery.material);
    if (!low) {
      // Reserve (1,1) for the stationary brackets sharing the beam shader.
      const chart = new Uint8Array(brackets.geometry.attributes.position.count * 2).fill(255);
      brackets.geometry.setAttribute("gateChart", new BufferAttribute(chart, 2, true));
    }
    brackets.name = "gate.dougong";
    brackets.matrixAutoUpdate = false;
    root.add(brackets);
    const { plates } = stock;
    if (!plates || Array.isArray(joinery.material) || !separateCorners(plates,joinery.geometry,picks)) return;
    const { g, matrices } = gateCornerGeometry(low);
    const corners = new InstancedMesh(g,cornerMaterial(joinery.material),matrices.length);
    corners.name = "gate.corner.dougong";
    matrices.forEach((m,i)=>corners.setMatrixAt(i,m));
    g.addEventListener("dispose",()=>corners.dispose());
    root.add(corners);
    if (!Array.isArray(plates.material)) lightRafters(plates.material);
  }
}
