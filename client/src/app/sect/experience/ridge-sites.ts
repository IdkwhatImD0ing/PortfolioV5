import { BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, type Object3D, Vector3 } from "three";

/** Cap centres at the two turns of each side roof and the corner of the
 * high roof. Measured from the seated blocks in the two gate exports.
 * Mirror across the avenue and the plane z = 12. All caps point outwards. */
const hips = [
  [[9.5334,61.5208,2.8073], [9.2207,61.3307,2.4949], [8.7589,61.1820,2.0330]],
  [[13.3802,56.8207,2.1519], [13.0616,56.6531,1.8333], [12.5917,56.6249,1.3634]],
  [[6.3523,56.8207,2.1519], [6.6710,56.6531,1.8333], [7.1409,56.6249,1.3634]],
  [[17.0122,54.1893,2.0922], [16.6928,54.0255,1.7728], [16.2229,54.0146,1.3029]],
  [[10.8655,54.1893,2.0922], [11.1849,54.0255,1.7728], [11.6548,54.0146,1.3029]],
];

export function ridgeMatrices(station: 0 | 1 | 2) {
  const matrices: Matrix4[] = [];
  const size = new Vector3().setScalar([.547,.521,.808][station]);
  for (const row of hips) {
    const [x,y,d] = row[station], dir = Math.sign(row[0][0]-row[2][0]);
    for (const side of [-1,1]) for (const front of [-1,1]) {
      const m = new Matrix4().makeRotationY(Math.atan2(-front,dir*side)).scale(size);
      matrices.push(m.setPosition(x*side,y,12+front*d));
    }
  }
  return matrices;
}

interface Source {
  name: string;
  count: number;
  vertices: number;
  signature: number;
  ranges: [number,number][];
  craft?: boolean;
}

// The original figures, end tiles, bell assemblies and two ornaments
// are separate islands. These half-open ranges preserve the actual
// sign, its lettering, roundel backings, rafters and all ridge courses.
const sources: Source[] = [
  {
    name:"baked.gate_A0.detail.tiles.surface.glaze", count:413058, vertices:143320, signature:3827390999,
    ranges:[
      [0,18801], [29457,38013], [44637,50697], [71985,90513], [115857,124221],
      [141117,147033], [213297,232098], [240594,249150], [254526,260586],
      [281874,300840], [308040,316704], [321600,328026], [345930,364896],
      [374112,382776], [388728,395154],
    ],
  },
  {
    name:"baked.gate_A0.surface.metal", count:210198, vertices:64034, signature:3281733135,
    ranges:[[0,2964],[5964,126804],[203010,210198]],
  },
  {
    name:"baked.craft.gate", count:811851, vertices:190084, signature:3146089607,
    ranges:[[692484,716580]], craft:true,
  },
];

function shifted(source: Source, count: number): Source {
  if (!source.craft || count===source.count) return source;
  // Depending on the tier, the pine sprays and/or the raised bay have
  // already been removed. Only the last lantern follows the hip trim.
  const pine = 8*(2436+242*180), bay = 47592, last = 14256;
  const difference = source.count-count;
  const prefix = difference===pine ? pine : difference===bay || difference===pine+bay ? difference-last : 0;
  if (!prefix) return source;
  const [first,end] = source.ranges[0];
  return { ...source, count, ranges:[[first-prefix,end-prefix]] };
}

function matches(m: Mesh, source: Source) {
  const g = m.geometry, p = g.attributes.position, ix = g.index?.array;
  if (!ix || ix.length !== source.count || p.count !== source.vertices ||
      !("isInterleavedBufferAttribute" in p) || p.offset || p.data.stride !== 4 ||
      !p.normalized || !(p.array instanceof Int16Array)) return false;
  m.updateWorldMatrix(true,false);
  const matrix = source.craft
    ? new Matrix4().makeScale(59.47335,32.97016,80.82231).setPosition(-.22664,31.25268,20.52033)
    : new Matrix4().makeScale(17.546625,17.546625,17.546625).setPosition(0,52.58515,12);
  if (matrix.elements.some((v,i)=>Math.abs(v-m.matrixWorld.elements[i])>.001)) return false;
  // FNV-1a over the selected index stream and quantised positions.
  // Never partially dress a different export with the same dimensions.
  let h = 0x811c9dc5;
  for (const [a,b] of source.ranges) for (let i=a; i<b; i++) {
    const j = ix[i];
    h = Math.imul(h^j,0x1000193);
    h = Math.imul(h^p.array[4*j],0x1000193);
    h = Math.imul(h^p.array[4*j+1],0x1000193);
    h = Math.imul(h^p.array[4*j+2],0x1000193);
  }
  return (h>>>0) === source.signature;
}

function remove(g: BufferGeometry, ranges: [number,number][], retain: boolean) {
  const ix = g.index!.array;
  const retired = retain ? ix.slice(0,ranges.reduce((n,[a,b])=>n+b-a,0)) : null;
  let removed = 0, prev = 0;
  for (const [a,b] of ranges) {
    retired?.set(ix.subarray(a,b),removed);
    if (removed) ix.copyWithin(prev-removed,prev,a);
    removed += b-a;
    prev = b;
  }
  ix.copyWithin(prev-removed,prev);
  g.setIndex(new BufferAttribute(ix.subarray(0,ix.length-removed),1));
  return retired;
}

/** Keep the coarse shapes as the existing landmark's picking hull.
 * The picking BVH works on plain meshes, the render uses instances.
 * They share positions. Only the removed indices need a second buffer. */
function separate(m: Mesh, source: Source, picks: Mesh[]) {
  const g = m.geometry;
  const retired = remove(g,source.ranges,!source.craft);
  if (!retired) return;
  const hull = new BufferGeometry();
  hull.setAttribute("position",g.attributes.position);
  hull.setIndex(new BufferAttribute(retired,1));
  // liveCasters examines the material even under hidden groups.
  // Keep the source winding for picking, never shadow the replacement.
  const side = Array.isArray(m.material) ? m.material[0].side:m.material.side;
  const proxy = new Mesh(hull,new MeshBasicMaterial({ side, visible:false }));
  proxy.name = "gate.ridge.picking";
  proxy.visible = false;
  proxy.matrixAutoUpdate = false;
  m.add(proxy);
  picks.push(proxy);
}

export function separateRidgeFigures(root: Object3D, picks: Mesh[]) {
  const meshes: Mesh[] = [];
  const matched: Source[] = [];
  root.traverse(o=>{
    const m = o as Mesh;
    const material = m.material;
    if (!m.isMesh || Array.isArray(material)) return;
    const i = sources.findIndex(s=>s.name===material.name);
    if (i<0) return;
    const source = shifted(sources[i],m.geometry.index?.count ?? 0);
    if (matches(m,source)) {
      meshes[i] = m;
      matched[i] = source;
    }
  });
  if (sources.some((_,i)=>!meshes[i])) return false;
  matched.forEach((s,i)=>separate(meshes[i],s,picks));
  return true;
}

// Face plates on the forward eaves and their returns. Keep the supports,
// the faces themselves and the complete baked pick mesh in place.
export const rafterRuns: [number,number][] = [
  [261201,262389],[263073,263325],[274509,277425],[280413,280737],[311145,312333],
  [312693,312945],[324129,325173],[325893,326145],[336009,337053],[337953,338205],
];
const rafters: Source = {
  name:"baked.gate_A0", count:352248, vertices:154593, signature:3795245723, ranges:rafterRuns,
};

// Each plate has four corner brackets in a single island. The rafters
// above share this mesh, so sample their cap locations before this cut.
const corners: Source = {
  ...rafters, signature:4241709442,
  ranges:[[2592,19623],[39909,56910],[109749,126777],[147138,164184],[179883,196932]],
};

export function separateCorners(m: Mesh, bay: BufferGeometry, picks: Mesh[]) {
  const sleeves = bay.userData.cornerSleeves;
  if (!sleeves || !matches(m,corners)) return false;
  separate(m,corners,picks);
  remove(bay,sleeves,false);
  delete bay.userData.cornerSleeves;
  return true;
}

// The four side bays have a blind board between the architraves and a
// separate layer of thin red battens. These addresses are *after* the
// corner seats, which removes 85,155 indices ahead of all four panels.
// The central plaque and its supports are interleaved with the boards.
const lattice: Source = {
  ...rafters, count:267093, signature:820037156,
  ranges:[
    [125802,125826],[125940,125958],[126054,126084],
    [126228,126234],[126372,126396],[126420,157695],
  ],
};

export function separateLattice(m: Mesh, picks: Mesh[]) {
  if (!matches(m,lattice)) return false;
  separate(m,lattice,picks);
  return true;
}

/** Called after both the bay and the crest. Their removal makes all
 * 21 bracket sets contiguous. Validate this exact cut before replacing
 * them. The old brackets already supplied their shadow to the bake. */
export function separateBrackets(root: Object3D) {
  let craft: Mesh | undefined, plates: Mesh | undefined;
  root.traverse(o=>{
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    if (m.material.name==="baked.craft.gate") craft = m;
    if (m.material.name===rafters.name && matches(m,rafters)) plates = m;
  });
  if (!craft) return;
  const count = craft.geometry.index?.count ?? 0;
  const pine = 811851-47592-24096-count;
  if (pine!==0 && pine!==8*(2436+242*180)) return;
  const source: Source = {
    name:"baked.craft.gate", count, vertices:190084, craft:true, signature:4102312622,
    ranges:[[632940-pine,659148-pine]],
  };
  if (!matches(craft,source)) return;
  separate(craft,source,[]);
  return { plates };
}
