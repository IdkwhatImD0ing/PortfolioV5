// Survey of the open terrace rails. Coordinates are in the same Y-up metres
// as the shipped meshes. A corner post belongs to the outgoing span. The
// stair walls and the drum stones at their feet are separate assemblies.
type Station = [x: number, z: number, bays?: number];
type Run = { y: number; scale: number; path: Station[]; omitEnds?: boolean };
type Cut = [cell: number | "vcc1", vertices: number, triangles: number, hash: number, ...pairs: number[]];

export interface Balustrade {
  high: string;
  low: string;
  endGap: number;
  cuts: Cut[];
  runs: Run[];
}

// The outer lawn steps in at the eastern cliff. The two transition arcs
// keep the rail inside the grass edge, as in areas/mirror.py. Each chord
// has a mid post. Keep the original openings at the two stair landings.
function pondRim(start: number, end: number, chords: number): Run {
  const yaw = Math.atan2(95,185);
  const path: Station[] = [];
  for (let i = 0; i <= chords; i++) {
    const a = start+(end-start)*i/chords;
    const d = Math.abs((a*180/Math.PI-18+540)%360-180);
    const t = Math.max(0,Math.min(1,(d-38)/8));
    const radius = 50.5 + .75*(1-Math.cos(Math.PI*t));
    path.push([-95+radius*Math.cos(a+yaw),-185-radius*Math.sin(a+yaw),2]);
  }
  return { y: 69.6, scale: 1/1.1, path };
}

const arrival = -Math.PI/2-Math.asin(5/52);

export const balustrades: Record<string, Balustrade> = {
  gate: {
    high: "5be51197ad5c3cb1", low: "40349eae47e215e8",
    endGap: .242,
    // Each prefix ends before the first banner. Its carved socket falls
    // inside the rail envelope and must not be removed with the panel.
    cuts: [
      [0,26959,25997,-1399358819,0,6715],
      [1,26981,26294,905928644,0,6896],
      [2,27175,26176,958293383,0,4904],
      [3,27194,26445,-905748247,0,4882],
      [4,26413,26100,1641133616,0,5615],
      [5,26685,26036,220884849,0,5604],
      [6,27291,26337,-1726462033,0,7467],
      [7,27201,26574,890651650,0,7459],
    ],
    runs: [-1, 1].map((s): Run => ({
      y: 40, scale: 1,
      path: [[7.6*s,45.7,6],[7.6*s,33.6,5],[19.6*s,33.6,24],
        [19.6*s,-23.6,6],[5.6*s,-23.6,5],[5.6*s,-35.6]],
    })),
  },
  mirror: {
    high: "0824c1bcdb5dea2e", low: "ec48abc02476a314",
    endGap: .12,
    cuts: [
      [0,54066,45130,-384603871,140,29909],
      [1,40245,41052,223911245,14757,29992],
      [2,40556,39330,-1635113370,36073,39330],
      [3,45794,41389,1901764080,21713,35519],
      [4,31604,24973,-1383553050,74,8023,17934,24973],
      [5,46516,43775,-1043172281,92,16303,18828,28069,35092,43775],
      [6,45738,44275,380427195,32,5701,5733,32455],
      [7,52334,44281,-437482492,0,41329],
    ],
    runs: [
      // The zigzag walk, pavilion and dais. Angled ends measured at the
      // centrelines of the original post feet, rounded to 1 mm.
      { y: 70.55, scale: .75/1.1, path: [
        [-89.572,-164.916,3],[-94.077,-166.364,4],[-92.346,-171.749,4],
        [-98.247,-173.646,2],[-99.100,-175.307],
      ] },
      { y: 70.55, scale: .75/1.1, path: [
        [-90.138,-163.154,4],[-96.404,-165.169,4],[-94.673,-170.554,4],
        [-99.543,-172.119,2],[-100.746,-174.462],
      ] },
      { y: 70.55, scale: .75/1.1, path: [
        [-98.704,-175.796,1],[-97.216,-176.560,4],[-96.904,-182.898,4],
        [-102.237,-186.337,4],[-107.882,-183.439,4],[-108.194,-177.100,4],
        [-102.861,-173.661,1],[-101.373,-174.425],
      ] },
      { y: 71.5, scale: 1/1.1, path: [
        [-104.087,-202.038,3],[-108.776,-201.280,6],[-110.420,-211.448,10],
        [-93.341,-214.208,6],[-91.698,-204.040,3],[-96.387,-203.282],
      ] },
      pondRim(Math.asin(13/50.5)+3/50.5,arrival-3/52+2*Math.PI,89),
      pondRim(arrival+3/52,Math.asin(7.36/50.5),37),
    ],
  },
  mission: {
    high: "7e7bfa0c6cbd3758", low: "74ae83d6de26bc5b",
    endGap: .12,
    cuts: [
      [0,20453,14638,2031716418,9778,11959],
      [1,17726,13311,-1033750309,5241,9616],
      [2,20025,14097,1419409758,12489,14097],
      [4,17892,13882,-1762005492,2571,7140],
      [5,18821,15967,103739721,3853,5928],
      [7,19849,13882,1800061548,12499,13882],
      [8,13998,11125,354867582,12,1216,2979,5984],
      [10,13966,11960,-70966151,34,1539,3149,3381],
      [11,15026,12962,1560603391,1344,1748,1884,4843,5848,7826],
      [13,19058,14335,-2048371084,11963,14064],
      [14,19882,13239,2140870636,12474,13239],
      [15,20292,14891,1388320590,11450,13747],
      ["vcc1",13559,14532,-1026971392,1165,1675],
    ],
    // Retain the two drum stones and the side portal's original end
    // blocks. The uninterrupted runs return around the plaza corners.
    runs: [
      { y: 140, scale: 1.05/1.1, omitEnds: true, path: [
        [-111.248,-582.550,3],[-106.302,-586.612,7],[-115.189,-597.430,6],
        [-106.391,-604.657,10],[-102.238,-625.776,7],[-111.579,-637.148],
      ] },
      { y: 140, scale: 1.05/1.1, omitEnds: true, path: [
        [-115.387,-641.785,17],[-138.723,-670.193,10],[-158.569,-672.832,22],
        [-195.257,-642.695,10],[-196.523,-622.714,27],[-160.038,-578.298,10],
        [-138.513,-578.271,6],[-129.716,-585.497,7],[-120.830,-574.679,3],
        [-115.884,-578.741],
      ] },
    ],
  },
};

export function balustradeCell(id: string, cell: Cut[0]) {
  return id+"baked"+(typeof cell === "number" ? "A0c"+cell : cell);
}

export interface CutStone {
  x: number; y: number; z: number;
  dx: number; dz: number;
  width: number; scale: number;
}

// The grip is 2.10 m long in the master profile. At the gate each end
// beds 15 mm inside a 27 cm post. The oblique joints on the other courts
// need a deeper socket. The ends stop 60 mm from the centre so that
// even the drip lips stay embedded at the pavilion's sixty-degree turns.
export function dressedStones(plan: Balustrade) {
  const posts: CutStone[] = [];
  const panels: CutStone[] = [];
  for (const { path, y, scale, omitEnds } of plan.runs) {
    for (let i = 1; i < path.length; ++i) {
      const [x, z, count = 1] = path[i-1];
      const [endX, endZ] = path[i];
      const length = Math.hypot(endX - x, endZ - z);
      const dx = (endX - x) / length, dz = (endZ - z) / length;
      const pitch = length / count;
      for (let j = 0; j < count; ++j) {
        const px = x + dx*j*pitch, pz = z + dz*j*pitch;
        if (!omitEnds || i > 1 || j > 0) posts.push({ x: px, y, z: pz, dx, dz, scale, width: scale });
        panels.push({
          x: px + dx*pitch*.5, y, z: pz + dz*pitch*.5, dx, dz, scale,
          width: (pitch - plan.endGap*scale) / 2.10,
        });
      }
      if (!omitEnds && i === path.length-1) posts.push({ x: endX, y, z: endZ, dx, dz, scale, width: scale });
    }
  }
  return { posts, panels };
}
