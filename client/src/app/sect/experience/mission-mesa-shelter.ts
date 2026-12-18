import type { RailPoint } from "@/lib/sect/causeway-route";
import type { StairBuilder, Tint } from "@/lib/sect/causeway-stairs";

const marble: Tint = [.446,.412,.373];
const brick: Tint = [.269,.242,.201];
const red: Tint = [.267,.043,.026];
const wood: Tint = [.178,.069,.031];
const teal: Tint = [.048,.105,.127];
const gold: Tint = [.576,.306,.077];
const sixth = Math.PI/3;

/**
 * life.py, SHRINES gate_w / gate_e and pavilion_geo. The columns at both
 * ends describe a hexagon of radius 3 m. The west roof was reduced to nine
 * glazed triangles, one of them hanging in the air. The complete east
 * pavilion survives in Arena. Fit a recessed core inside it for the proxy.
 * Both use the existing lamps at the corners of the lower eave.
 */
export function* shelter(b: StairBuilder, axis: RailPoint, q: number, west: boolean) {
  const p = { ...axis, y:west ? 179.402 : 190.589 };
  function close(first: number, n: number) {
    const last = b.count - n;
    for (let j=1; j<n-1; j++) {
      b.triangle(first,first+j,first+j+1);
      b.triangle(last,last+j+1,last+j);
    }
  }
  function point(d: number, u: number, h: number, t: Tint, gain: number, x: number, z: number) {
    const sun = Math.max(0,-.809*x+.575*z);
    b.vertex(p,q+d,h,u,t,gain*(.46+.634*sun));
  }
  function block(d: number, u: number, depth: number, width: number, h: number, top: number) {
    const start = b.count;
    for (let k=0; k<2; k++) for (let i=0; i<4; i++) {
      const x = i===1 || i===2 ? 1 : -1, z = i>1 ? 1 : -1;
      point(d+depth*x/2,u+width*z/2,k ? top : h,marble,k ? 1.02 : .49,x*.707,z*.707);
    }
    b.join(start,4,true);
    close(start,4);
  }
  // Profiles run from the base up. Keep the lighting on the shaded
  // lower arris separate from the rim that catches the western key.
  type Ring = [height:number,radius:number,tint:Tint,gain:number];
  function turn(d: number, u: number, rings: Ring[]) {
    const start = b.count;
    for (const [h,r,t,k] of rings) {
      const at = b.count;
      for (let i=0; i<6; i++) {
        const x = Math.cos((i+.5)*sixth), z = Math.sin((i+.5)*sixth);
        point(d+x*r,u+z*r,h,t,k,x,z);
      }
      if (at>start) b.join(at-6,6,true);
    }
    close(start,6);
  }

  if (west) {
    block(1.1,0,11.8,11,-1.04,-.7);
    block(-4.675,0,.25,10.5,-.802,.2);
    for (const side of [-1,1]) {
      block(1.1,5.375*side,11.8,.25,-.8,.2);
      block(6.875,3.425*side,.25,3.65,-.8,.2);
    }
  } else {
    block(-.7,0,10.02,8.57,-2.27,-.756);
  }
  const r = west ? 3.8 : 3.68;
  turn(0,0,[[-.81,r,brick,.52],[-.127,r,marble,.84],[west ? 0 : -.047,r-.04,marble,1.11]]);
  const edge = 3.8*Math.cos(sixth/2);
  for (let i=0; i<3; i++) {
    const d = (edge+.34*(i+.5))*(west ? 1 : -1);
    block(d,0,.353,west ? 2.2 : 2.1,-.827,-.175*(i+1)-(west ? 0 : .053));
  }
  yield;

  for (let i=0; i<6; i++) {
    const d = 3*Math.cos((i+.5)*sixth), u = 3*Math.sin((i+.5)*sixth);
    const radius = west ? .225 : .161;
    turn(d,u,[[-.08,radius,red,.38],[.32,radius,red,.84],[2.83,radius,red,.86],[3.41,radius,red,.47]]);
    if (west) {
      turn(d,u,[[-.04,.309,brick,.59],[.174,.296,marble,1.01],[.262,.234,brick,.72]]);
      turn(d,u,[[3.01,.246,wood,.64],[3.23,.427,red,.89],[3.38,.414,red,.52]]);
    }
  }
  const band = west ? 3.16 : 3.085;
  turn(0,0,[[west ? 3.304 : 3.362,band,wood,.54],[3.443,band,red,.89],[3.738,band-.02,red,.56]]);
  yield;

  // Four divisions per side reproduce the lifted, flared corners. A lower
  // skirt meets the red drum on the double roof. The final short ring of a
  // pointed roof is closed inside the base of its bronze finial.
  function roof(h: number, eave: number, rise: number, lift: number, inner: number) {
    const first = b.count;
    const thickness = west ? (inner ? .28 : .24) : .164;
    function course(t: number, radius: number, offset: number, tint: Tint, gain: number, flat = false) {
      const at = b.count;
      for (let i=0; i<6; i++) {
        const a = (i+.5)*sixth;
        const x = Math.cos(a), z = Math.sin(a);
        const dx = Math.cos(a+sixth)-x, dz = Math.sin(a+sixth)-z;
        for (let j=0; j<4; j++) {
          const u = j/4, warp = flat ? 0 : (2*u-1)**4 * (1-t)**2;
          const scale = radius*(1+.08*warp);
          point((x+u*dx)*scale,(z+u*dz)*scale,h+rise*t**1.6+lift*warp+offset,
            tint,gain*(1+.206*warp),x+u*dx,z+u*dz);
        }
      }
      if (at>first) b.join(at-24,24,true);
    }
    course(0,eave/1.55,-thickness*.5,wood,.45,true);
    course(0,eave,-thickness,red,.63);
    course(0,eave,0,teal,1.17);
    const steps = inner ? 2 : 4;
    for (let i=1; i<=steps; i++) {
      const t = i/steps;
      course(t,eave+((inner || .098)-eave)*t,0,teal,1.01-.12*t);
    }
    // The four points along each flat of the inner hexagon are collinear.
    // Cap each ring from its centre to keep every triangle non-degenerate.
    const top = b.count-24, bottomCentre = b.count, crown = b.count+1;
    b.vertex(p,q,h-thickness*.5,0,wood,.167);
    b.vertex(p,q,h+rise,0,teal,.46);
    for (let j=0; j<24; j++) {
      const next = (j+1)%24;
      b.triangle(bottomCentre,first+j,first+next);
      b.triangle(crown,top+next,top+j);
    }
  }
  if (west) {
    roof(3.75,4.65,1.071,.6,2.1);
    turn(0,0,[[4.65,2.1,wood,.48],[4.99,2.1,red,.82],[5.82,2.1,red,.57]]);
    yield;
    roof(5.821,3.36,2.016,.48,0);
  } else {
    roof(3.72,4.55,2.46,.585,0);
  }
  const h = west ? 7.737 : 6.16, k = west ? 1 : .64;
  turn(0,0,[[h,.245*k,gold,.61],[h+.216,.261*k,gold,1.28],[h+.436,.147*k,gold,.65],
    [h+.69,.261*k,gold,1.23],[h+1.05,.104*k,gold,.85],[h+(west ? 2 : 1.92),.019*k,gold,1.27]]);
  yield;
}
