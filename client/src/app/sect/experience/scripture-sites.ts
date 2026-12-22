import {
  BufferAttribute, BufferGeometry, type Color, type Material, Mesh,
  MeshBasicMaterial, type Object3D,
} from "three";
import { dressDais } from "./scripture-dais";

interface Chart {
  id: string;
  vertices: number;
  count: number;
  fingerprint: number;
  keep?: [number,number][];
}

interface Panel {
  chart: Chart;
  mesh: Mesh;
}

// Both tiers have the same index streams. Preserve the dais, the stair
// balustrades and ramp, the full lacquered plaque and its Chinese text.
// The separate eight-vertex paving primitive stays completely untouched.
const charts: Chart[] = [
  { id:"library", vertices:383578, count:722091, fingerprint:106142792,
    keep:[[634506,636408],[694872,706587],[721767,722091]] },
  { id:"library", vertices:208505, count:640383, fingerprint:1567953188 },
  { id:"library", vertices:19180, count:47904, fingerprint:1405175188 },
  { id:"library", vertices:64603, count:189465, fingerprint:3443615612, keep:[[113634,189465]] },
  { id:"school:0", vertices:2154, count:2664, fingerprint:3940009011 },
  { id:"school:0", vertices:32, count:42, fingerprint:1195192289 },
  { id:"school:1", vertices:2416, count:2988, fingerprint:3642477729 },
  { id:"school:1", vertices:34, count:42, fingerprint:61693491 },
  { id:"school:2", vertices:2972, count:3600, fingerprint:305971610 },
  { id:"school:2", vertices:34, count:42, fingerprint:2181863392 },
];

/** Validate the actual ordered topology and quantised vertices before
 * touching any one part. A changed export keeps its original pavilion. */
export function* libraryPanels(meshes: Map<string,Mesh[]>) {
  const panels: Panel[] = [], lamps: Color[] = [];
  for (const chart of charts) {
    const m = meshes.get(chart.id)?.find(m=>m.geometry.attributes.position?.count===chart.vertices
      && m.geometry.index?.count===chart.count);
    if (!m || !(m.material instanceof MeshBasicMaterial)) return;
    const g = m.geometry, p = g.attributes.position, ix = g.index!.array;
    if (!("isInterleavedBufferAttribute" in p) || p.offset || p.data.stride!==4 ||
        !p.normalized || !(p.array instanceof Int16Array)) return;
    m.updateWorldMatrix(true,false);
    const t = m.matrixWorld.elements;
    if (chart.id==="library" && (Math.abs(t[0]-25.16497)>.001 ||
        Math.abs(t[12]-131.719955)>.001 || Math.abs(t[13]-189.714958)>.001 ||
        Math.abs(t[14]+768.629456)>.001)) return;
    let h = 0x811c9dc5;
    for (let first=0; first<ix.length; first+=98304) {
      const end = Math.min(ix.length,first+98304);
      for (let i=first; i<end; i++) {
        const j = ix[i];
        h = Math.imul(h^j,0x1000193);
        h = Math.imul(h^p.array[4*j],0x1000193);
        h = Math.imul(h^p.array[4*j+1],0x1000193);
        h = Math.imul(h^p.array[4*j+2],0x1000193);
      }
      yield;
    }
    if ((h>>>0)!==chart.fingerprint) return;
    panels.push({chart,mesh:m});
    // Idle's travelling light updates this exact colour object.
    if (chart.count===42) lamps.push(m.material.color);
  }
  return {panels,lamps};
}

// Plain meshes remain the hotspot BVH inputs. Reuse all original
// positions. Keep the compact visible index set on its original charts
// so UVs for the lettering, marble and relief are bit-identical.
function separate(mesh: Mesh, keep: [number,number][], picks: Mesh[]) {
  const g = mesh.geometry, ix = g.index!.array;
  const retained = ix.slice(0,keep.reduce((n,[a,b])=>n+b-a,0));
  let start = 0, count = 0;
  for (const [a,b] of keep) {
    retained.set(ix.subarray(a,b),count);
    if (count) ix.copyWithin(start-count,start,a);
    count += b-a;
    start = b;
  }
  ix.copyWithin(start-count,start);
  g.setIndex(new BufferAttribute(retained,1));
  const proxy = new BufferGeometry();
  proxy.setAttribute("position",g.attributes.position);
  proxy.setIndex(new BufferAttribute(ix.subarray(0,ix.length-count),1));
  const side = (mesh.material as Material).side;
  const hull = new Mesh(proxy,new MeshBasicMaterial({ visible:false,side }));
  hull.name = "library.original.hit";
  hull.visible = hull.matrixAutoUpdate = false;
  mesh.add(hull);
  picks.push(hull);
}

/** Hold on to the exact source hit geometry and light wave. Disabling
 * the material also prevents a second cast in the shared live sun map. */
export function retainLibraryTargets(root: Object3D, panels: Panel[], picks: Mesh[]) {
  const hidden = new Set(panels.filter(p=>!p.chart.keep).map(p=>p.mesh));
  const shared = new Set<Material>();
  root.traverse(o=>{
    const m = o as Mesh;
    if (m.isMesh && !hidden.has(m) && !Array.isArray(m.material)) shared.add(m.material);
  });
  for (const {mesh:m,chart} of panels) {
    if (chart.keep) {
      separate(m,chart.keep,picks);
      if (chart.vertices===383578 && m.material instanceof MeshBasicMaterial &&
          !(typeof window!=="undefined" && /[?&]scriptureStone=0\b/.test(window.location.search))) {
        dressDais(m.material);
      }
      continue;
    }
    const material = m.material as Material;
    if (shared.has(material)) m.material = new MeshBasicMaterial({ visible:false, side:material.side });
    else material.visible = false;
    m.visible = false;
    for (const attribute of Object.keys(m.geometry.attributes)) {
      if (attribute!=="position") m.geometry.deleteAttribute(attribute);
    }
  }
}
