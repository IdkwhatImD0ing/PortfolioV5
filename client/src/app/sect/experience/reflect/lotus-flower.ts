import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { TAU, type Random, type Root } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { stem } from "./garden-trees";
import { LOTUS, lotusRim, type LotusShade } from "./library-water";

const stalk: Tint = [.134,.19,.041], honey: Tint = [.81,.52,.061];
const colours: Tint[] = [
  [.045,.161,.075], [.098,.189,.041], [.093,.21,.081], [.083,.182,.078],
];

/** A cupped leaf radiating out from the stem. The uneven raised margin
 * turns towards the light and the narrow split reaches the petiole. */
function pad(mesh: GardenMesh, p: Root, angle: number, radius: number, rise: number, low: boolean, random: Random) {
  const sides = low ? 12 : 24;
  const colour = colours[Math.floor(random()*colours.length)];
  const hue = .71+.49*random();
  const c = mesh.vertex(p.x,p.y,p.z,colour,hue*.43,0,1,0,0,1);
  const tilt = .066+.35*rise;
  const tip = .116+.61*rise;
  const phase = TAU*random();
  for (let i=0; i<=sides; ++i) {
    const a = angle+(i/sides)*(TAU-.082);
    const dx = Math.cos(a), dz = Math.sin(a);
    const r = radius*(.96+.076*random()+.1*Math.cos(a*2-phase));
    const warp = .069*Math.sin(a*4+phase)+.033*Math.sin(a*7-phase);
    const y = r*(tip+warp+tilt*Math.sin(a));
    const k = mesh.vertex(p.x+dx*r*.46,p.y+.31*y,p.z+.46*dz*r,
      colour,hue*(i%2 ? .98 : .84),-dx*.12,1,-dz*.12-tilt,0,1);
    mesh.vertex(p.x+r*dx,p.y+y,p.z+r*dz,
      colour,hue*(i%2 ? 1.07 : 1.26),-dx*(tip+warp),1,-dz*(tip+warp)-tilt,0,1);
    if (i) {
      mesh.index.push(c,k,k-2);
      mesh.index.push(k-2,k,k-1,k-1,k,k+1);
    }
  }
}

const petal = [[0,1,2],[0,2,3],[1,4,2],[2,4,5],[3,2,6],[6,2,5],[4,7,5],[5,7,6]] as const;
function flower(mesh: GardenMesh, p: Root, size: number, phase: number, low: boolean, random: Random) {
  const shell: Tint = [.951,.316,.372], lip: Tint = [.76,.063,.158], cream: Tint = [.998,.726,.592];
  const count = low ? 10 : 18;
  const bud = phase < 1.45;
  const opening = (bud ? .37 : .76)+.46*random();
  const tilt = .22*Math.cos(phase);
  for (let i=0; i<count; ++i) {
    const t = i/count, a = i*2.39996+phase;
    const c = Math.cos(a), s = Math.sin(a);
    const width = size*(.31+.17*random())*(1-.5*t)*(bud ? .77 : 1);
    const span = size*(.88+.38*random())*opening*(1-.73*t);
    const h = size*(.18+1.1*t+.32*random()+(bud ? .49 : .0));
    const first = mesh.count;
    function point(x: number, y: number, z: number, tint: Tint, gain: number) {
      const u = x*span;
      // As the petal opens, the shoulder turns out and the tip
      // folds back towards the light. The two sides catch different sky.
      const fold = (.11+.87*t)*(.54+.91*x);
      mesh.vertex(p.x+c*u-s*z*width+tilt*y*h,p.y+h*y-c*u*tilt,p.z+s*u+c*z*width,
        tint,gain,-c*fold-.78*s*z,.97-.38*t,-s*fold+.78*c*z,1,1);
    }
    point(0,0,0,lip,.38);
    point(.41,.43,-.95,shell,.76);
    point(.5,.28,0,cream,1.23);
    point(.41,.43,.98,shell,.92);
    point(.79,.78,-.69,shell,1.17);
    point(.8,.61,0,cream,1.02);
    point(.79,.78,.74,shell,1.17);
    point(1,1,0,t<.57 ? lip : shell,1.25);
    for (const [j,k,m] of petal) {
      mesh.index.push(first+j,first+k,first+m);
    }
  }
  const eye = mesh.vertex(p.x,p.y+size*.69,p.z,honey,1.42,0,1,0,0,1);
  for (let i=0; i<7; ++i) {
    const a = i*TAU/7;
    mesh.vertex(p.x+.25*size*Math.cos(a),p.y+size*.54,p.z+.25*size*Math.sin(a),
      honey,.86,Math.cos(a),1,Math.sin(a),0,1);
    mesh.index.push(eye,eye+1+(i+1)%7,eye+1+i);
  }
}

/** Stagger the groups along three coves. Leave a channel of open water
 * for the moving sky and the overhanging branches of the far bank. */
export function* lotusFlowers(mesh: GardenMesh, shade: LotusShade, low: boolean) {
  const form = seededRandom(7131), detail = seededRandom(952);
  const patch = [
    [-4.36,-.87,7], [-3.89,-2.81,8], [-2.25,-4.71,7], [-1.2,-5.74,5],
    [.84,-5.66,6], [3.88,1.66,7], [4.47,2.67,5], [2.49,4.54,8],
    [.88,5.62,6], [-3.07,3.57,5], [-1.83,3.72,3], [.72,.39,4],
  ];
  for (const [dx,dz,count] of patch) {
    const phase = form()*TAU;
    for (let i=0; i<count; ++i) {
      const r = Math.sqrt(i)*(.39+.16*form()), a = phase+2.4*i;
      const u = dx+r*Math.cos(a), v = dz+r*Math.sin(a);
      if (Math.hypot(u,v) > lotusRim(Math.atan2(v,u))-.52) continue;
      const x = LOTUS.x+u, z = LOTUS.z+v;
      const radius = .19+.37*form(), high = i===2 || i===5;
      const bloom = i===0 && count>4;
      const elevation = bloom ? .67+.53*form() : high ? .21+.44*form() : .023+.046*form();
      const y = LOTUS.level+elevation;
      if (high || bloom) stem(mesh,[
        new Vector3(x-.12,LOTUS.level-.04,z+.21),
        new Vector3(x-.08,y-.34*elevation,z+.032),
        new Vector3(x,y+.003,z),
      ],[.021,.016,.013],stalk,low ? 3 : 5,detail);
      if (bloom) flower(mesh,{x,y,z},.236+.185*form(),phase,low,detail);
      else pad(mesh,{x,y,z},a,radius,elevation,low,detail);
      shade.touch(x,z,bloom ? .17 : radius*1.27,.71);
      shade.touch(x+elevation*1.68,z-elevation*.64,radius*1.11,.38);
    }
    yield;
  }
}
