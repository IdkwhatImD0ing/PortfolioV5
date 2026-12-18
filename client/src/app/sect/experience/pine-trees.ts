import { type Object3D, Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { SUNSET_DIR } from "@/lib/sect/night-bake";
import { BANK_TREES, COURT_TREES, RIDGE_TREES, RIM_TREES, type TreeSite } from "./library-trees";

type Twig = {
  from: Vector3; crook: Vector3; end: Vector3; angle: number; length: number; centre: Vector3;
  spread: number;
};
type Branch = { path: Vector3[]; radii: number[]; sides: number; pale: boolean };
type Pine = {
  site: TreeSite; seed: number; twigs: Twig[]; trunk: Branch[];
  mature: boolean; sprays: number; tone: number;
};
type DrawSpray = (
  base: Vector3, angle: number, rise: number, length: number,
  sky: number, sun: number, tone: number,
) => void;

// Five measured trees at the court. The lowest surviving leader, its
// angle around the stem, and the missing limbs below the windward crown.
// Each tree retains a different amount of growth under its main fork,
// and a different proportion of girth to height and reach.
const habit = [
  [.31, .28, 1, .93,1.19], [.36, 2.65, 4,1.01,1.06], [.29, 1.17, 2,1,1.16],
  [.39,-1.6, 3, .88,.96], [.44, 2.98, 1,1.07,1.23],
];
const fullTurn = 2*Math.PI;
const light = new Vector3(...SUNSET_DIR).normalize();
const sky = new Vector3(0,1,0);
const east = new Vector3(1,0,0);

export interface TreeShade { x: number; z: number; radius: number; opacity: number }
const shade = new WeakMap<Object3D, TreeShade[]>();
export function treeShade(root: Object3D) { return shade.get(root); }

// The live depth pass already sees the actual bark and wind cutouts.
// Store only the loss of diffuse skylight under these five crowns. The
// impostors and a discarded or failed planting get no extra shadow.
function shadePoints(tree: Pine, marks: TreeShade[]) {
  const [x,y,z,h] = tree.site;
  marks.push({x,z,radius:h*.139,opacity:.91});
  // The root flare has seven tapering arms. Its far end lies in the soil.
  for (const {path} of tree.trunk.slice(1,8)) {
    for (let i=1; i<path.length; ++i) {
      const p = path[i], t = i/(path.length-1);
      marks.push({x:p.x,z:p.z,radius:h*(.076-.029*t),opacity:.63-.28*t});
    }
  }
  for (const {centre:p,spread} of tree.twigs) {
    // A higher clump subtends a smaller solid angle over a wider area.
    const radius = spread+.43*(p.y-y);
    marks.push({x:p.x,z:p.z,radius,opacity:.36*(spread/radius)**2});
  }
}

// Scaling the number of shoots leaves all the limbs and their light
// occluders in place across the quality tiers.
function density(mature: boolean, tall: boolean, low: boolean) {
  return mature ? (low ? 13 : 28) : tall ? (low ? 9 : 18) : (low ? 6 : 12);
}

export function treeBudget(near: boolean, rim: boolean, low: boolean) {
  const garden = near ? 5*33*density(true,true,low) : 0;
  let count = garden;
  if (rim) for (const site of RIDGE_TREES) count += 5*ridgeSprays(site,low);
  for (const sites of [near ? BANK_TREES : [],rim ? RIM_TREES : []]) {
    for (const site of sites) {
      const tall = site[3]>4.5;
      count += (tall ? 17 : 10)*density(false,tall,low);
    }
  }
  return count;
}

// At 140 m the leader and the bare lower arms are still a few pixels
// across. Use five larger tufts on this ridge and share the same canopy
// light, bark and cutout shadow passes as the pines around the court.
function ridgeSprays(site: TreeSite, low: boolean) {
  return site[3]>6.5 ? (low ? 6 : 11) : (low ? 5 : 8);
}
function ridgePine(site: TreeSite, low: boolean): Pine {
  const [x,y,z,h,dx,dz] = site;
  const seed = Math.round(x*1757-z*137);
  const random = seededRandom(seed);
  const heading = Math.atan2(dz,dx);
  const lean = (random()-.5)*h*.13;
  const path = [-.07,.31,.53,.71,.84].map((t,i)=>{
    const drift = Math.sin(6*t)*lean;
    const u = i ? t+.12*random() : 0;
    return new Vector3(x+dx*u-drift*Math.sin(heading),y+h*t,z+dz*u+drift*Math.cos(heading));
  });
  const trunk: Branch[] = [{
    path,radii:[.037,.024,.016,.010,.004].map(r=>r*h),sides:low ? 3 : 4,pale:false,
  }];
  const twigs: Twig[] = [];
  for (let i=0; i<5; ++i) {
    const axis = path[Math.min(i+1,4)];
    const a = heading+2.4*i-.7+1.4*random();
    const span = h*(.31-.048*i+.12*random());
    const tip = axis.clone().add(new Vector3(Math.cos(a)*span,h*(.06*random()-.02),Math.sin(a)*span));
    trunk.push({path:[axis,tip],radii:[h*(.012-.002*i),.002*h],sides:3,pale:false});
    const from = axis.clone().lerp(tip,.43);
    const centre = from.clone().lerp(tip,.68);
    const length = h*(.23+.093*random());
    centre.y += .19*length;
    twigs.push({from,crook:from.clone().lerp(tip,.52),end:tip,angle:a,length,centre,spread:.89*length});
  }
  return {site,seed,twigs,trunk,mature:false,sprays:ridgeSprays(site,low),tone:.81+.17*random()};
}

// At the crossing the eye passes almost level with the branches. Six
// staggered arms reach back into the wind, each lifting at the tip. Four
// of them divide at the elbow, leaving gaps through to the bright sky.
function ledgeSprays(site: TreeSite, low: boolean) {
  return site[3]>5 ? (low ? 6 : 10) : (low ? 5 : 8);
}
function cliffPine(site: TreeSite, low: boolean): Pine {
  const [x,y,z,h,dx,dz] = site;
  const seed = Math.round(x*1757-z*137);
  const random = seededRandom(seed);
  const heading = Math.atan2(dz,dx);
  const lean = (random()-.5)*h*.16;
  const gap = .24+.22*random();
  const reach = .9+.33*random();
  // Exposed Huangshan pines carry the greatest mass at the upper
  // fork. Keep the two long lateral arms bare close to the trunk.
  const path = [-.082,.046,gap,gap+.16,.684,.765,.828,.887].map((t,i)=>{
    const drift = i<2 ? 0 : Math.sin(8*t)*lean+h*(random()-.5)*.046;
    const u = i<2 ? 0 : (.5-.5*Math.cos(t*3.97))+.14*(random()-.5);
    return new Vector3(x+dx*u-drift*Math.sin(heading),y+h*t,z+dz*u+drift*Math.cos(heading));
  });
  const trunk: Branch[] = [{
    path,radii:[.057,.034,.026,.022,.016,.011,.007,.002].map(r=>r*h),sides:low ? 4 : 6,pale:false,
  }];
  const twigs: Twig[] = [];
  for (let i=0; i<6; ++i) {
    const axis = path[i+2];
    const angle = heading+2.4*i+(random()-.5)*1.34;
    const c = Math.cos(angle), s = Math.sin(angle);
    const span = (.355-.034*i+.116*(random()-.5))*h*reach;
    const shift = (random()-.5)*span*.47, sink = span*(random()*.2-.14);
    const elbow = axis.clone().add(new Vector3(.53*c*span-shift*s,sink,.53*s*span+shift*c));
    const end = axis.clone().add(new Vector3(c*span,sink+(.012+.032*random())*h,s*span));
    const r = (.014-.0018*i)*h;
    trunk.push({path:[axis,elbow,end],radii:[r,r*.69,r*.18],sides:3,pale:false});
    for (let j=0; j<(i===1 || i===2 ? 1 : 2); ++j) {
      const a = angle+(j ? (random()>.5 ? 1 : -1)*(.86+.69*random()) : 0);
      const from = j ? elbow : elbow.clone().lerp(end,i<3 ? .5 : .24);
      const k = (.104+.098*random())*h;
      const tip = j ? from.clone().add(new Vector3(k*Math.cos(a),h*(.012+.051*random()),k*Math.sin(a))) : end;
      if (j) trunk.push({path:[from,tip],radii:[r*.55,r*.15],sides:3,pale:false});
      const centre = from.clone().lerp(tip,.68);
      const length = (.172+.086*random())*h*(i<3 ? .96 : 1.07);
      centre.y += .22*length;
      twigs.push({from,crook:from.clone().lerp(tip,.52),end:tip,angle:a,length,centre,spread:.83*length});
    }
  }
  return {site,seed,twigs,trunk,mature:false,sprays:ledgeSprays(site,low),tone:.79+.26*random()};
}

export function cliffBudget(pines: readonly TreeSite[], scrub: readonly TreeSite[], low: boolean) {
  let total = 0;
  for (const site of pines) total += 10*ledgeSprays(site,low);
  for (const site of scrub) total += 5*ridgeSprays(site,low);
  return total;
}

export function* cliffTrees(
  pines: readonly TreeSite[], scrub: readonly TreeSite[], low: boolean,
  wood: number[], bark: number[], faces: number[], spray: DrawSpray,
) {
  const trees: Pine[] = [];
  for (const site of pines) {
    trees.push(cliffPine(site,low));
    yield;
  }
  for (const site of scrub) {
    trees.push(ridgePine(site,low));
    yield;
  }
  yield* drawTrees(trees,low,wood,bark,faces,spray);
}

/** The lower boughs carry their weight on long bare elbows. The arms
 * that survive the wind at the top fork early into overlapping fans.
 * Keep the branches asymmetric and let the needles grow up to the light. */
function skeleton(site: TreeSite, mature: boolean, index: number, low: boolean): Pine {
  const [x,y,z,h,dx,dz] = site;
  const tall = h>4.5;
  const seed = Math.round(x*1757-z*137);
  const rng = seededRandom(seed);
  const form = seededRandom(seed+1786);
  const rand = (a: number,b: number)=>a+(b-a)*rng();
  const [first,heading,missing,girth,reach] = mature ? habit[index] :
    [rand(.19,.43),Math.atan2(dz,dx)+rand(-1,1),-1,.88+.21*form(),1.09+.49*form()];
  const trunk: Branch[] = [], twigs: Twig[] = [];
  const tone = rand(.73,1.09);
  const sides = mature ? (low ? 9 : 18) : low ? 5 : tall ? 8 : 6;
  const branch = (path: Vector3[], widths: number[], size: number, n: number, pale = false) => {
    trunk.push({path,radii:widths.map(r=>r*size),sides:n,pale});
  };
  const scale = Math.sqrt(h*.1);
  const axis = new Vector3(dx,0,dz).normalize();
  const curve = rand(.16,.42)*(rng()>.5 ? 1 : -1);
  const stations = [-.074,.028,.11,.24,.35,.47,.59,.69,.77,.84,.91];
  const stem = stations.map((t,i)=>{
    const u = Math.max(0,t);
    const bend = .5-.5*Math.cos(u*3.72);
    const drift = Math.sin(8.34*u)*curve*scale;
    return new Vector3(x+dx*bend-axis.z*drift, y+h*t, z+dz*bend+axis.x*drift)
      .addScaledVector(axis,i<2 ? 0 : rand(-.165,.165)*scale);
  });
  const taper = [.06,.037,.028,.026,.023,.022,.017,.013,.011,.007,.002];
  if (mature) {
    // Extra wood near forks and a smooth, crooked trunk between them.
    // Retain the original points so every bough has the same socket.
    const path = [stem[0]], widths = [taper[0]];
    for (let i=1; i<stem.length; ++i) {
      const a = stem[i-1], b = stem[i];
      const mid = a.clone().lerp(b,.5).multiplyScalar(1.125)
        .addScaledVector(stem[Math.max(0,i-2)],-.0625)
        .addScaledVector(stem[Math.min(stem.length-1,i+1)],-.0625);
      path.push(mid,b);
      widths.push((taper[i-1]+taper[i])*(.45+.06*form()),taper[i]);
    }
    branch(path,widths,h*girth,sides);
  } else branch(stem,taper,h*girth,sides);
  function at(t: number) {
    const i = Math.min(stations.length-2,stations.findIndex(v=>v>=t)-1);
    const path = trunk[0].path;
    const steps = mature ? 2 : 1;
    const distance = steps*(i+(t-stations[i])/(stations[i+1]-stations[i]));
    const k = Math.floor(distance);
    return path[k].clone().lerp(path[k+1],distance-k);
  }
  if (mature) for (let i=0; i<7; i++) {
    const a = i*2.4+rand(-.28,.27);
    const r = rand(.089,.173)*h;
    const root = (u: number,d: number,lift: number) =>
      new Vector3(x+r*u*Math.cos(a+d),y+lift,z+r*u*Math.sin(a+d));
    const bend = .55*(form()-.5);
    const hip = root(.42,bend,rand(.08,.15));
    const arch = root(.68,bend-.15,.025+form()*.056);
    const toe = root(.85,-bend,-.04);
    const end = root(1,-bend-.16,-rand(.16,.29));
    branch([stem[1],hip,arch,toe,end],[.021,.015,.009,.006,.002],h,low ? 4 : 6);
  }
  // Weathered snags at the bases of shed branches. A broken end should
  // never carry a tuft, even on the denser tier.
  if (mature || tall) for (let i=0; i<(mature ? 4 : 2); i++) {
    const a = heading+2.4*(i+1), r = rand(.041,.136)*h;
    const base = at(rand(.14,first+.14));
    const elbow = base.clone().add(new Vector3(Math.cos(a)*r*.67,r*rand(-.19,.15),Math.sin(a)*r*.67));
    const end = elbow.clone().add(new Vector3(Math.cos(a+.33)*r*.33,r*rand(.04,.33),Math.sin(a+.33)*r*.33));
    branch([base,elbow,end],[.009,.005,.001],h,4,true);
  }
  const arms = mature ? 12 : tall ? 7 : 5;
  for (let i=0; i<arms; i++) {
    if (i===missing) continue;
    const top = i>=arms-3;
    const u = i/(arms-1);
    const height = i===arms-1 ? .905 : first+(.855-first)*(1-(1-u)**1.46)+rand(-.015,.015);
    const base = at(height);
    const angle = heading+i*2.4+rand(-.49,.39);
    const c = Math.cos(angle), s = Math.sin(angle);
    const span = h*reach*(i===0 ? .305 : top ? rand(.052,.15) : rand(.14,.29));
    const shoulder = rand(-.038,.038);
    const point = (t: number, side: number, lift: number) =>
      new Vector3(base.x+span*c*t-h*side*s,base.y+h*lift,base.z+span*s*t+h*side*c);
    const drop = rand(-.052,.005)*(top ? .27 : 1);
    const bend = point(.45,shoulder,drop);
    const end = point(.87,shoulder*.55,drop+rand(.012,.047));
    const diameter = (1.11-.59*u)*h;
    const elbow = point(.16,-.38*shoulder,.013);
    const joint = bend.clone().lerp(end,.49);
    joint.y -= h*.011*form();
    joint.addScaledVector(axis,h*(form()-.5)*.027);
    branch([base,elbow,bend,joint,end],[.014,.010,.008,.005,.003],diameter,mature&&!low ? 6 : 4);
    if (mature && i<7) {
      // A few snapped lower spurs survive under each pad. They cast
      // finer broken lines across the bole and echo the old forks.
      const stub = elbow.clone().lerp(bend,.19+.51*form());
      const a = angle+1.2* (i%2 ? -1 : 1);
      const k = stub.clone().add(new Vector3(.048*Math.cos(a),-.017,.048*Math.sin(a)).multiplyScalar(h));
      const tip = k.clone().add(new Vector3(.036*Math.cos(a+.51),.024,.036*Math.sin(a+.51)).multiplyScalar(h));
      branch([stub,k,tip],[.004,.0025,.0006],diameter,3,true);
    }
    const fans = mature || (tall && top) ? 3 : 2;
    for (let j=0; j<fans; j++) {
      const hand = j===0 ? 0 : j===1 ? 1 : -1;
      const t = hand ? rand(.02,.79) : 1;
      const origin = t<.49 ? bend.clone().lerp(joint,t/.49) : joint.clone().lerp(end,(t-.49)/.51);
      const a = angle+hand*rand(.81,1.53)+rand(-.24,.24);
      const sprig = h*rand(.075,.136)*(mature ? 1.08 : 1.28);
      const tip = origin.clone().add(new Vector3(
        Math.cos(a)*sprig,h*rand(.006,.047),Math.sin(a)*sprig,
      ));
      const crook = origin.clone().lerp(tip,.52);
      crook.y -= .013*h;
      if (mature) branch([origin,crook,tip],[.005,.003,.001],diameter,3);
      else {
        branch([origin,tip],[.005,.001],diameter,3);
        crook.lerpVectors(origin,tip,.52);
      }
      const length = h*rand(.078,.12)*(mature ? 1 : tall ? 1.47 : 1.83);
      const centre = origin.clone().lerp(tip,.75);
      centre.y += length*.25;
      twigs.push({from:origin,crook,end:tip,angle:a,length,centre,spread:.84*length});
    }
  }
  return {site,seed,twigs,trunk,mature,sprays:density(mature,tall,low),tone};
}

// Trace through soft, flattened volumes at the actual ends of the boughs.
// The projected depth of the neighbouring tiers darkens both wood and
// old growth. Use a wider, weaker vertical footprint for sky visibility.
const rise = 1.92;
const key = new Vector3(light.x,light.y*rise,light.z).normalize();
function visibility(p: Vector3, cover: Twig[], skip?: Twig) {
  let direct = 1, ambient = 1;
  for (let i=0; i<cover.length; i++) {
    const twig = cover[i];
    if (twig===skip) continue;
    const x = twig.centre.x-p.x, z = twig.centre.z-p.z, h = (twig.centre.y-p.y)*rise;
    const radius = twig.spread;
    if (h< -radius) continue;
    const horizontal = x*x+z*z;
    const spread = radius*radius;
    if (h>0 && horizontal<spread*2.56) {
      ambient *= 1-.48*(1-horizontal/(spread*2.56))*Math.min(1,2*radius/h);
    }
    const depth = x*key.x+h*key.y+z*key.z;
    if (depth<=0) continue;
    const offset = horizontal+h*h-depth*depth;
    if (offset<spread) direct *= .13+.87*Math.max(0,offset/spread);
  }
  return {direct,ambient:.26+.74*ambient};
}

/** Carry a cross section through the changes of direction instead of
 * closing each segment with a cap. The bark furrows run into the root
 * flare. Their lit sides face the same western sun as the court. */
function timber(
  tree: Pine, cover: Twig[], wood: number[], bark: number[], faces: number[],
) {
  const form = seededRandom(tree.seed+138);
  const forward = new Vector3(), radial = new Vector3(), axis = new Vector3(), side = new Vector3();
  for (const {path,radii,sides,pale} of tree.trunk) {
    const phase = form()*fullTurn;
    const long = sides>6;
    const shade = long ? undefined : visibility(path[path.length-1],cover);
    for (let j=0; j<path.length; ++j) {
      const p = path[j], r = radii[j], start = wood.length/3;
      const {direct,ambient} = shade ?? visibility(p,cover);
      const soil = Math.min(1,Math.max(0,(p.y-tree.site[1])*.78));
      const base = (.43+.57*soil)*(pale ? 1.27 : 1);
      forward.subVectors(path[Math.min(j+1,path.length-1)],path[Math.max(0,j-1)]).normalize();
      if (!j) axis.crossVectors(forward,Math.abs(forward.y)>.86 ? east : sky).normalize();
      side.crossVectors(forward,axis).normalize();
      axis.crossVectors(side,forward);
      for (let k=0; k<sides; k++) {
        const a = phase+fullTurn*k/sides+.46*j/path.length;
        radial.copy(axis).multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a));
        const furrow = long && k%3===1;
        const width = r*(furrow ? .89 : .94+form()*.17);
        wood.push(p.x+width*radial.x,p.y+width*radial.y,p.z+width*radial.z);
        const grain = base*(furrow ? .52 : .68+form()*.55);
        const shade = grain*ambient*(.8+.43*radial.y);
        const sun = grain*direct*tree.site[6]*Math.max(0,light.dot(radial));
        bark.push(2+10*shade+32*sun,2+8*shade+16*sun,2+7*shade+7*sun);
        if (j) {
          const a = start+k, b = start+(k+1)%sides;
          faces.push(a-sides,b-sides,a, a,b-sides,b);
        }
      }
    }
  }
}

function foliage(tree: Pine, cover: Twig[], low: boolean, spray: DrawSpray) {
  const growth = seededRandom(tree.seed+2664);
  const at = new Vector3();
  for (const twig of tree.twigs) {
    const {direct,ambient} = visibility(twig.centre,cover,twig);
    const exposure = tree.site[6];
    const sun = direct*exposure;
    const tint = tree.tone*(.83+.35*growth())*(.84+.16*exposure);
    for (let j=0; j<tree.sprays; j++) {
      const t = (j+growth())/tree.sprays;
      const a = twig.angle+2.4*j+growth()*.53;
      if (t<.52) at.lerpVectors(twig.from,twig.crook,t/.52);
      else at.lerpVectors(twig.crook,twig.end,(t-.52)/.48);
      const r = twig.length*(.59+.65*growth())*(low ? 1.16 : 1);
      const rise = -.24+.46*t+.78*growth();
      const edge = .58+.52*t;
      const face = .5+.5*(Math.cos(a)*light.x+Math.sin(a)*light.z);
      const facing = .09+.79*face+.6*rise;
      spray(at,a,rise,r,ambient*edge*(1.41-.41*exposure),sun*edge*Math.max(.035,facing),tint);
    }
  }
}

/** Grow on the hidden streamed set, using the existing opaque branch
 * and wind-driven spray batches. Keep the axes fixed to the mountain. */
export function* pineTrees(
  near: boolean, rim: boolean, low: boolean,
  wood: number[], bark: number[], faces: number[], spray: DrawSpray,
) {
  const trees: Pine[] = [];
  for (const sites of [near ? COURT_TREES : [],near ? BANK_TREES : [],rim ? RIM_TREES : []]) {
    for (let i=0; i<sites.length; i++) {
      trees.push(skeleton(sites[i],sites===COURT_TREES,i,low));
      yield;
    }
  }
  if (rim) for (const site of RIDGE_TREES) {
    trees.push(ridgePine(site,low));
    yield;
  }
  return yield* drawTrees(trees,low,wood,bark,faces,spray);
}

function* drawTrees(
  trees: Pine[], low: boolean, wood: number[], bark: number[], faces: number[], spray: DrawSpray,
) {
  const marks: TreeShade[] = [];
  for (const tree of trees) {
    const [x,,z] = tree.site;
    const cover: Twig[] = [];
    for (const neighbour of trees) {
      if ((neighbour.site[0]-x)**2+(neighbour.site[2]-z)**2<144) cover.push(...neighbour.twigs);
    }
    timber(tree,cover,wood,bark,faces);
    if (tree.mature) shadePoints(tree,marks);
    yield;
    foliage(tree,cover,low,spray);
    yield;
  }
  return marks;
}

/** Record only on final attachment. The ground and the tree batch have
 * separate roots in a single streamed set and are discarded together. */
export function plantShade(roots: readonly Object3D[], marks: TreeShade[]) {
  if (marks.length) for (const root of roots) shade.set(root,marks);
}
