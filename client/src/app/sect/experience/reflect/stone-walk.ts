import { WALK_C, WALK_PIERS, WALK_S, walkPoint, type WalkPier } from "@/lib/sect/pond-walk";
import { seededRandom } from "@/lib/sect/travel";
import type { GardenMesh, Tint } from "./garden-mesh";

const granite: Tint = [.374,.347,.304];
const limestone: Tint = [.574,.539,.487];
const slate: Tint = [.213,.224,.206];

function lid(mesh: GardenMesh, first: number, sides: number) {
  for (let i=1; i<sides-1; ++i) mesh.index.push(first,first+i,first+i+1);
}

/** The old square pile is buried within a broader octagonal footing.
 * Both the full bearing and the drip course below the deck reach
 * under the outer tip of the mitre. The dark toe wicks up the water. */
function bearing(mesh: GardenMesh, pier: WalkPier, low: boolean) {
  const { u,v,c,s,length,depth,clip } = pier;
  const [x,z] = walkPoint(u,v);
  const dx = WALK_C*c-WALK_S*s, dz = -WALK_S*c-WALK_C*s;
  const first = mesh.count;
  function ring(height: number, offset: number, tint: Tint, gain: number, wet: number, up = .03) {
    const a = length+offset, b = depth+.71*offset;
    const cut = clip+.24*offset;
    const i = mesh.count;
    function add(r: number, t: number) {
      const nx = Math.sign(r)*(Math.abs(r)===a ? 1 : .29);
      const nz = Math.sign(t)*(Math.abs(t)===b ? 1 : .29);
      mesh.vertex(x+dx*r+dz*t,height,z+dz*r-dx*t,tint,gain,
        dx*nx+dz*nz,up,dz*nx-dx*nz,wet);
    }
    add(-a,-b+cut); add(-a+cut,-b); add(a-cut,-b); add(a,-b+cut);
    add(a,b-cut); add(a-cut,b); add(-a+cut,b); add(-a,b-cut);
    if (i!==first) mesh.join(i-8,i,8);
  }
  ring(69.28,0,slate,.37,.94);
  ring(69.901,0,granite,.72,.91);
  if (!low) ring(69.933,-.028,granite,.96,.78,1);
  ring(69.951,-.066,slate,.54,.79);
  ring(69.981,-.044,slate,.59,.72);
  ring(70.034,.072,granite,.81,.59);
  ring(70.078,.14,granite,.98,.57);
  if (!low) ring(70.094,.119,slate,.58,.57);
  ring(70.118,.211,granite,.67,.39);
  ring(70.161,.244,limestone,.83,.29);
  ring(70.239,.244,limestone,.98,.25);
  ring(70.263,.218,limestone,.93,.18,4);
  lid(mesh,mesh.count-8,8);
}

type Cut = Pick<WalkPier,"u"|"v"|"c"|"s"|"span">;
const cuts: readonly Cut[] = [
  { u:-5,v:-25,c:1,s:0,span:1.1 },
  ...WALK_PIERS,
  { u:-9,v:-6.75,c:1,s:0,span:1.1 },
];

function arris(t: Cut, side: number, extra: number) {
  const r = t.span*side*(1+extra/1.1);
  return walkPoint(t.u+t.c*r,t.v+t.s*r);
}

/** Carry proper joints around the rail, including the angled ends.
 * Retain the worn walking surface and its baked baluster shadows. */
function fascia(mesh: GardenMesh, a: Cut, b: Cut, side: number, low: boolean, random: () => number) {
  const [x,z] = arris(a,side,0), [u,v] = arris(b,side,0);
  const length = Math.hypot(u-x,v-z);
  const du = (u-x)/length, dv = (v-z)/length;
  const faceX = -side*dv, faceZ = side*du;
  const pieces = Math.ceil(length/(low ? 2.1 : 1.47));
  for (let i=0; i<pieces; ++i) {
    const stone = .86+.26*random();
    const first = mesh.count;
    function profile(t: number, bevel: number) {
      function add(y: number, offset: number, color: Tint, light: number, up: number, wet: number) {
        const [ax,az] = arris(a,side,offset-bevel);
        const [bx,bz] = arris(b,side,offset-bevel);
        mesh.vertex(ax+t*(bx-ax),y,az+t*(bz-az),color,light*stone,faceX,up,faceZ,wet);
      }
      add(70.211,-.072,slate,.41,-1,.61);
      add(70.153,.021,slate,.49,-.22,.69);
      add(70.188,.071,granite,.67,-.13,.67);
      add(70.396,.071,granite,.92,.03,.51);
      if (!low) {
        add(70.428,.049,granite,.91,.37,.42);
        add(70.449,.047,slate,.48,.04,.37);
        add(70.462,.106,granite,.79,-.67,.33);
      }
      add(70.493,.121,limestone,.98,.09,.27);
      add(70.538,.121,limestone,.97,.16,.19);
      add(70.562,.098,limestone,1.03,2.87,.17);
      add(70.562,-.047,limestone,.91,9,.11);
    }
    const seam = .005/length, bevel = .032/length;
    profile(i/pieces+seam,.034);
    const n = mesh.count-first;
    profile(i/pieces+bevel,0);
    profile((i+1)/pieces-bevel,0);
    profile((i+1)/pieces-seam,.034);
    for (let j=0; j<3; ++j) mesh.join(first+j*n,first+(j+1)*n,n);
    lid(mesh,first,n);
    lid(mesh,first+n*3,n);
  }
}

export function* stoneWalk(mesh: GardenMesh, low: boolean) {
  for (const pier of WALK_PIERS) bearing(mesh,pier,low);
  yield;
  const random = seededRandom(345);
  for (let k=1; k<cuts.length; ++k) {
    for (const side of [-1,1]) fascia(mesh,cuts[k-1],cuts[k],side,low,random);
    yield;
  }
}
