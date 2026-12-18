/**
 * A dragon and a crane carved on the two halves of each imperial stair slab.
 * All tools operate in metres on a scalar height field. Export the broad
 * volumes for real displacement and the smaller cuts as an RGB cavity and
 * normal map. No source images. Run with Node from client/
 *     node scripts/causeway-flight.mjs [preview.webp] [preview.json]
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const width = 416, height = 352, scale = 3;
const w = width * scale, h = height * scale;
const sx = w / 3.3, sy = h / 2.83, TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const mix = (x, y, t) => x + (y - x) * t;
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const bump = d => Math.sqrt(Math.max(0, 1 - d * d));
const gaussian = x => Math.exp(-x * x);
const fract = x => x - Math.floor(x);
const field = new Float32Array(w * h), marks = new Float32Array(w * h);
const rgb = Buffer.alloc(w * h * 6);
const rows = [], exposure = [];

function patch(x0, y0, x1, y1, op) {
  const a = Math.max(0, Math.floor(w / 2 + x0 * sx)), b = Math.min(w, Math.ceil(w / 2 + x1 * sx));
  const c = Math.max(0, Math.floor(h - y1 * sy)), d = Math.min(h, Math.ceil(h - y0 * sy));
  for (let j = c; j < d; j++) {
    const y = (h - j - .5) / sy;
    let k = j * w + a;
    for (let i = a; i < b; i++, k++) op(k, (i + .5 - w / 2) / sx, y);
  }
}

// A tapered arris follows each Catmull-Rom spline. Distance along its
// spine is also the longitudinal coordinate of overlapping dragon scales.
function spine(path) {
  const stations = [];
  for (let j = 0; j + 1 < path.length; j++) {
    const a = path[Math.max(0, j - 1)], b = path[j], c = path[j + 1], d = path[Math.min(path.length - 1, j + 2)];
    const count = 4 + Math.ceil(22 * Math.hypot(c[0] - b[0], c[1] - b[1]));
    for (let i = 0; i < count; i++) {
      const t = i / count, u = t * t, v = t * u;
      stations.push(b.map((q, k) => q + .5 * ((c[k]-a[k])*t + (2*a[k]-5*q+4*c[k]-d[k])*u + (3*q-a[k]-3*c[k]+d[k])*v)));
    }
  }
  return [...stations, path.at(-1)];
}

function stroke(path, peak, foot = 0, scales = false) {
  const points = spine(path);
  // Use the closest station for the shingled cuts. Otherwise the rounded
  // ends of neighbouring strokes fill the grooves back in.
  const closest = scales ? new Float32Array(field.length).fill(2) : null;
  const detail = scales ? new Float32Array(field.length) : null;
  let station = 0;
  for (let j = 1; j < points.length; j++) {
    const [x, y, r] = points[j - 1], [x1, y1, r1] = points[j];
    const u = x1-x, v = y1-y, length = Math.hypot(u, v), radius = Math.max(r, r1);
    if (length < 1e-7) continue;
    patch(Math.min(x,x1)-radius, Math.min(y,y1)-radius, Math.max(x,x1)+radius, Math.max(y,y1)+radius,
      (k, px, py) => {
        const dx = px-x, dy = py-y;
        const t = clamp((dx*u+dy*v) / (length*length));
        const a = dx-u*t, b = dy-v*t, width = mix(r, r1, t);
        const d = (a*a+b*b) / (width*width);
        if (d >= 1 || width < .001) return;
        const bevel = Math.sqrt(1 - d);
        if (peak < 0) {
          marks[k] = Math.max(marks[k], -peak * bevel);
          return;
        }
        const rise = mix(points[j-1][3] ?? peak, points[j][3] ?? peak, t);
        const z = mix(foot, rise, bevel) * smooth((1-d)*8.5);
        if (scales && d < closest[k] && z > field[k]-.009) {
          closest[k] = d;
          const arc = Math.asin(Math.max(-1, Math.min(1, (dy*u-dx*v)/(width*length)))) * width;
          const across = arc / .092 + .5;
          const arch = bump(fract(across)*2-1);
          const fish = fract((station + t*length)/.103 + .38*arch);
          detail[k] = .014 * bevel * (.34*arch + .61*fish - 1.39*gaussian((fish-.12)/.12));
        }
        field[k] = Math.max(field[k], z);
      });
    station += length;
  }
  if (scales) for (let k = 0; k < field.length; k++) field[k] += detail[k];
  return points;
}

function oval(cx, cy, rx, ry, angle, peak, foot = 0) {
  const s = Math.sin(angle), c = Math.cos(angle), size = Math.max(rx, ry);
  patch(cx-size, cy-size, cx+size, cy+size, (k, x, y) => {
    const u = (c*(x-cx)+s*(y-cy))/rx, v = (c*(y-cy)-s*(x-cx))/ry;
    const dist = 1-u*u-v*v;
    if (dist <= 0) return;
    if (peak < 0) marks[k] = Math.max(marks[k], -peak * Math.sqrt(dist));
    else field[k] = Math.max(field[k], mix(foot, peak, Math.sqrt(dist)) * smooth(9*dist));
  });
}
function incise() {
  for (let i = 0; i < field.length; i++) field[i] -= marks[i];
  marks.fill(0);
}

function clouds() {
  // Ruyi heads in different degrees of wear. Longer tails pass behind
  // the animals and emerge through the negative spaces.
  for (const [x, y, r, a, long] of [
    [-1.21,.14,.21,-.04,2.3], [-1.08,.55,.28,.63,2.4], [-.68,.25,.16,1.56,1.8],
    [-1.46,.84,.15,1.17,1.9], [-1.09,1.22,.19,-.67,2.1], [-1.38,1.93,.23,-1.44,2.3],
    [-1.18,2.31,.24,-.57,2.5], [-.82,2.6,.2,-2.26,2.25], [-.26,2.32,.31,.5,2.65],
    [.01,2.61,.14,2.8,2.5], [.46,2.43,.21,2.33,2.2], [.96,2.55,.22,2.7,2.6],
    [1.34,2.02,.28,-1.16,2.4], [1.09,1.64,.23,-.62,2.7], [1.46,1.14,.17,-1.65,2.4],
    [1.09,.83,.32,-.53,2.9], [1.35,.33,.22,2.87,2.6], [.81,.15,.18,.82,2.8],
    [.45,.77,.17,-.37,2.26], [.15,1.23,.29,-.47,2.6], [.48,1.83,.21,-1.4,2.3],
    [-.41,1.63,.21,1.27,2.3], [-.23,.95,.18,.23,2.7], [-.97,1.92,.19,-1.7,2.4],
  ]) {
    const s = Math.sin(a), c = Math.cos(a), turn = a < 0 ? -1 : 1;
    const line = points => points.map(([u,v,t]) => [x+r*(u*c-v*s*turn),y+r*(v*c*turn+u*s),t*r]);
    const head = line([
      [.04,.09,.11],[-.19,.24,.171],[-.28,.01,.20],[.08,-.18,.221],[.38,.1,.24],
      [.17,.54,.27],[-.29,.62,.24],[-.66,.33,.26],[-.71,-.08,.25],[-.51,-.45,.25],
      [-.12,-.56,.26],[.48,-.42,.21],[1,-.47,.2],[long*.75,-.75,.14],[long,-.49,.017],
    ]);
    const peak = .018 + r*.14;
    stroke(head, peak, .013);
    stroke(line([[.34,.32,.15],[.72,.29,.24],[.86,.01,.19],[.78,-.18,.17],[.49,-.18,.029]]), peak*.9, .013);
    stroke(line([[.77,.04,.19],[1.16,.21,.17],[1.51,.14,.11],[long*.89,.34,.02]]), peak*.72, .012);
    stroke(line([[-.93,.31,.025],[-1.04,-.05,.09],[-.84,-.47,.076],[-.46,-.72,.014]]), peak*.65, .008);
    stroke(head.map(([u,v,t]) => [u,v,t*.17]), -.0065);
  }
  incise();
}

// Three turned claws, each cutting back into the palm. Local -Y is
// the grasp direction, the heel is higher than the cut tips.
function paw(x, y, angle, scale, lift) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const pose = p => p.map(([u,v,r]) => [x + (u*c-v*s)*scale, y + (u*s+v*c)*scale, scale*r]);
  oval(x,y,.095*scale,.069*scale,angle,lift,.039);
  for (const d of [-1,0,1]) {
    const a = d*.081, b = d*.164, z = d === 0 ? .04 : 0;
    stroke(pose([[d*.033,.013,.049],[a,-.052,.042],[b,-.129-z,.038],[b+.024,-.207-z,.025],[b-.012,-.245-z,.003]]),
      lift*.93, .041);
    stroke(pose([[a-.041,-.078,.004],[a,-.065,.009],[a+.023,-.043,.002]]),-.012);
  }
  stroke(pose([[-.058,.037,.024],[-.134,.071,.033],[-.191,.052,.032],[-.212,.017,.01]]),lift*.82,.037);
  incise();
}

function dragon() {
  // Rear legs and a foreleg disappear behind the long coil.
  stroke([[.96,1.58,.103],[.92,1.28,.087],[1.21,1.14,.069],[1.32,.99,.046],[1.18,.87,.049]],.11,.038);
  paw(1.15,.86,-.71,.86,.113);
  stroke([[.12,1.94,.112],[.41,2.19,.079],[.69,2.17,.056],[.8,2.39,.066]],.12,.042);
  paw(.82,2.39,2.27,.83,.115);
  stroke([[-1.06,1.38,.1],[-1.34,1.14,.085],[-1.29,.82,.075],[-1.06,.67,.054],[-1.01,.47,.06]],.123,.034);
  paw(-1.01,.48,.33,.91,.127);
  // Flame-like tail and the recurve sweeping behind the head.
  for (let j = 0; j < 4; j++) {
    stroke([[.75,2.44,.078],[.48,2.51-.05*j,.059],[.31,2.59-.077*j,.038],[.078-.05*j,2.65-.044*j,.005]],.085,.032);
  }
  const path = stroke([
    [-.91,1.15,.16,.17],[-1.19,1.37,.185,.156],[-1.17,1.78,.175,.146],
    [-.83,2.13,.204,.17],[-.48,2.22,.21,.177],[-.14,2.08,.2,.174],
    [.16,1.6,.173,.162],[.43,1.22,.16,.147],[.83,1.19,.174,.159],
    [1.11,1.49,.155,.145],[1.25,1.93,.131,.13],[1.13,2.26,.108,.114],[.89,2.39,.078,.103],[.54,2.43,.048,.088],
  ],.17,.039,true);
  const rim = (i, distance, shift, size) => {
    const [x,y,r] = path[i], prev = path[i-1], next = path[i+1];
    const dx = next[0]-prev[0], dy = next[1]-prev[1], f = r / Math.hypot(dx,dy);
    return [x+(dx*shift-dy*distance)*f,y+(dy*shift+dx*distance)*f,size*r];
  };
  for (let j = 3; j + 2 < path.length; j += 3) {
    stroke([rim(j,.81,-.06,.28),rim(j,1.25,.17,.21),rim(j,1.46,.58,.025)],.095,.046);
  }
  // The second foreleg curls behind the pearl.
  stroke([[-.17,2.04,.109],[-.18,1.72,.09],[-.46,1.65,.068],[-.48,1.47,.057],[-.25,1.37,.056]],.148,.041);
  paw(-.22,1.36,.12,.93,.149);

  // Branched horn, the other antler in foreshortening.
  stroke([[-.99,1.28,.054],[-.84,1.44,.051],[-.89,1.67,.04],[-.72,1.89,.011]],.176,.071);
  stroke([[-.88,1.56,.029],[-.74,1.62,.025],[-.68,1.78,.006]],.182,.064);
  stroke([[-1.08,1.27,.05],[-1.26,1.51,.038],[-1.46,1.6,.031],[-1.5,1.8,.006]],.159,.071);
  stroke([[-1.35,1.54,.028],[-1.32,1.75,.024],[-1.42,1.93,.003]],.153,.079);
  // Locks of mane follow the jaw in successively smaller curls.
  for (let j = 0; j < 6; j++) {
    const x = -1.08+.088*j, y = 1.22-.076*j;
    stroke([[x,y,.058],[x-.14,y-.111,.073],[x-.17,y-.261,.055],[x-.086,y-.432,.009]],.152-.006*j,.047);
    stroke([[x-.046,y-.03,.003],[x-.15,y-.127,.011],[x-.161,y-.26,.009],[x-.114,y-.354,.002]],-.018);
  }
  incise();
  // Cheeks, open mouth and turned muzzle.
  oval(-.925,1.154,.239,.202,-.39,.207,.087);
  stroke([[-.928,1.087,.11],[-.796,.927,.084],[-.634,.845,.071],[-.51,.852,.047]],.177,.053);
  stroke([[-.873,1.185,.134],[-.688,1.11,.093],[-.51,1.08,.081],[-.426,1.115,.088]],.199,.071);
  stroke([[-.85,1.064,.013],[-.688,1.013,.029],[-.501,1.013,.019]],-.072);
  oval(-.816,1.225,.085,.055,-.18,-.031);
  oval(-.42,1.126,.035,.022,-.77,-.034);
  incise();
  stroke([[-.638,1.073,.026],[-.622,.984,.018],[-.649,.943,.003]],.183,.084);
  stroke([[-.527,1.079,.03],[-.496,.986,.017],[-.514,.949,.004]],.18,.078);
  oval(-.819,1.216,.049,.044,0,.214,.144);
  oval(-.807,1.209,.017,.024,0,-.031);
  stroke([[-.691,1.202,.017],[-.786,1.291,.044],[-.94,1.298,.037],[-1.126,1.407,.006]],.216,.14);
  incise();
  // The thin countercurves separate the open mouth from the crest.
  stroke([[-.476,1.11,.033],[-.364,1.201,.022],[-.227,1.161,.019],[-.097,1.039,.015],[.074,1.084,.011],[.064,1.19,.004]],.126,.045);
  stroke([[-.565,.895,.027],[-.455,.868,.024],[-.343,.931,.018],[-.27,1.031,.012],[-.15,.996,.004]],.134,.036);
  stroke([[-.892,1.026,.046],[-.777,.889,.039],[-.819,.708,.032],[-.693,.537,.012]],.168,.076);
}

function crane() {
  for (const j of [-1,1]) {
    const x = .984+.132*j;
    stroke([[.344,1.667,.056],[.639,1.999+.069*j,.033],[.81,2.193+.084*j,.032],[x,2.466,.017]],.104,.031);
    for (const d of [-1,0,1]) {
      stroke([[x,2.459,.014],[x+.041*(1+d),2.539,.014],[x+.09+.071*d,2.622,.003]],.104,.036);
    }
  }
  function plume(a, b, c, width, peak) {
    const dx = c[0]-b[0], dy = c[1]-b[1];
    const line = [
      [...a,width*.52],[...b,width],
      [b[0]+.59*dx,b[1]+.59*dy,width*.822],[...c,.003],
    ];
    stroke(line,peak,.041);
    stroke(line.map(([x,y,r]) => [x,y,r*.124]),-.013);
  }
  // The far wing turns upward. A second, shorter row of coverts overlaps
  // the vanes. Leave a glimpse of sky between the last four primaries.
  for (let j = 0; j < 10; j++) {
    const t = j/9, d = Math.sin(t*2.64);
    plume([-.091-.132*t,1.63],[-.76+.57*t,1.68+.643*t],
      [-1.53+.722*t+.47*t*t,1.43+.928*t+.46*d],.097-.017*t,.09+.028*t);
  }
  incise();
  for (let j = 0; j < 9; j++) {
    const t = j/8;
    plume([.071,1.531],[-.481+.32*t,1.641+.332*t],
      [-1.037+.899*t,1.614+.627*t+.197*Math.sin(2.9*t)],.084,.14);
  }
  incise();
  stroke([[-.033,1.37,.148],[-.446,1.571,.164],[-.84,1.737,.099],[-1.24,1.648,.023]],.163,.072);
  // The near wing cups the carving and follows its corner.
  for (let j = 0; j < 11; j++) {
    const t = j/10, d = Math.sin(t*Math.PI);
    plume([.332,1.247],[.585+.514*t, .731+.843*t],
      [.56+.93*t+.345*d,.097+1.903*t-.139*d],.091,.108+.024*t);
  }
  incise();
  for (let j = 0; j < 9; j++) {
    const t = j/8;
    plume([.181,1.34],[.449+.322*t,.943+.42*t],
      [.551+.636*t,.473+1.217*t],.093,.151);
  }
  incise();
  stroke([[.13,1.455,.17],[.419,1.061,.154],[.638,.661,.082],[.854,.383,.019]],.17,.063);
  // Tail coverts taper along the paired legs.
  for (let j = 0; j < 6; j++) {
    const t = j/5;
    plume([.239,1.475],[.695-.317*t,1.694+.317*t],[.966-.54*t,1.819+.63*t],.102,.124+.012*t);
  }
  incise();
  oval(.132,1.471,.562,.267,.797,.179,.057);
  const chest = (u,v) => [.138+.699*u-.715*v,1.493+.715*u+.699*v];
  for (let j = 0; j < 3; j++) for (let i = -1; i <= 1; i++) {
    const x = -.114+.12*j - .057*Math.abs(i);
    const y = .119*i + (j%2)*.043;
    stroke([[...chest(x-.028,y-.061),.002],[...chest(x+.039,y-.047),.01],
      [...chest(x+.086,y),.011],[...chest(x+.057,y+.047),.009],
      [...chest(x-.042,y+.062),.002]],-.013);
  }
  incise();
  // Folded neck and the rounded cheek. A narrow crest and a knife-edged
  // bill meet the lower border of the sun.
  stroke([[.014,1.363,.167],[-.17,1.282,.135],[-.466,1.348,.105],[-.787,1.478,.081],
    [-1.012,1.392,.075],[-1.037,1.189,.071],[-.836,1.054,.076]],.177,.051);
  stroke([[-.172,1.243,.003],[-.47,1.316,.011],[-.803,1.45,.008],[-.995,1.358,.004]],-.014);
  incise();
  oval(-.819,1.023,.165,.108,-.539,.192,.089);
  stroke([[-.753,.988,.061],[-.587,.852,.041],[-.417,.652,.003]],.162,.053);
  stroke([[-.798,1.075,.021],[-.914,1.156,.038],[-1.102,1.089,.015],[-1.237,1.092,.003]],.20,.086);
  stroke([[-.828,.998,.012],[-.693,.944,.013],[-.511,.761,.004]],-.027);
  oval(-.795,1.054,.029,.027,0,-.034);
  incise();
}

function medallion(index) {
  // This ring is shared across the two halves, including the direction
  // of the chasing. The sun has twelve rays and the lotus eight petals.
  patch(-.8,0,.8,.8,(p,x,y) => {
    const r = Math.hypot(x,y), a = Math.atan2(y,x);
    if (r > .8) return;
    const n = index ? 8 : 12;
    const u = Math.cos(a*n*.5), t = Math.sin(a*n*.5);
    const line = Math.abs(u);
    const outer = .706-.22*line;
    const petal = bump((r-.489)/.232) * smooth((outer-r)/.084) * (1-.56*line);
    const leaf = bump((r-.421)/.155) * (1-Math.abs(t))**1.32;
    const bevel = bump((r-.732)/.019)*.063 + bump((r-.771)/.012)*.025;
    const edge = bump((r-.289)/.047)*.135 + bump((r-.354)/.012)*.031;
    const sun = .193*bump(r/.254);
    const z = .029 + Math.max(sun,edge,bevel,.165*petal,.137*leaf);
    field[p] = mix(field[p], z, smooth((.8-r)/.049));
  });
}

function finish() {
  patch(-1.65,0,1.65,2.83,(i,x,y) => {
    const u = 1.65-Math.abs(x), v = 2.83-y;
    const d = Math.min(u,v,(u+v-.31)*Math.SQRT1_2);
    const border = .048*bump((d-.038)/.039) + .021*bump((d-.11)/.014);
    const seam = Math.abs(x) < .79 ? 1 : smooth(y/.087);
    const contact = Math.max(field[i]*seam,.005);
    field[i] = Math.max(0,border+contact*smooth((d-.125)/.09));
  });
}

// Preserve broader chisel marks in the geometry. The raised grid ends
// exactly on the mitred socket. Both halves meet along the diameter.
const cols = 24, bands = 20;
const station = t => t < .9 ? 2.8*t : 2.52+3.1*(t-.9);
function displacement() {
  const mesh = Buffer.alloc((cols+1)*(bands+1));
  for (let j = 0; j <= bands; j++) {
    const y = station(j/bands), side = 1.65-Math.max(0,y-2.52);
    for (let i = 1; i < cols; i++) {
      const x = side*(2*i/cols-1);
      const u = Math.round(w*.5+x*sx), v = Math.round(h-y*sy);
      let sum = 0, weight = 0;
      for (let dy = -16; dy < 16; dy+=2) for (let dx = -16; dx < 16; dx+=2) {
        const t = Math.max(0,1-(dx*dx+dy*dy)/256);
        sum += field[Math.max(0,Math.min(h-1,v+dy))*w + Math.max(0,Math.min(w-1,u+dx))] * t;
        weight += t;
      }
      const z = j === bands || (j === 0 && Math.abs(x) > .79) ? 0 : sum/weight;
      mesh[j*(cols+1)+i] = Math.round(Math.min(255,z*1000));
    }
  }
  for (let i = 1; i < cols/2; i++) {
    mesh[i] = mesh[cols-i] = Math.round((mesh[i]+mesh[cols-i])*.5);
  }
  rows.push(mesh.toString("base64"));
}

// The panel curves back to a higher lip. Project the two light sources
// into its sloping plane, tracing across both halves of the carving.
// Store separate access for each rotation of the mirrored figures.
function light() {
  const sample = (x,y) => {
    if (y < 0) { x = -x; y = -y; }
    const rim = Math.max(Math.abs(x)-1.65,y-2.83,(Math.abs(x)+y-4.17)*.5);
    if (rim > .44) return -1;
    if (rim > .22) return .11-.5*(rim-.22);
    if (rim > .1) return Math.min(.11,.02+(rim-.1)*1.42);
    if (rim > 0) return rim*.2;
    const i = Math.max(0,Math.min(w-1,Math.floor(w/2+x*sx)));
    const j = Math.max(0,Math.min(h-1,Math.floor(h-y*sy)));
    return field[j*w+i];
  };
  for (let turn = 0; turn < 4; turn++) {
    const a = turn&1 ? -1 : 1, b = turn&2 ? -1 : 1;
    const bytes = Buffer.alloc((cols+1)*(bands+1));
    const visibility = (x,y,dx,dy,dz,spread) => {
      let sum = 0;
      for (let j = 0; j < 13; j++) {
        const u = x+.019*Math.sin(j*2.4), v = y+.019*Math.cos(j*2.4);
        const z = sample(u,v)+.007;
        const ray = dz+spread*Math.sin(j*4.4);
        const tilt = dy + ray*.18/.22 + spread*Math.cos(j*4.4);
        let visible = 1;
        for (let t = .021; t < .94; t+=.012) {
          const high = sample(u+a*t*dx,v-b*t*ray/.774);
          if (high > z+t*tilt) { visible = 0; break; }
        }
        sum += visible;
      }
      return sum/13;
    };
    let p = 0;
    for (let j = 0; j <= bands; j++) {
      const y = station(j/bands), side = 1.65-Math.max(0,y-2.52);
      for (let i = 0; i <= cols; i++) {
        const x = side*(2*i/cols-1);
        const sun = visibility(x,y,-.944,.122,.307,.0105);
        const west = visibility(x,y,-.872,.454,.185,.07);
        bytes[p++] = 192 + 4*Math.round(west*7) + Math.round(sun*3);
      }
    }
    exposure.push(bytes.toString("base64"));
  }
}

function surface(index) {
  const rays = Array.from({length:8}, (_,i) => {
    const a = TAU*i/8;
    return [4,12,26,58,113].map(r => [Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a)),sx/r]);
  });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const t = j*w+i, p = 3*(index*w*h+t), z = field[t];
    const at = (u,v) => field[Math.max(0,Math.min(w-1,i+u))+w*Math.max(0,Math.min(h-1,j+v))];
    const dx = (at(-2,0)-at(2,0))*sx/4;
    const dy = (at(0,2)-at(0,-2))*sy/4;
    const inv = 1 / Math.sqrt(1+dx*dx+dy*dy);
    let horizon = 0;
    for (const line of rays) {
      let slope = 0;
      for (const [u,v,k] of line) slope = Math.max(slope,(at(u,v)-z)*k);
      horizon += slope / Math.sqrt(1+slope*slope);
    }
    rgb[p] = Math.round(255*clamp(.556+.78*z-.075*horizon));
    rgb[p+1] = Math.round(127.5+127.5*dx*inv);
    rgb[p+2] = Math.round(127.5+127.5*dy*inv);
  }
}

for (const [index, animal] of [dragon, crane].entries()) {
  field.fill(0);
  clouds();
  animal();
  medallion(index);
  finish();
  displacement();
  light();
  surface(index);
}

const bytes = await sharp(rgb,{raw:{width:w,height:2*h,channels:3}}).resize(width)
  .webp({quality:89,smartSubsample:true,effort:6}).toBuffer();
const digest = createHash("sha256").update(bytes).digest("hex").slice(0,12);
writeFileSync(process.argv[2] ?? new URL("../public/sect/fx/causeway-flight.webp",import.meta.url),bytes);
writeFileSync(process.argv[3] ?? new URL("../src/lib/sect/causeway-yubu.json",import.meta.url),
  JSON.stringify({digest,cols,bands,rows,exposure})+"\n");
console.log(bytes.byteLength,digest);
