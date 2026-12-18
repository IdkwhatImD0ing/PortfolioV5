import { Vector3 } from "three";
import { gatePineCount, gateRoots } from "./gate-slopes-light";

export function slopeSprays(low: boolean) {
  const scrub = gateRoots.length/12 - gatePineCount;
  // The rest of the gate reserves 62,900 Low vertices. Keep its entire
  // index buffer 16-bit by using broader, paired sprays on two of three
  // bushes. Preserve all the pines that define the ledge silhouettes.
  return low ? gatePineCount*24 + (scrub-Math.floor(scrub/3))*2
    : gatePineCount*108 + scrub*15;
}

type Branch = (points: Vector3[],radius: number,tip: number,sides: number) => void;
type Spray = (p: Vector3,angle: number,rise: number,size: number,sky: number,sun: number,tone: number) => void;

/** The established gate pines are 12–16 m tall. On the exposed lower
 * ledges stunted trees grow out into the valley before turning upright.
 * Use the existing bark batch and wind-driven sprays, after its last tree. */
export function* slopePines(low: boolean,limb: Branch,shoot: Spray) {
  const data = atob(gateRoots);
  const signed = (i: number) => ((data.charCodeAt(i)<<16 | data.charCodeAt(i+1)<<24)>>16)/100;
  for (let i=0; i<data.length; i+=9) {
    const x = signed(i), y = signed(i+2), z = signed(i+4);
    const pine = data.charCodeAt(i+6)>127, h = (data.charCodeAt(i+6)&127)/10;
    if (!pine && low && (i/9-gatePineCount)%3===2) continue;
    const sky = data.charCodeAt(i+7)/255, sun = data.charCodeAt(i+8)/255, side = Math.sign(x);
    let seed = Math.round(16521*x+8569*z);
    const rand = (a: number,b: number) => {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return a+(b-a)*seed/4294967296;
    };
    const phase = rand(-3.14,3.14), tone = rand(.94,1.22);
    const root = new Vector3(x,y,z);
    function tuft(p: Vector3,a: number,r: number,count: number,light: number) {
      for (let j=0; j<count; j++) {
        const heading = a + rand(-1.72,1.72);
        const rise = j===0 ? rand(.85,1.52) : rand(-.24,.76);
        const edge = .52+.48*Math.max(0,-.91*Math.cos(heading)+.39*Math.sin(heading));
        shoot(p,heading,rise,r*rand(.68,1.12),sky*light,sun*light*edge,tone);
      }
    }
    if (!pine) {
      // Keep the short blades rooted on the surveyed face itself. Only
      // the woody bushes need stems. The face turns under the staircase
      // beyond x=10.5, so limit the radius of the innermost clumps.
      const reach = Math.min((low ? .96 : .68)*h,(Math.abs(x)-10.53)*.47);
      for (let j=0; j<(low ? 1 : 3); j++) {
        const a = phase + 2.27*j;
        const p = root.clone();
        if (h>1.21) {
          p.x += reach*(.39*side + .32*Math.cos(a));
          p.y += h*rand(.26,.57);
          p.z += reach*Math.sin(a)*.57;
          limb([new Vector3(x,y-.13,z),p],.046,.012,3);
        }
        tuft(p,a,reach,low ? 2 : 5,rand(.67,1.23));
      }
      if (i%108===0) yield;
      continue;
    }

    const sweep = side*rand(.21,.49)*h, turn = rand(-.21,.29)*h;
    const stem = [new Vector3(x,y-.37,z),root];
    for (let j=1; j<=7; j++) {
      const t = j/7, elbow = Math.sin(t*2.4);
      stem.push(new Vector3(x+sweep*(.67*t+.48*elbow)+rand(-.11,.11),
        y+h*t,z+turn*t-.29*elbow+rand(-.18,.18)));
    }
    limb(stem,h*.044,.023,low ? 5 : 8);
    for (let j=0; j<(low ? 4 : 6); j++) {
      const t = j/(low ? 3 : 5);
      const base = stem[3+Math.round(5*t)];
      const a = phase+2.39*j+rand(-.45,.53), l = h*(.34-.26*t)*rand(.72,1.3);
      const end = base.clone().add(new Vector3(l*Math.cos(a),l*rand(.05,.45),l*Math.sin(a)));
      const bend = base.clone().lerp(end,.62);
      bend.y -= l*rand(.11,.31);
      const fork = bend.clone().add(new Vector3(.43*l*Math.cos(a+1),.28*l,.43*l*Math.sin(a+1)));
      limb([base,bend,end],.09-.05*t,.018,low ? 3 : 5);
      limb([bend,fork],.042,.013,3);
      const size = h*(.262-.094*t)*(low ? 1.27 : 1);
      tuft(end,a,size,low ? 3 : 9,.77+.32*t);
      tuft(fork,a+1,size*.89,low ? 3 : 9,.67+.28*t);
    }
    yield;
  }
}
