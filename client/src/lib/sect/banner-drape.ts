/**
 * The forty standards at the Taiji court. Their bronze bars are horizontal.
 * X in a panel runs along its bar, Y follows the warp down from that bar.
 * Both are in widths of the uncut silk. The side tapes and the three points
 * below each panel can turn independently after their own stitching line.
 */
import { ARENA_HANGS } from "./idle";

export const BAR_DROP = .42 * 1.3;
export const BAR_LEAN = .021;

// Horizontal direction of the arm, elevation of the hook and panel pitch.
// A single set of mounts for the 36 picks and the four merged banners.
export const FAN_MOUNTS = new Float32Array(ARENA_HANGS.flatMap(h => [
  ...h.out, h.hook[1] - 120, ((h.length / h.width - .42) / 1.26 - .07) / 3,
]));

export const FAN_FRAME = /* glsl */ `
uniform vec4 uFanMounts[${ARENA_HANGS.length}];
vec2 fanPerp(vec2 u) { return vec2(-u.y, u.x); }
vec2 fanHook(vec2 arm) { return 1.53*arm - 32.2*fanPerp(arm); }
const vec3 fanCourt = vec3(-35.,120.,-485.);
const float fanBar = ${BAR_DROP};
const float fanLean = ${BAR_LEAN};
`;

// The cross-section follows a unit tangent. Integrating it across the cut
// width gathers silk into the folds instead of pulling the fabric wider.
// Four Gauss points cover each half of a panel. No history buffer, so the
// same time gives the same billow on the way out and on the way back.
// The pointer path in banner-pick.ts evaluates these same positions.
export const FAN_SURFACE = FAN_FRAME + /* glsl */ `
uniform float uSectTime, uSectSwayOn;

vec2 fanSection(float x, float turn, float bend, float roll, float seat) {
  vec4 u = x*vec4(.0694318442,.3300094782,.6699905218,.9305681558);
  vec4 angle = turn + bend*u + roll*sin(9.83*u+seat);
  vec4 weights = vec4(.17392742,.32607258,.32607258,.17392742);
  return (1.3*x)*vec2(dot(cos(angle),weights),dot(sin(angle),weights));
}

// The flow has a direction in the valley. A banner across it takes the
// pressure on its face. The free corners and tips answer a little later.
vec4 fanPoint(vec2 p, vec4 mount, float seed, vec2 hook, float time, float moving, out float curvature) {
  float s = mount.w, x = p.x, drop = p.y+.035;
  float lengthY = 3.*s+.07;
  curvature = .0;
  if (drop <= .001) {
    float h = clamp(1.+drop/.42,0.,1.);
    float gather = 1.-.53*(1.-smoothstep(.0,.29,h));
    return vec4(1.3*x*gather,fanLean*h+.016*h*(1.-h),.0,.0);
  }
  bool tape = abs(x)>.524;
  float drape = tape ? .0 : min(drop,lengthY-.01);
  float v = drape/(1.26*lengthY);
  float t = drape/lengthY;
  vec2 wind = vec2(-.099504,.995037);
  float along = dot(mount.xy,wind), across = dot(fanPerp(mount.xy),wind);
  float gust = moving*sectGust(vec3(hook.x,0.,hook.y),time-.22-.84*v);
  float phase = seed + time*(1.63+.148*sin(seed*1.37))-2.47*v;
  float sweep = sin(phase), echo = sin(1.71*phase-2.17*v+.4);
  float drive = .71*sweep+.29*echo;
  float swing = (.154+.228*gust)*across + (.164+.118*gust)*drive;
  float travel = (.117+.158*gust)*along+.091*cos(.77*phase+seed);
  vec2 lead = vec2(travel,swing)*(v*(.67+.33*v));
  float slack = .38+.62*smoothstep(.0,.97,t);
  float free = smoothstep(.0,.334,t);
  float turn = free*slack*(.34*sin(phase+.54)+.239*sin(seed*1.21+1.34*t)+.32*gust*along);
  float bend = free*(-.67-.57*cos(seed+2.32*t)-.49*gust*across);
  // The lower welt stiffens the last few cm and keeps the sewn-on points
  // seated in it. A slight bias in the weave moves the valley off centre.
  float seat = seed*.77+1.22*t+.52*sin(phase-.62*t);
  float roll = free*(.285+.073*cos(phase))*(1.-.57*smoothstep(.76,.995,t));
  vec2 at = lead + fanSection(x,turn,bend,roll,seat);
  float twist = turn+bend*x+roll*sin(9.83*x+seat);
  curvature = bend+9.83*roll*cos(9.83*x+seat);
  // An edge turned away from the rod gives up some vertical reach.
  vec2 delta = at-vec2(1.3*x,.0);
  float offset2 = dot(delta,delta), span = max(.1,1.3*drape);
  float lift = .22*dot(lead,lead)/span+.408*offset2/(span+1.71*offset2);
  lift += .009*free*(.5-x)*(.5-x);
  // Each tape starts at the rod. The points start at the bottom welt.
  // Integrate a unit tangent down the strip so a flick lifts its tip
  // without stretching the stitched border.
  if (drop>drape) {
    float side = sign(x), point = round(x/.342);
    float len = tape ? .62*lengthY+.02 : .26*lengthY*(1.-.14*abs(point));
    float a = min(1.,(drop-drape)/len);
    float start = tape ? time*2.7+seed+side*1.6 : time*2.13+seed*1.31+point*2.09;
    float spread = tape ? .088*side+.087*along : .106*point+.154*along;
    float breeze = tape ? (.132+.156*gust)*across+.144*drive : (.086+.124*gust)*across+.181*drive;
    float wave = tape ? 3.1 : 2.7;
    vec3 u = a*vec3(.1127016654,.5,.8872983346);
    vec3 w = (1.3*len*a)*vec3(.27777778,.44444444,.27777778);
    vec3 dx = u*(spread+(tape?.068:.136)*cos(start-wave*u));
    vec3 dz = u*(breeze+(tape?.171+.146*gust:.302+.241*gust)*sin(start-wave*u));
    at += vec2(dot(dx,w),dot(dz,w));
    lift += dot(1.-sqrt(max(vec3(0.),1.-dx*dx-dz*dz)),w);
    twist += a*(tape?.77:.44)*sin(start-wave*a-.65);
  }
  return vec4(at.x,at.y+fanLean,lift,twist);
}

vec4 fanPoint(vec2 p, vec4 mount, float seed, vec2 hook, float time, float moving) {
  float curvature;
  return fanPoint(p,mount,seed,hook,time,moving,curvature);
}
`;

export const FAN_DRAPE = FAN_SURFACE + /* glsl */ `
attribute vec4 sectSway, sectBrocade;
varying vec4 vSectBrocade, vFanNormal;
`;

// Positions are translated and uniformly scaled by the quantised packs.
// Store a smooth geometric normal from the very same moving surface, even
// across the short triangles cut into the fabric to carry the old crest.
export const FAN_VERTEX = /* glsl */ `
  vFanNormal = vec4(.0,0.,1.,.0);
  if(vSectBrocade.w>.5) {
    int i = clamp(int(sectSway.w+.5),0,39);
    vec4 mount = uFanMounts[i];
    vec2 arm = mount.xy, hook = fanHook(arm)+fanCourt.xz;
    float seed = float(i)*2.39996323+.73;
    float time = uSectTime*uSectSwayOn;
    vec2 p = vSectBrocade.xy;
    float curvature;
    vec4 a = fanPoint(p,mount,seed,hook,time,uSectSwayOn,curvature);
    vec4 b = fanPoint(p+vec2(.0,.003),mount,seed,hook,time,uSectSwayOn);
    vec2 n = fanPerp(arm);
    vec2 across = arm*cos(a.w)+n*sin(a.w);
    vec2 normalXZ = fanPerp(across);
    float rise = dot(normalXZ,arm*(b.x-a.x)+n*(b.y-a.y))/max(.001,.0039+a.z-b.z);
    vFanNormal = vec4(normalize(vec3(normalXZ.x,rise,normalXZ.y)),curvature);
    vec2 target = hook+arm*a.x+n*a.y;
    vec3 world = vec3(target.x,fanCourt.y+mount.z-1.3*(p.y+.455)+a.z,target.y);
    transformed = transpose(mat3(modelMatrix))*(world-modelMatrix[3].xyz) /
        max(.000001,dot(modelMatrix[0].xyz,modelMatrix[0].xyz));
  }
`;
