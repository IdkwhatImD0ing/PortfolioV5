import { BufferGeometry, Float32BufferAttribute, Mesh, type Object3D, Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { magmaEnabled, temperLava } from "./island-magma";

// World-space sockets on the basalt half of library.baked.A0.c0, surveyed
// from the shipping GLB. Last column caps half width to 71% of the measured
// clearance to a molten fissure, tapering to 1.5 m at the hanging tip.
// The detailed island belongs to the library chunk. The backdrop is a proxy.
const SOCKETS = [
  [311,294.6,-988.3,1.5],
  [310.9,289.6,-986.2,1.9],
  [297,281.1,-987.2,1.4], [301.2,281.1,-976.3,1.9], [303.2,281,-973.6,1.9],
  [296.9,280.5,-1000.7,4], [295.8,279.7,-994.3,4.8], [297.9,278.7,-989.6,3], [302.6,278.6,-980.7,1.7], [303.5,279.7,-974.4,3.9], [307.3,279.8,-969.1,4.6], [311.2,281.1,-965.2,4.8],
  [304.6,279.6,-1014.6,3.2], [301.7,276.5,-1001.2,1.5], [300.9,275.8,-989,1.4], [304.8,276.2,-980.2,3], [307.1,275.6,-976.6,1.3], [309.8,275.3,-971.8,2.4], [313.8,277.5,-967.2,4.8],
  [307.5,275.1,-1010.4,1.8], [301.7,270.8,-988.7,1.3], [303.9,270.8,-981.4,1.8], [305.7,269.5,-979.7,3.1], [307.4,270.7,-976.7,1.4], [310.6,270.7,-969.6,3.1],
  [305.4,267.1,-981.9,1.7], [308.2,267.6,-977.7,2.2], [315.7,268.5,-969.7,3],
  [307.6,265.8,-1006.7,1.8], [306.6,263.8,-996.7,2], [306.9,262,-982.7,3.1], [309,263.6,-981.1,3.8], [312.2,262.4,-977.8,2.3],
  [311.6,260.6,-1008.2,3.2], [304,258.8,-998.4,4.6], [309.2,258.4,-995.5,3.3], [311.7,259.4,-980.7,3.8],
  [312.3,254.8,-1005.2,4.8], [309.8,254.9,-994.6,4.2], [310.2,254.9,-993.5,3.5], [313,254,-980.8,2],
  [312.5,249.6,-1000.3,4.8], [311.9,249.6,-993.4,4.8], [314.9,249.5,-989.3,2.3], [317.3,250.6,-979.6,1.4],
  [312.6,243.9,-994,4.4], [314.9,243.8,-993,4.3], [316.8,244.8,-984.9,2], [318.5,245.8,-979.8,3.1],
  [313,240.3,-994.3,3.9], [317,239.7,-987.9,3.8], [320.6,239.6,-983.7,3.8],
  [318,236.1,-994.8,3.3], [318.5,235.2,-988.1,3.2], [321.7,235,-984.4,3.2],
  [320.5,229.6,-992.4,2.5], [321.5,229.6,-988.8,2.5], [322.4,230.5,-986.7,2.6],
  [321.1,225.5,-992.6,2], [324.3,225.4,-988.6,2],
  [324.6,222.1,-991.1,1.5],
] as const;

function basalt(lava: Vector3[]) {
  const random = seededRandom(946813);
  const points: number[] = [], colors: number[] = [], faces: number[] = [];
  const p = new Vector3();
  for (const [x, y, z, span] of SOCKETS) {
    const cone = y > 285;
    const azimuth = Math.atan2(z + (cone ? 993 : 990), x - (cone ? 313 : 329));
    const dx = Math.cos(azimuth), dz = Math.sin(azimuth);
    const dip = (random() - .5) * .94;
    const drift = (random() - .5) * .56;
    const height = span * (1.4 + 1.95 * random());
    const light = .58 + .56 * random();
    // A stout ledge with a neighbouring joint splitting off down the face.
    for (let chip = 0; chip < 2; chip++) {
      const width = span * (chip ? .26 + .25 * random() : .92);
      const shift = chip ? span * (random() - .5) : 0;
      const depth = width * (.62 + random() * .49);
      const fall = (chip ? .61 : 1) * height;
      const start = points.length / 3;
      const phase = random() * 1.04;
      const shape = Array.from({ length: 6 }, (_, i) => {
        const a = phase + i * Math.PI / 3;
        return { u: Math.cos(a) * (.81 + random() * .31),
          v: Math.sin(a) * (.8 + random() * .37), breakY: (random() - .5) * .19 };
      });
      const rings = [[0, .53], [.16, 1], [.42, .97], [.52, .77], [1, .22]];
      for (const [j, [t, scale]] of rings.entries()) {
        for (const [i, corner] of shape.entries()) {
          const side = shift + corner.u * width * scale + t * drift * width;
          const down = (t + corner.breakY - .14 + chip * .24) * fall + side * dip;
          const out = depth * (scale * corner.v + (random() - .5) * .18)
            + span * (.17 + chip * .46) - down * (cone ? -.25 : .4);
          p.set(x + dx * out - dz * side, y - down, z + dz * out + dx * side);
          points.push(p.x, p.y, p.z);
          // Scoria is cool away from a fissure. Bake local orange spill
          // only into edges within reach of the actual emitting surface.
          let distanceSq = 45;
          for (const q of lava) distanceSq = Math.min(distanceSq, p.distanceToSquared(q));
          const heat = Math.max(0, 1 / (1 + distanceSq * .32) - .065);
          const sun = Math.max(0, corner.v * (-dx * .94 + dz * .32) + corner.u * (dz * .94 + dx * .32));
          const shade = light * (.24 + .79 * sun + (j === 0 ? .91 : 0)) * (j === 3 ? .59 : 1);
          colors.push(.065 * shade + heat * .81, .055 * shade + heat * .159, .065 * shade + heat * .032, 1);
          const u = start + j * 6 + i, v = start + j * 6 + (i + 1) % 6;
          if (j) faces.push(v - 6, u - 6, u, v - 6, u, v);
          if (i > 0 && i < 5) {
            if (!j) faces.push(start, u, v);
            if (j === rings.length - 1) faces.push(start + j * 6, v, u);
          }
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  geometry.setIndex(faces);
  geometry.computeBoundingSphere();
  return geometry;
}

export function addCaldera(main: Object3D, rev?: Readonly<Record<string, string>>) {
  const rock = main.getObjectByName("bakedcraftlibraryrock") ?? main.getObjectByName("baked.craft.library.rock");
  const flow = main.getObjectByName("librarybakedA0glowmolten") ?? main.getObjectByName("library.baked.A0.glow.molten");
  if (!(rock instanceof Mesh) || !(flow instanceof Mesh)) return;
  if (magmaEnabled(rev)) temperLava(flow);
  const attr = flow.geometry.getAttribute("position");
  flow.updateWorldMatrix(true, false);
  const lava = [];
  // The molten network has thousands of tightly paired edge samples.
  for (let i = 0; i < attr.count; i += 7) {
    lava.push(new Vector3().fromBufferAttribute(attr, i).applyMatrix4(flow.matrixWorld));
  }
  const mesh = new Mesh(basalt(lava), rock.material);
  mesh.name = "sect.caldera";
  main.add(mesh);
  return mesh;
}
