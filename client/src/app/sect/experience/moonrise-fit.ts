import { type BufferGeometry, type Mesh } from "three";

// Triangle runs from the packed backdrop. Only the terrace, architecture,
// approach and distant arch are cut. Keep the index layout intact for
// the separate cliff, vegetation and water repairs in the same cells.
const pieces = [
  {
    name: "proxysummitc0", vertices: 25373, count: 19934, hash: 1229987934,
    spans: [
      8839,8869,8909,8921,9063,9391,9429,9776,9844,10009,10107,10119,
      10167,10181,10202,10316,10351,10899,10984,14856,14874,18432,18505,18545,
      18559,18563,18619,19109,19584,19600,19616,19634,
    ],
  },
  {
    name: "proxysummitc1", vertices: 15368, count: 19922, hash: 1261059081,
    spans: [19469,19476],
  },
  {
    name: "proxysummitglow", vertices: 730, count: 331, hash: 2063766175,
    spans: [0,331],
  },
  {
    name: "proxyabodec2", vertices: 19587, count: 22206, hash: 474045883,
    spans: [16618,16628,16659,20480,20498,20616,20692,20704,20724,22196],
  },
  {
    name: "proxyabodec3", vertices: 25307, count: 26220, hash: -1584030091,
    spans: [
      24152,24178,24924,24926,25085,25086,25091,25103,25115,25193,25223,25289,
      25382,25400,25491,25523,25777,25793,25906,25918,25940,25964,
    ],
  },
];

// The exported lower flight has 6,075 consecutive vertices, shared
// only within its treads and stringers. Compress just the hottest
// orange tones toward the neutral stone on the actual Abode stair.
function lowerFlight(g: BufferGeometry) {
  const colour = g.attributes.color;
  const index = g.index;
  if (!colour || colour.count!==25307 || !index) return;
  let hash = 2166136261;
  for (let i=3*15739;i<3*20317;i++) hash=Math.imul(hash^index.array[i],16777619);
  if (hash!==872891696) return;
  for (let i=11196;i<=17270;i++) {
    const r=colour.getX(i);
    if (r<=.234) continue;
    const green=colour.getY(i), blue=colour.getZ(i);
    const t=Math.min(1,(r-.234)*2.39);
    const blend=.914*t*t*(3-2*t);
    const grey=.156+.205*(.54*r+.314*green+.146*blue);
    colour.setXYZ(i,
      r+blend*(grey*1.036-r),green+blend*(grey-green),blue+blend*(grey*.968-blue),
    );
  }
  colour.needsUpdate=true;
}

/** Validate just the selected triangles after the rock work. An older
 * pack or a missing primitive keeps its own full silhouette. */
export function* distantFit(group: Mesh[], area: "abode"|"summit") {
  const edits: (()=>void)[] = [];
  for (const { name, count, vertices, hash, spans } of pieces) {
    if (!name.startsWith("proxy"+area)) continue;
    const matches = group.filter(node=>node.name===name);
    if (matches.length!==1) return;
    const g = matches[0].geometry;
    const index = g.index;
    if (!index || index.count!==3*count || g.attributes.position?.count!==vertices) return;
    const src = index.array;
    let actual = 2166136261;
    for (let j=0;j<spans.length;j+=2) {
      const start=3*spans[j], end=3*spans[j+1];
      for (let i=start;i<end;i++) actual=Math.imul(actual^src[i],16777619);
    }
    if (actual!==hash) return;
    edits.push(()=>{
      if (name==="proxyabodec3") lowerFlight(g);
      if (spans.length===2 && spans[1]===count) g.setDrawRange(0,0);
      else {
        for (let j=0;j<spans.length;j+=2) src.fill(0,3*spans[j],3*spans[j+1]);
        index.needsUpdate = true;
      }
    });
    yield;
  }
  return ()=>{ for (const apply of edits) apply(); };
}
