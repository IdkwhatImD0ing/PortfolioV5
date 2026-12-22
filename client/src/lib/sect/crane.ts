/**
 * Grus japonensis, flying along -Z. One span is 2.4 m. The outer white
 * primaries open into fingers, with the black secondaries inboard of
 * them. Both sides of the wing share a simple cambered skin.
 */
import { Float32BufferAttribute, InstancedBufferGeometry } from "three";
import type { CraneFlight } from "./fx";

type XYZ = [number, number, number];

export function craneShape(): InstancedBufferGeometry {
  const points: number[] = [], tones: number[] = [], index: number[] = [];
  const point = (x: number, y: number, z: number, colour: number, wing: number, light = 1) => {
    points.push(x, y, z);
    tones.push(colour, wing, light);
    return points.length / 3 - 1;
  };
  function strip(p: number, q: number, count: number, loop = false) {
    for (let i = 0; i < count - (loop ? 0 : 1); i++) {
      const j = (i + 1) % count;
      index.push(p+i, p+j, q+j, p+i, q+j, q+i);
    }
  }

  // Each ring gives z, height, half-width, half-depth and lateral offset.
  type Band = [number, number, number, number, number?];
  function loft(rings: Band[], color: number, sides = 8) {
    for (let j = 0; j < rings.length; j++) {
      const [z, y, rx, ry, x = 0] = rings[j];
      const o = points.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = Math.PI * 2 * i / sides;
        point(x + rx * Math.cos(a), y + ry * Math.sin(a), z, color, 0, .865 + .135 * Math.sin(a));
      }
      if (j) strip(o - sides, o, sides, true);
    }
  }
  // Breast, back, tail root and head. The lighter stripe follows the nape.
  loft([[-.269,.035,.011,.018],[-.222,.014,.064,.079],[-.124,-.002,.093,.114],
    [.016,0,.102,.111],[.155,.021,.073,.077],[.283,.038,.034,.029],[.332,.037,.002,.001]], 0, 12);
  loft([[-.872,.107,.021,.024],[-.712,.098,.027,.029],[-.511,.072,.029,.028],
    [-.36,.046,.033,.034],[-.275,.025,.039,.044],[-.187,.024,.059,.055]], 1);
  loft([[-.9,.135,.017,.014],[-.721,.12,.023,.012],[-.509,.092,.019,.015],
    [-.402,.081,.008,.007]], 0);
  loft([[-.969,.126,.011,.018],[-.926,.118,.044,.043],[-.862,.119,.048,.05],[-.812,.109,.016,.024]], 1);
  loft([[-.957,.147,.01,.009],[-.916,.161,.035,.015],[-.878,.16,.033,.016],[-.846,.155,.012,.008]], 2);
  loft([[-1.123,.14,.001,.002],[-.98,.12,.018,.015],[-.938,.12,.019,.019]], 3, 6);

  function quill(a: XYZ, b: XYZ, half: number, color: number, flap: boolean, tone: number) {
    const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2];
    const ratio = half / Math.hypot(x,z);
    // Stiff shaft, lightly cupped vane, rounded tip.
    for (let i = 0; i < 4; i++) {
      const t = [0,.38,.84,1][i], width = [.48,1,.86,.105][i];
      for (let sign = -1; sign <= 1; sign += 2) {
        const w = ratio*width*sign;
        point(a[0]+x*t-z*w, a[1]+y*t+.012*t*(1-t)-half*.054*sign, a[2]+z*t+x*w,
          color, flap ? 1 : 0, tone*(1-.1*t));
      }
      const p = points.length / 3 - 2;
      if (i) strip(p-2,p,2);
    }
  }

  for (const s of [1,-1]) {
    loft([[.081,-.035,.031,.038,.052*s],[.25,-.04,.015,.018,.041*s],
      [.486,-.053,.012,.013,.042*s],[.768,-.053,.011,.012,.051*s],[.904,-.067,.006,.008,.057*s]], 1, 5);
    for (let i = -1; i <= 1; i++) {
      loft([[.87,-.059,.011,.01,.057*s],[.968-.028*Math.abs(i),-.063+i*.011,.003,.003,.057*s+.02*i]],1,4);
    }
    for (let j = 0; j < 6; j++) {
      const t = j/5;
      quill([.045*s*t,.01,.138],[.142*s*t,.026+t*.042,.385-.056*t],.029,0,false,1-.074*t);
    }
    // Span, leading and trailing edges, section centre and camber.
    const sections = [
      [.043,-.143,.124,.012,.038], [.16,-.109,.143,.034,.027], [.32,-.114,.156,.053,.033],
      [.52,-.143,.139,.071,.038], [.61,-.181,.128,.083,.035], [.74,-.138,.094,.087,.024],
      [.891,-.084,.082,.083,.019], [.962,-.048,.067,.074,.013], [1.025,-.018,.048,.06,.009]
    ];
    for (let j = 0; j < sections.length; j++) {
      const [x, front, back, h, camber] = sections[j];
      const start = points.length / 3;
      for (let k = 0; k < 4; k++) {
        const t = k/3;
        point(x*s, h+camber*4*t*(1-t)-.02*t, front+(back-front)*t, 0, 1, 1-.083*t);
      }
      if (j) strip(start-4,start,4);
    }
    for (let j = 0; j < 15; j++) {
      const t = j/14, x = .112+t*.592;
      quill([s*x,.018+.06*t,.036],[s*(x-.03+.096*t),-.017+.059*t,.29-.054*t],
        .036,1,true,.87+.12*Math.sin(j*4.1));
    }
    // Splayed primary feathers. The outer six are separated in silhouette.
    for (let j = 0; j < 11; j++) {
      const t = j/10;
      const xTip = .735+.46*Math.sin(t*1.66);
      const zTip = .253-.357*t*t;
      quill([s*(.688+t*.237),.082,.04-.072*t],
        [s*xTip,.049-.035*t+.011*Math.sin(j),zTip],.044-.023*t,0,true,.944+.056*Math.sin(9.3*j));
    }
  }
  const shape = new InstancedBufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(points,3));
  shape.setAttribute("iPlume", new Float32BufferAttribute(tones,3));
  shape.setIndex(index);
  return shape;
}

// Local roll comes from centripetal acceleration in the horizontal
// ellipse. The two spans have different stroke phases. Glide in the
// smoother part of the turn, then pick up a few unhurried beats.
export function craneAttitude(f: CraneFlight, t: number) {
  const a = f.phase + f.speed * t;
  const rate = Math.hypot(f.rx * Math.sin(a), f.rz * Math.cos(a));
  const side = f.speed * Math.abs(f.speed) * f.rx * f.rz / rate;
  const roll = -Math.atan(side / 9.81);
  const pitch = Math.atan2(f.bob * 2.3 * Math.cos(a * 2.3) * Math.sign(f.speed), rate);
  const cycle = t * (8.66 + .79 * Math.cos(f.phase * 3)) + f.phase * 5;
  const r = Math.max(0, Math.min(1, .55 + .89 * Math.sin(t * .91 + f.phase * 1.73)));
  const envelope = r*r*(3-2*r);
  const arm = .44 * Math.sin(cycle)*envelope;
  const hand = -.13 + .068*Math.sin(cycle*.5) + .627*Math.sin(cycle-.71)*envelope;
  const bob = -.041*Math.sin(cycle-.27)*envelope;
  return { roll, pitch, arm, hand, bob };
}

export const CRANE_VERTEX = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iFlap;
attribute float iHeading;
attribute vec3 iPlume;
varying vec3 vWorld;
varying vec2 vKind;
mat2 turn(float a) {
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
void main() {
  vec3 q = position;
  if (iPlume.y > .5) {
    float side = sign(q.x);
    float r = abs(q.x);
    vec2 arm = vec2(max(0.,min(.597,r)-.075),0.);
    vec2 hand = vec2(max(0.,r-.597),0.);
    vec2 shift = turn(iFlap.x)*arm + turn(iFlap.y)*hand - arm - hand;
    q.xy += shift*vec2(side,1.);
    q.y -= .182*smoothstep(.43,1.03,r)*(iFlap.y-iFlap.x)*q.z;
  }
  q.xy = turn(iFlap.z)*q.xy;
  q.yz = turn(iFlap.w)*q.yz;
  q.xz = turn(-iHeading)*q.xz;
  float d = distance(cameraPosition,iPos);
  // Retain the flight's exaggerated scale on distant birds.
  float scale = mix(1.,2.46,smoothstep(44.,236.,d));
  vWorld = iPos + q*scale;
  vKind = iPlume.xz;
  gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
}
`;
