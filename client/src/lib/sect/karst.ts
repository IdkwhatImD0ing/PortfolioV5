import { fractureBeds, mirrorFace } from "./island-beds";
import { seededRandom, seedOf } from "./travel";

/** The remote spires stay in the backdrop while Blender terrace meshes stream in. */
export interface Crag {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  angle: number;
  /** Outward shift of the foot, metres. */
  spread: number;
  /** Sideways slip shared by slabs on the same fault, metres. */
  lean?: number;
  /** Additional vertical drop along a half-width, metres. */
  dip?: number;
  light: number;
  pine: boolean;
  /** A narrow joint or a hanging slab with shrubs instead of a full tree. */
  lip?: boolean;
  /** Closes to a broken point in the air instead of a buried foot. */
  pendant?: boolean;
  /** The hand-set Mirror beds occupy this sector when enabled. */
  mirrorWall?: boolean;
}

// Surveyed shoulders of the taller peaks which surround the path. [east, height,
// south, radius, exposed face height, optional widening per metre of descent].
// Radii follow the exposed face just below each crown, then widen down the slope.
const SHOULDERS = [
  [217, 124, -208, 12.5, 92, 0.076], [-183, 227, -230, 12.8, 179, 0.023],
  [-229, 177, -227, 6.3, 139, 0.012], [-232, 190, -400, 12, 124, 0.28],
  [-126, 155, -452, 9, 69], [70, 166, -504, 12, 82], [170, 279, -636, 9, 167],
  [-200, 196, -746, 14, 82], [-462, 332, -898, 18, 151], [180, 329, -946, 11, 154],
  [260, 333, -1112, 14, 129], [-56, 317, -1282, 13, 118], [200, 416, -1652, 16, 159, 0.13],
  [330, 392, -1538, 13, 114, 0.035],
  // Shrine peaks. Their unbroken cones were retained in world.py so the
  // little temple platforms still fit. Keep the original surface at centre.
  [520, 290, -1050, 23, 203, 0.167], [-359, 174, -439, 19.5, 141, 0.152],
  [-219, 181, -917, 18, 93, 0.19], [330, 300, -1760, 21, 167, 0.167],
] as const;

export function karstRelief(): Crag[] {
  const out: Crag[] = [];
  function wall(id: string, x: number, y: number, z: number, radius: number, drop: number, slope = 0) {
    const random = seededRandom(seedOf(id));
    const n = radius >= 18 ? 15 : 10;
    const phase = random() * 6;
    for (let i = 0; i < n; i++) {
      const a = phase + ((i + random() * 0.54) * 2 * Math.PI) / n;
      if (random() < 0.07) continue;
      const size = radius * (0.21 + 0.23 * random());
      // Long sweeps of intact rim separated by weathered saddles. Expose
      // some of the upper beds against the sky, others far down the face.
      const ridge = 0.5 + 0.32 * Math.sin(a * 3 + phase) + 0.18 * Math.cos(a * 5);
      const ledge = drop * (0.29 * ridge ** 2 + 0.18 * random() ** 3 - 0.038);
      const flank = radius + ledge * slope;
      // A broad buttress and its split-off fins. Their joint lines follow the
      // parent face and their tops fall away from its high point.
      // A distant needle only needs the principal shaft and one spur.
      for (let j = 0; j < (radius >= 18 ? 3 : 2); j++) {
        const angle = a + ((j === 0 ? 0 : j === 1 ? -1 : 1) * size * (0.45 + 0.55 * random())) / radius;
        const width = size * (j ? 0.27 + 0.41 * random() : 1);
        const depth = width * (0.88 + 0.47 * random());
        const sink = ledge + (j ? random() * 0.19 * drop : 0);
        const reach = flank + (sink - ledge) * slope + (j ? 0.58 * size : -0.07 * size) + (random() - 0.32) * width;
        const height = (drop - sink) * (0.9 + 0.24 * random());
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        out.push({
          x: x + reach * dx, y: y - sink, z: z + reach * dz,
          mirrorWall: mirrorFace(x, z, dx),
          width: width * (j ? 1.23 : 1.65), height, depth, angle,
          spread: height * (slope + (random() - 0.48) * 0.035) - 0.63 * width,
          light: (x === 520 ? 0.51 : 0.83) * (0.64 + random() * 0.41)
            * (0.62 + 0.38 * Math.max(0, -0.94 * dx + 0.31 * dz)),
          pine: j === 0 && random() < 0.6,
        });
      }
    }
  }
  for (const [x, y, z, r, h, slope] of SHOULDERS) wall(String(z), x, y, z, r, h, slope);
  // Surveyed, shallow beds just below the shrines. The gap between the
  // main buttresses is broadest on the south-west face of the east peak
  // and the south-east face above the bridge. Staggered lips catch trees
  // and break the uninterrupted face without lifting the temple plinth.
  for (const [x, y, z, width, depth, height, angle, spread, light, pine] of [
    [500, 290, -1042, 15, 8.5, 88, 158, 10, .36, 0],
    [501, 288, -1035, 12, 9, 121, 143, 18, .48, 0],
    [493, 279, -1039, 6, 6, 76, 160, 8, .31, 1],
    [499, 267, -1026, 10, 7, 125, 134, 19, .37, 1],
    [491, 255, -1029, 8, 6, 101, 138, 9, .26, 0],
    [488, 228, -1026, 5, 8, 108, 141, 12, .32, 1],
    [-228, 188, -388, 9, 4, 57, 72, 12, .34, 0],
    [-222, 181, -388, 6, 6, 75, 51, 17, .38, 1],
    [-225, 171, -381, 7, 5, 72, 72, 16, .27, 1],
    [-230, 164, -376, 8, 6, 69, 89, 17, .34, 0],
  ]) {
    out.push({ x, y, z, width, height, depth, angle: angle * Math.PI / 180, spread, light, pine: !!pine });
  }
  return out;
}

function bridgeLedges(): Crag[] {
  const out: Crag[] = [];
  for (const [x, y, z, width, depth, height, angle, spread, light, pine] of [
    // The exposed corner across the bridge. The original silhouette
    // ends in two triangles just above the treeline. Put the roots of
    // these ledges back into the wall as they descend.
    [155, 82, -211, 9, 6, 46, 137, -5, .42, 1],
    [151, 77, -210, 5, 5, 38, 158, -6, .55, 0],
    [159, 79, -208, 7, 5, 39, 123, -5, .43, 1],
    [160, 66, -204, 4, 5, 28, 111, -8, .29, 0],
    [156, 60, -205, 6, 4, 26, 138, -6, .38, 1],
    // Split the little rock supporting the pine grove. Keep all growth
    // below the surveyed root plate at 42 m.
    [73.7, 40.8, -31.1, 2.6, 1.8, 18, 171, -4, .39, 0],
    [74.3, 39.7, -28.2, 2.1, 1.6, 14, 135, -2, .24, 0],
    [73.6, 38.3, -33.9, 1.7, 1.5, 15, 192, -4, .51, 0],
  ]) {
    out.push({ x, y, z, width, height, depth, angle: angle * Math.PI / 180, spread, light, pine: !!pine });
  }
  return out;
}

// Small isolated cones and the closest stacks seen looking across the bridge.
// World coordinates of the upper rim, half-width, and vertical extent from
// connected components of the shipped rock batches (craft-reference.mjs).
const ISLETS = [
  [111.3,47.3,-87.3,4.9,12.6], [274.4,180,-2.9,14.4,39.5],
  [-144.4,41.1,10.2,12,32.6], [-179.5,124,44.3,10.8,26.2],
  [364,97.5,-154.1,7.3,16.4], [404,131.8,-486.5,25.5,54.9],
  [306,149.7,-306,22,47.4], [198,128.5,-172.4,5,14.1],
  [-166.6,199.7,-49,5.6,13.5], [-325.5,132.8,.9,12,27.8],
  [-309.6,227.1,-466.9,21.7,44.7], [-108.1,301.7,-1384.1,17.5,55.5],
  [489.1,55.2,-368.6,6.6,15.6], [536.5,372.3,-552.3,11.4,24.9],
] as const;

// Compass of the long overhangs, chosen separately at the two sides
// of the valley. A uniform cone puts the same point under every tree.
const WINGS = [-117, 108, 179, -77, 18, 152, 27, -123, 40, 120, -97, -30, 127, -119, 81, 14, 202];
const REMOTE = [
  // far.c11 and far.c13 share a tree-covered top. The other island
  // is in the opening to the right of the library (far.c3).
  [-615,237,-481,29,67], [844.2,219,-740.8,7.6,19.5],
  [242.33,41.1,59.19,7,16.6],
];

function weatheredIslets(out: Crag[]) {
  const sites = [...ISLETS, ...REMOTE];
  for (let site=0; site<sites.length; site++) {
    const [x, y, z, r, drop] = sites[site];
    const rand = seededRandom(seedOf("fault" + z));
    const bearing = WINGS[site] * Math.PI/180;
    const count = r < 8 ? 4 : r < 20 ? 6 : 7;
    for (let j=0; j<count; j++) {
      // Tall slabs shelter the top of a lower, narrower one. A short
      // outward step catches a pine, with a chisel of rock below it.
      const a = bearing + (j + .32 * (rand()-.5)) * Math.PI*2/count;
      const dx = Math.cos(a), dz = Math.sin(a);
      const shelf = j === 0;
      const spur = j === Math.ceil(.56*count);
      const sink = shelf ? -.044 : .127*rand()**2;
      const at = r * ((shelf ? .91 : .62 + .18*rand()) - sink*.69);
      const w = r*(.33+.21*rand()), d = r*(shelf ? .57 : .34+.16*rand());
      const fall = shelf ? .38 + rand()*.18 : spur ? .82 : .35+.47*rand();
      const reach = -r*(shelf ? .17 : .12 + .34*fall);
      const light = .36+.25*rand()+.18*Math.max(0, -.94*dx+.31*dz);
      const lane = (rand()-.5)*.57*w;
      const place = (offset:number, side:number, top:number, width:number, depth:number,
        height:number, spread:number, value:number, lip:boolean, pine:boolean) => {
        out.push({
          x:x+offset*dx-side*dz, y:y-drop*top, z:z+offset*dz+side*dx,
          width, depth, height:drop*height, angle:a, spread, lean:lane,
          light:value, lip, pine, pendant:true,
        });
      };
      const tree=shelf || rand()<.28;
      place(at, 0, sink, w, d, fall, reach, light, true, tree && site>=4);
      const step = sink + .018 + .084*rand();
      place(at+.46*d, -.45*w, step, .52*w, .63*d, fall*(.46+.35*rand()),
        reach*.53, light*(.88+.31*rand()), true, false);
      if (shelf || spur) place(at+.1*d, .52*w, sink+.21*fall, w*.36, d*.51, .63,
        reach*.86, light*.73, false, false);
    }
    // A fault closer to the core gives the bottom a smaller second tooth.
    const a=bearing+Math.PI*.23, radius=r*.35;
    out.push({
      x:x+radius*Math.cos(a), y:y-.46*drop, z:z+radius*Math.sin(a),
      width:r*.214, depth:r*.183, height:drop*(.45+.18*rand()), angle:a,
      spread:-r*.18, light:.36, pine:false, pendant:true,
    });
  }
  // Narrow bark tubes seen end-on read as stray lines. Follow them
  // with darker pointed cornices rooted in the same sockets.
  for (const [x,y,z,w,h,a] of [
    [-626.0,236.6,-509.2,3.5,29,-101], [-614.1,236.6,-512.2,4.5,26,-80],
    [-603.4,236.6,-456,3.4,38,67], [-618.7,236.6,-452.2,4.4,48,89],
    [-625.9,236.6,-454.2,2.8,25,112], [-138.8,40.9,-.96,2.37,17,-61],
    [113.7,47,-83.62,.82,8.85,61], [111.08,47,-82.8,.7,7.73,92],
    [278.3,179.5,-15.8,1.8,27,-71], [261,179.4,-7.88,2.4,26,-161],
    [237.6,40.8,54.3,1.2,11.2,220], [238.8,40.8,65,1.1,11.6,138],
    [243.1,40.9,52.9,2.17,7.8,260], [245.7,40.7,65.3,1.69,7.3,60],
  ]) out.push({x,y,z,width:w,depth:w*.86,height:h,angle:a*Math.PI/180,
    lean:0,spread:-.38,light:.45,lip:true,pine:false,pendant:true});
  islandShelves(out,sites);
  fractureBeds(out,sites);
}

// Larger ledges occupy the joints between columns. The compass points
// out of the visible cliff, with a common bedding dip running across the
// exposed faces. Survey coordinates come from the two gate A1 rock
// charts, proxy.mirror.c3 and the permanent far.c3/c11/c13 terrain.
function islandShelves(out: Crag[], sites: readonly (readonly number[])[]) {
  type Course = readonly [lateral:number, outward:number, rise:number, width:number,
    depth:number, fall:number, drift:number, foliage?:number];
  function bed(site:readonly number[], bearing:number, dip:number, courses:readonly Course[]) {
    const [x,y,z,r,drop]=site;
    const angle=bearing*Math.PI/180, dx=Math.cos(angle), dz=Math.sin(angle);
    const rand=seededRandom(seedOf("sill"+z));
    // Horizontal distances, rise and drift in hundredths of a radius.
    // Fall is a percentage of the original height. Columns grow from
    // inside the rim, with their feet below and behind the broken lip.
    const m=r*.01;
    for (const [side,forward,rise,w,d,h,drift,plants] of courses) {
      const width=m*w, depth=m*d, height=drop*h*.01;
      out.push({
        x:x+m*(dx*forward+dz*side), y:y+m*rise, z:z+m*(dz*forward-dx*side),
        angle, width, depth, height, lean:-m*drift,
        spread:-Math.min(height*.34,r*(.11+.26*rand())),
        dip:width*(dip+.12*rand()-.06),
        light:.34+.19*rand()+.17*Math.max(0,-.94*dx+.31*dz),
        pendant:true, lip:!!plants, pine:plants===2,
      });
    }
  }
  // Two banks over the east flight. A cleft separates the front wall
  // from its narrow neighbour, with a broken transverse sill below.
  bed(sites[0],137,.16,[
    [-49,51,9,61,46,68,14,1],[-28,84,2,39,28,34,-8,1],
    [-62,77,-77,28,32,42,23,1],[37,79,-26,61,32,24,-19,1],
    [77,46,-46,31,39,34,-8],[8,37,-96,39,42,67,-7],
    [-21,19,-189,33,33,30,14],[46,42,-93,18,29,43,-14],
  ]);
  bed(sites[1],176,-.29,[
    [23,57,8,64,48,75,-25,1],[-34,68,-43,48,36,30,-23,1],
    [11,55,-151,61,39,31,9],[-29,39,-173,28,33,50,25],
    [27,26,-205,32,31,34,-9],[69,43,-28,36,33,46,11,1],
    [4,27,-179,22,27,32,-31],
  ]);
  // Along the returning side of the valley, lift one side of the pine
  // grove and inset the next bank. Plant the shoulders at different levels.
  bed(sites[2],-11,.17,[
    [-23,67,-7,55,39,49,12,1],[-51,73,-43,31,39,24,17,1],
    [6,85,-22,26,27,41,14],[84,36,11,52,47,28,-3,1],
    [51,62,-57,44,48,24,3,1],[58,51,-88,26,36,43,-18,1],
    [-17,52,-123,42,44,32,12,1],[-42,56,-122,22,32,15,19,1],
    [15,32,-188,43,23,34,-3],
  ]);
  // The low sun picks out these three silhouettes. A slanting shelf,
  // a taller split summit, then two overlapping buttes in the distance.
  bed(sites[3],-8,-.27,[
    [-75,29,5,50,54,61,21,1],[-121,32,-32,43,37,22,12,1],
    [-64,59,-63,39,42,57,-15],[-47,83,-89,34,24,22,-5,1],
    [23,44,-37,54,45,70,-14,1],[22,72,-94,28,33,54,-41,1],
    [69,30,-69,42,43,23,-28,1],[48,52,-128,34,32,23,-22],
    [-24,28,-156,49,35,33,-32],[-59,29,-173,29,22,34,-11],
    [-72,48,43,34,34,31,-9,1],
  ]);
  bed(sites[9],3,.11,[
    [-57,34,93,43,47,57,24,1],[-25,53,55,34,37,49,-9,1],
    [-73,34,16,31,44,72,-15,1],[11,57,-41,27,46,61,22],
    [54,38,-64,53,37,33,-18,1],[22,25,-110,32,43,57,-8],
    [-12,26,-158,31,36,35,9],[-53,25,-108,39,29,31,14,1],
  ]);
  bed(sites[14],39,-.16,[
    [-96,8,-30,52,44,28,14,1],[-66,32,15,54,48,54,-27,1],
    [-9,61,-57,91,45,48,-23,1],[-41,47,-119,40,33,29,-1],
    [65,31,-39,74,53,53,8,1],[89,56,-65,43,33,33,-19,1],
    [78,25,53,37,49,53,-19,2],[128,26,-39,34,41,27,-27,1],
    [62,44,-115,35,35,38,21],[17,34,-161,34,29,32,9],
    [-74,34,-83,31,33,38,14,1],
  ]);
  bed(sites[15],165,.23,[
    [51,41,9,77,59,48,9,1],[36,54,-67,42,52,62,-29],
    [-48,49,-35,34,42,49,-21,1],[4,29,-175,32,32,36,14],
  ]);
  // East of the gate, seven old roots project clear of the undercut
  // and the light right down the centre nearly splits the body in two.
  bed(sites[16],188,.19,[
    [-77,38,-8,41,39,59,21,1],[-32,73,27,56,39,66,-9,1],
    [-49,79,1,45,38,29,4,1],[31,71,2,67,41,38,-9,1],
    [59,53,-23,38,44,48,-9,1],[-3,47,-57,35,46,79,9],
    [-23,31,-123,47,47,43,12],[15,18,-166,28,43,34,-9],
  ]);
  // The tall stacks behind the bridge still meet the valley floor.
  // A stair of ledges splits their two straight, sky-facing edges.
  bed([-234,72.3,72.8,17,91],-20,.13,[
    [-69,41,-14,31,46,53,-21,1],[-104,33,-75,43,46,37,17,1],
    [-84,66,-108,42,36,51,26,1],[-33,73,11,41,48,84,14,1],
    [29,73,-48,55,41,66,9,1],[56,76,-96,24,41,33,-8,1],
    [78,31,-29,21,38,39,-14,1],[84,24,-193,31,37,56,-17,1],
  ]);
  bed([-266,50.3,100,9,73],-20,-.08,[
    [-44,39,26,72,59,73,-15,1],[-92,43,-32,42,48,55,8,1],
    [-84,58,-135,65,39,41,-25,1],[61,73,-34,83,48,61,-17,2],
  ]);
  // Narrower cross-joints on the weather side interrupt the face of a
  // long drop. Leave channels of sky between the lower teeth.
  bed(sites[3],-8,-.19,[
    [0,24,-189,23,29,27,-9],[-88,37,-93,38,27,21,19,1],
    [88,34,-82,28,40,22,-8,1],[13,76,-27,49,32,21,11,1],
  ]);
  bed(sites[9],3,.18,[
    [-93,17,-64,47,48,55,21,1],[-59,33,-134,42,31,28,14,1],
    [-96,71,-96,24,27,37,-2,1],[44,43,-93,53,51,23,19,1],
    [18,65,-144,27,38,35,-14],
  ]);
  bed(sites[14],39,-.13,[
    [62,58,29,32,32,31,-18,1],[-99,16,-91,26,49,45,-4,1],
    [-88,44,-129,41,33,33,18,1],[-21,72,-108,31,36,42,-6],
    [86,28,-121,46,39,28,-16,1],
  ]);
  bed(sites[2],-11,.11,[
    [89,48,-76,26,24,25,-14,1],[105,24,17,23,32,26,-8,1],
    [76,47,17,22,27,21,18,1],
  ]);
  bed(sites[1],176,-.23,[
    [-72,16,-86,39,54,39,16],[-11,84,-96,57,24,22,-19,1],
    [51,29,-143,48,36,34,8],
  ]);
  bed(sites[0],137,.16,[
    [48,42,-77,51,42,33,8,1],[24,51,-111,32,39,34,24],
    [2,29,-158,69,32,32,11],
  ]);
  bed([299.6,88.75,59.3,24,123],185,.09,[
    [-66,62,-126,26,52,46,11,1],[-27,81,-151,47,39,67,9,1],
    [22,73,-213,35,48,59,-23,1],[51,51,-159,31,52,41,8,1],
    [78,37,-101,33,34,58,12,1],[67,55,-287,53,55,27,-29,1],
    [-77,46,-229,47,52,53,7,1],[-41,96,-249,29,53,33,-4,1],
    [-88,11,-281,41,37,29,12,1],
  ]);
  // Through the gaps in the west grove, four much farther shelves emerge
  // from the cloud bank. Their far.c13 to c15 charts keep their thin roots.
  bed([-621.3,25,102.8,8.5,20.5],-10,.16,[
    [-53,36,24,59,61,77,14,1],[53,48,-16,66,43,44,9,1],
    [-18,41,-72,63,47,77,17],[76,34,-46,42,41,48,-16],
  ]);
  bed([-839,49.8,47.1,23,50],-4,-.21,[
    [-74,29,-11,49,47,49,-13,1],[-15,59,4,77,44,67,-11,1],
    [65,43,31,52,48,53,9,1],[87,26,-43,32,46,57,-17],
    [-38,41,-97,41,43,47,8],[22,21,-109,47,36,58,9],
    [46,48,-45,51,57,49,-17],
  ]);
  bed([-1008,59,-104.4,35.2,70.7],5,.13,[
    [-75,32,-17,36,46,34,13],[-37,51,19,57,51,81,18,1],
    [36,52,-7,55,48,63,-7,1],[74,34,-43,42,54,53,3],
    [-29,41,-65,58,51,58,-3],[-7,24,-127,41,42,42,18],
    [23,39,-84,51,36,39,-7],
  ]);
  bed([-716,-2,178.6,11,25.4],-15,-.14,[
    [-48,36,-9,62,56,52,-22],[42,33,24,83,61,71,4,1],
    [9,31,-99,49,47,66,8],
  ]);
  // A single outcrop stands between the first stair and the mirror. It
  // fills opposite edges of the two views. Follow the eight long roots
  // of mirror.A0 without burying the grove or its patch of flowering trees.
  bed([-460.77,139.5,-183.68,34.25,84.5],12,.17,[
    [-79,32,3,23,34,49,7,1],[-51,64,6,32,43,61,-8,1],
    [-19,71,-9,47,38,41,27,1],[73,58,26,31,37,76,-6,1],
    [68,11,-7,39,44,34,-9,1],[43,-72,-7,36,42,48,11],
    [-4,-78,-21,34,39,31,-12],[-78,57,-77,19,26,16,2,1],
    [81,-16,-23,21,37,41,5,1],[39,79,-31,26,39,41,12,1],
    [-37,63,-63,43,43,42,21,1],[-39,59,-117,25,39,27,14],
    [1,49,-119,38,33,48,-25],[27,34,-122,24,21,21,-8],
    [-7,28,-191,22,23,26,6],[62,42,-81,31,31,25,4,1],
    [9,74,-82,26,32,39,-8,1],[-17,66,-157,31,26,24,-19,1],
  ]);
  // Smaller ridges continue across the mouth of the valley. Keep single
  // dark shoulders and large gaps at this scale, as on the far shore.
  bed([-442.69,33.4,127.04,9.4,21.2],-23,-.14,[
    [-42,51,13,67,47,65,7,1],[42,56,-9,68,46,71,18,1],
    [86,37,-37,31,41,58,-6],[-11,37,-93,45,34,65,11],
    [-52,25,-66,46,41,46,-13],
  ]);
  bed([-439.5,53.5,203.2,4.75,11.4],-18,.31,[
    [52,34,-19,57,41,44,12,1],[-37,42,8,76,57,78,-6,1],
    [19,41,-81,46,49,74,-7],
  ]);
  bed([-797.5,177,-212.36,7.7,21.35],4,-.14,[
    [-67,48,9,51,56,61,17,1],[27,31,-28,87,54,54,-9,1],
    [-4,27,-128,58,42,59,24],
  ]);
  bed([-616.17,179.8,-272.05,5.55,14.1],7,.09,[
    [-51,33,-21,57,59,63,21],[39,36,15,51,58,49,11,1],
    [-5,47,-98,51,48,67,-16],
  ]);
  bed([-618.5,-1,-283.08,4.16,10.45],22,.15,[
    [49,29,-17,59,54,59,13],[-17,47,4,94,67,78,16,1],
    [-5,26,-132,48,54,56,-17],
  ]);
  bed([-548.3,90,-180.3,4,10.16],13,-.18,[
    [42,35,-9,74,57,63,13],[-49,26,14,64,49,73,8,1],
    [4,52,-121,55,55,59,11],
  ]);
  // In the saddle between the near shafts, the old sheer drop rises
  // above the sun. Offset its shoulders and leave the saddle open.
  bed([-330.23,118.8,120.02,28.4,138.2],-22,.19,[
    [-59,37,-19,26,27,38,9,1],[-68,51,-87,32,29,52,8,1],
    [-21,64,-18,29,34,65,-4,1],[17,73,-47,32,19,34,3,1],
    [47,51,-38,28,31,42,9,2],[69,21,-96,24,36,34,-14,1],
    [62,41,-178,31,37,53,-4,1],[-68,28,-152,25,41,47,17,1],
  ]);
  bed([-41.27,106.2,-412.8,4.32,10.94],44,.15,[
    [-43,48,14,62,49,57,14,1],[53,37,-13,67,47,67,-4,1],
    [-4,42,-61,51,41,83,3],
  ]);
  bed([-117.57,94.1,-471.59,5.2,13.16],35,-.22,[
    [44,39,4,72,47,63,-5,1],[-43,33,-41,71,52,54,12],
    [-11,47,-124,31,48,61,-17],
  ]);
  bed([-460.77,139.5,-183.68,34.25,84.5],12,-.24,[
    [28,76,7,31,42,33,-17,1],[82,56,-67,14,19,43,7],
    [-42,36,-161,27,33,23,26],[-54,87,-8,29,21,25,-9,2],
    [79,61,36,21,23,31,-6,1],[78,51,-39,29,31,21,-4,1],
  ]);
  bed(sites[9],3,-.17,[[86,-46,1,21,37,47,5,1]]);
  bed([-839,49.8,47.1,23,50],-4,-.21,[[-86,74,-28,22,29,66,4]]);
  bed([-41.27,106.2,-412.8,4.32,10.94],44,.15,[[33,38,-92,29,28,29,11]]);
  bed([-616.17,179.8,-272.05,5.55,14.1],7,.09,[[32,35,-76,31,34,46,17]]);
}

// Neighbouring shafts of the same summits. Use only partial faces here.
// East of the bridge the rock is seen from behind during a right turn.
const OUTLIERS = [
  [244,159,-58,13.8,127,.035], [229,135,-31,8.9,125,.018],
  [245,107,-89,6.2,88,.022], [282,142,-77,6.3,108,.014],
  [300,89,59,15.2,91,.086], [-158,104,-211,7.1,87,.022],
  [-154,157,-463,8.1,76,.037], [75,160,-485,9.8,92,.028],
  [149,242,-665,6.8,121,.019], [187,236,-654,8.3,131,.024],
  [302,325,-1140,14.8,143,.027], [313,301,-1133,7.9,114,.018],
  [357,368,-1485,8.1,162,.023], [308,371,-1569,5.2,132,.021],
] as const;

/** Secondary fracture planes, on the same material and in the same draws
 * as the principal buttresses. They turn inward below the hanging islets. */
export function jointRelief(weathered = true): Crag[] {
  const out: Crag[] = [];
  for (const [x, y, z, r, drop, slope = 0] of [...SHOULDERS, ...OUTLIERS]) {
    const rand = seededRandom(seedOf("joint" + z));
    // Concentrate the softer rock along a few large incursions. Some
    // scallops follow a crack for most of the height, some break off high.
    const n = r > 10 ? 5 : 3;
    const bearing = Math.atan2(-530-z,-x);
    for (let j = 0; j < n; j++) {
      const a = bearing + j * 2.4 + rand() * .72;
      // Leave the little temple on the east summit visible from the library.
      const top = Math.max(x === 520 ? 18 : -Infinity, (.48 * rand() ** 1.4 - .055) * drop);
      const run = (drop - top) * (.47 + .59 * rand());
      const w = (.19 + .35 * rand()) * r;
      for (let k=0; k<3; k++) {
        const alpha = a + (k - 1) * w / r * (.65 + .23 * rand());
        const dy = .09 * k * rand() * drop;
        const radius = r + (top + dy) * slope + w * (.43 + .33*k);
        const width = w * (1.23 - .42*k);
        const reach = run * (1 - .13*k);
        // Cut the base back into the supporting mass. A free end viewed
        // from below the mirror terrace otherwise exposes a flat shelf.
        const foot = Math.min(r*.68, r - 1.48*width) + (top + dy + reach)*slope*.86;
        out.push({x:x + Math.cos(alpha)*radius, z:z + Math.sin(alpha)*radius, y:y-top-dy,
          mirrorWall: mirrorFace(x, z, Math.cos(alpha)),
          width, depth:width*(1.1 + .47*rand()), height:reach, angle:alpha,
          spread: foot-radius, light:.30+.36*rand(),
          lip:true, pine: k===0 && rand()<.8});
      }
    }
  }
  out.push(...bridgeLedges());
  if (weathered) {
    // The 7.5 m grid at the southern edge of gate.A1 climbs 29 m
    // in a single cell. Stitch across its two exposed triangular fins.
    for (const [x,y,z,width,depth,height,angle,spread,light] of [
      [238,12.7,6,6.8,4.2,34,121,3.4,.27],
      [246,14.35,8.7,7.2,4.4,37,97,4.5,.52],
      [249.5,11.7,11.3,4,3.1,32,111,3.4,.31],
      [255,15.75,9.6,6.8,5.6,39,87,4.9,.44],
      [264,13.6,9.3,7.7,4,34,75,4.2,.37],
      [271,9,7,6.6,3.5,32,64,4.1,.24],
    ]) out.push({x,y,z,width,depth,height,angle:angle*Math.PI/180,spread,light,pine:false});
    weatheredIslets(out);
    return out;
  }
  for (const [x, y, z, r, drop] of ISLETS) {
    const rand = seededRandom(seedOf("islet" + z));
    const n = r >= 9 ? 14 : 9;
    for (let i=0; i<n; i++) {
      const a = (i+rand()*.62)*Math.PI*2/n;
      const t = .22*rand()**2;
      const radius = r*(.80 - t*.63);
      const width = r*(.28+.27*rand());
      const length = .43+.51*rand();
      out.push({x:x+Math.cos(a)*radius, z:z+Math.sin(a)*radius, y:y-drop*t,
        width,depth:width*.94,height:drop*length, angle:a,
        spread:-radius*(.13+.72*length), light:.31+.35*rand(), lip:true, pendant:true, pine:false});
    }
  }
  return out;
}
