/**
 * Cut an eroded rim to the shipping terrain. Offline only, no tessellator,
 * acceleration structure or placement pass on the visitor's main thread.
 * After craft-reference.mjs run node client/scripts/escarpments.mjs [area ...]
 * then install-craft.mjs --rock blender/xianxia-sect/out/escarpments/AREA.rock.bin
 * for both tiers. Leaves the editable Blender sets and their output untouched.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { BufferGeometry, Float32BufferAttribute, Vector3, MathUtils, DoubleSide, Ray } from "three";
import { MeshBVH } from "three-mesh-bvh";

const pack = new URL("../public/sect/full/", import.meta.url);
const source = new URL("../../blender/xianxia-sect/out/craft/", import.meta.url);
const output = new URL("../escarpments/", source);
const { areas } = JSON.parse(readFileSync(new URL("meta.json", pack)));
const { frames } = JSON.parse(readFileSync(new URL("camera.json", pack)));
const bridges = JSON.parse(readFileSync(new URL("../src/lib/sect/bridge-paths.json", import.meta.url)));
const tau = 2 * Math.PI;
const { lerp, smoothstep, seededRandom: random, clamp } = MathUtils;
const { abs, min, max, cos, sin, floor } = Math;
const rand = (a, b) => lerp(a, b, random());
const vec = (...args) => new Vector3(...args);
const up = vec(0, 1, 0);
const radial = a => vec(cos(a), 0, sin(a));

function terrain(id) {
  const raw = readFileSync(new URL(id + ".ref", source));
  const n = raw.readUInt32LE(0), m = raw.readUInt32LE(4);
  const p = new Float32Array(raw.buffer, raw.byteOffset + 8, n * 3);
  const ix = new Uint32Array(raw.buffer, raw.byteOffset + 8 + 12 * n, m * 3);
  const type = new Uint8Array(raw.buffer, raw.byteOffset + 8 + 12 * (n + m), m);
  // The Blender reference is Z up. Return to the web camera's Y up.
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 2];
    p[i + 2] = -p[i + 1];
    p[i + 1] = y;
  }
  const rock = [];
  for (let j = 0; j < m; j++) if (type[j] === 1) rock.push(ix[j*3], ix[j*3+1], ix[j*3+2]);
  return surface(p, rock);
}

function surface(p, ix) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setIndex(ix.slice());
  return new MeshBVH(g);
}

function field() {
  const map = Float32Array.from({ length: 65536 }, () => rand(-1, 1));
  return (x, y) => {
    const a = floor(x), b = floor(y);
    const s = smoothstep(x-a, 0, 1), t = smoothstep(y-b, 0, 1);
    const v = (i, j) => map[(i & 255) + ((j & 255) << 8)];
    return lerp(lerp(v(a,b), v(a+1,b), s), lerp(v(a,b+1), v(a+1,b+1), s), t);
  };
}

/** Each course has its own ledge depth. The vertical joints pass through
 * several courses. The cap returns under the turf behind the parapet. */
function scarp(set, rock, safety) {
  const { centre, radius, id, noise, add, quad } = set;
  const close = ["gate", "mirror", "mission"].includes(id);
  const spire = id === "summit", floating = id === "arena";
  const n = close ? 444 : 284;
  const cuts = [0, .03, .07, .08, .1, .155, .18, .2, .21, .28, .37, .39, .41,
    .45, .56, .64, .66, .69, .74, .85, .96, 1];
  const stride = cuts.length;
  const oldEdge = radius + (spire ? -1 : floating ? 0 : 9.5);
  const columns = [];
  for (let i = 0; i < n; i++) {
    const a = (i+rand(-.22,.22))*tau/n;
    const d = radial(a), along = radial(a+Math.PI/2);
    const f = (size, offset) => noise(d.x*size, d.z*size + offset);
    const mass = f(3,12), shelf = f(7,3), fault = f(17,45);
    const split = smoothstep(abs(f(24,60)), .005, .34);
    const reach = 3.8 + 4.3*mass + 2.8*shelf + 3.1*fault + 3.4*split;
    const skew = f(7,1) * 4.6;
    const rim = centre.clone().addScaledVector(d, oldEdge);
    const clear = safety(rim);
    const exposed = smoothstep(clear, 1.6, 6.5);
    const above = smoothstep(.7*mass + .48*f(8,76) + .26*fault + .19*f(31,12), -.64, .88);
    // Leave the view out over the valley open behind the mirror and pagoda.
    const shoulder = id==="mirror" ? .35+.65*smoothstep(d.z,.1,.65)
      : id==="library" || spire ? .44 : .88;
    const rise = (above*above*5.7 + f(19,1)*.53) * shoulder - .83;
    const front = id==="mirror" ? smoothstep(d.z,-.4,.18)*smoothstep(clear,3.8,11) : 0;
    const height = lerp(-2.33, rise, exposed) + front*(1.65*shelf + .87*f(12,65));
    const ray = new Ray(centre.clone().addScaledVector(d, oldEdge+9), d.clone().negate());
    ray.origin.y -= 1.2;
    const r = oldEdge + clamp(9 - (rock.raycastFirst(ray, DoubleSide, .1, 15)?.distance ?? 9), -2.7, 3);
    const h = floating ? 22 : (spire ? 30 : 48) + 8*mass + 5*f(6,38);
    const moss = f(11,91) + .48*shelf + .62*(1-split);
    const mineral = .92 + .18*f(8,24) + .11*shelf + .13*fault;
    for (let j = 0; j < stride; j++) {
      const t = cuts[j];
      const bank = j <= 3;
      const overhang = j === 7 || j === 11 || j === 16;
      const seam = j === 8 || j === 12 || j === 17;
      const weather = f(44, 11 + 14*t);
      // Vary the dip along the face; never let the strata follow the crest.
      const depth = h * max(0, t-.078) / .922 - height * (1-smoothstep(t, .08, .53))
        + (bank ? 0 : .79*weather + 1.45*shelf + .12*rand(-1,1));
      const dip = f(5, 73+t*8);
      let offset = reach + weather*1.34 + .89*f(31, 28+t*6) + 1.59*f(8, 37+t*6);
      // The first approach sees almost 40 m down the rock. Slip the
      // upper beds along two oblique faults, exposing recessed benches
      // under the overhangs. The joints end at different depths.
      if (front) {
        const fracture = t+.14*f(4,61)+.06*f(9,23);
        const slip = smoothstep(fracture,.08,.17) - smoothstep(fracture,.27,.33);
        const spur = smoothstep(fracture,.39,.44) - smoothstep(fracture,.57,.64);
        offset += front * (slip*(3.5+3.8*mass) + spur*(4.8-2.7*shelf)
          + 4.1*f(6,18+5*t) + 2.3*f(18,90+10*t)
          - .86*(3.1*fault+3.4*(split-.74))*smoothstep(t,.1,.32));
      }
      offset += (overhang ? .55 : seam ? -1.26 : 0) * (.69+dip) + rand(-.32,.32);
      const bury = 1-smoothstep(t, .62, 1);
      let width = lerp(-11, offset, bury) * (.16 + .84*exposed) - (1-exposed)*4.2;
      if (j <= 2) width = [-5.7, min(.4,width*.18), width*.79][j];
      const fall = j === 0 ? 2.1 : j === 1 ? -height*.6+.42 : depth;
      const slope = floating ? -.83 : .314;
      const slip = front*(6.5*sin(3*a+.45)*smoothstep(t,.07,.6) + 2.9*sin(4*a-9*t));
      const pos = centre.clone().addScaledVector(d, r + width + max(0,fall)*slope)
        .addScaledVector(along, skew*t + slip);
      pos.y -= fall;
      const verdure = smoothstep(moss + .69*weather + (bank ? .98 : .16) - t*.89, .06, .98);
      const brightness = mineral * (.62 + split*.32 + .23*weather + rand(-.055,.055)) * (seam ? .67 : 1);
      add(pos, vec(.315,.258,.213).lerp(vec(.086,.135,.037),verdure).multiplyScalar(brightness));
      if (j === 2) columns.push({ pos, d, along, clear, mass, shelf, moss });
      // The gate stair cuts into the cliff, considerably below the terrain
      // envelope. Leave its entire approach open and bury both cut edges.
      if (j && !(id === "gate" && d.z > 0 && abs(d.x) < .30)) {
        const u = i*stride+j, v = ((i+1)%n)*stride+j;
        quad(u-1,v-1,v,u);
      }
    }
  }
  return columns;
}

// Angular, chipped blocks rather than pointed fins. A break in one face is
// propagated along the whole block. Cap and base close into the parent rock.
function block(set, base, dir, w, depth, height, c, scale = 1) {
  const { add, quad, tri } = set;
  const side = vec().crossVectors(dir, up);
  const profile = scale < .45 ? [[0,.63],[.19,1],[.79,.96],[1,.61]]
    : [[0,.62],[.09,1],[.35,.98],[.52,1.01],[.56,.88],[.59,.96],[.91,.93],[1,.67]];
  const corners = [[-.69,-1],[.77,-1],[1,-.62],[1,.79],[.71,1],[-.86,1],[-1,.51],[-1,-.72]]
    .map(([x,y])=>[x*rand(.8,1.1),y*rand(.81,1.08),rand(-.061,.061),rand(.8,1.14)]);
  const slant = rand(-.2,.17), lean = rand(-.24,.16), rake = rand(-.16,.16);
  const top = add(base.clone(), c.clone());
  let prev;
  for(const [t,size] of profile) {
    const ring = corners.map(([x,y,z,b])=>{
      const p = base.clone().addScaledVector(dir, depth*(y*size + t*slant + rand(-.05,.05)))
        .addScaledVector(side,w*(x*size + t*lean + rand(-.06,.06)));
      p.y -= height*(t + z + x*rake + rand(-.014,.014));
      return add(p,c.clone().multiplyScalar(b*(size===.88 ? .61 : 1)*rand(.89,1.09)));
    });
    ring.forEach((u,k)=>{
      const j=(k+1)%ring.length;
      if (prev) quad(prev[j],prev[k],u,ring[j]);
      else tri(top,u,ring[j]);
    });
    prev = ring;
  }
  for(let k=1;k+1<prev.length;k++) tri(prev[0],prev[k+1],prev[k]);
}

// The axes below follow the actual branch so limbs of a leaning pine
// taper along their length instead of reducing to a flat strip.
function bough(set, path, radii, sides = 4) {
  let x, prev;
  for(let j=0;j<path.length;j++) {
    const dir = path[min(j+1,path.length-1)].clone().sub(path[max(0,j-1)]).normalize();
    if (!x) x = abs(dir.x)<.8 ? vec(1,0,0) : vec(0,0,1);
    const y = vec().crossVectors(dir,x).normalize();
    x = vec().crossVectors(y,dir);
    const ring = Array.from({length:sides},(_,k)=>{
      const a = tau*k/sides + j*.13;
      const p = path[j].clone().addScaledVector(x,cos(a)*radii[j]).addScaledVector(y,sin(a)*radii[j]);
      return set.add(p, vec(.153,.087,.049).multiplyScalar(rand(.73,1.32)));
    });
    if (prev) ring.forEach((u,k)=>{
      const i=(k+1)%sides;
      set.quad(prev[k],prev[i],ring[i],u);
    });
    prev=ring;
  }
}

function spray(set, start, a, length, colour) {
  const dir = radial(a), side = radial(a+Math.PI/2);
  const base = set.add(start,colour.clone().multiplyScalar(.69));
  const at = (x,y,z) => start.clone().addScaledVector(dir,x*length)
    .addScaledVector(side,y*length).addScaledVector(up,z*length);
  const crest = set.add(at(.58,0,rand(.24,.39)),colour.clone().multiplyScalar(1.29));
  const tip = set.add(at(1,rand(-.12,.12),rand(-.03,.19)),colour.clone());
  const left = set.add(at(.54,.36,rand(-.11,.24)),colour.clone());
  const right = set.add(at(.59,-.38,rand(-.15,.29)),colour.clone());
  set.quad(base,left,crest,right);
  set.quad(left,tip,right,crest);
  set.quad(base,right,tip,left);
}

function tuft(set, anchor, size, count, colour) {
  for(let j=0;j<count;j++) spray(set,anchor,j*2.39996+rand(-.42,.42),rand(.6,1.21)*size,
    colour.clone().multiplyScalar(rand(.69,1.44)));
}

function pine(set, root, d, side, h) {
  const sign=random()<.5 ? 1 : -1;
  const drift=rand(-.45,.44);
  const point=(x,y,z)=>root.clone().addScaledVector(d,x*h).addScaledVector(side,(z*sign+y*drift)*h).addScaledVector(up,y*h);
  const stem = [[-.12,-.15,0],[.1,.05,.016],[.22,.19,.07],[.32,.37,.03],
    [.31,.52,-.03],[.36,.63,.018],[.33,.81,.09],[.39,.98,.06]].map(p=>point(...p));
  bough(set,stem,[.067,.047,.036,.033,.026,.018,.012,.004].map(r=>r*h),6);
  for(let j=0;j<3;j++) {
    const delta = (j-1)*.17;
    bough(set,[stem[1],point(.11,-.01,delta*.42),point(.18,-.09,delta),point(.16,-.15,delta*1.1),point(.02,-.28,delta*.86)],
      [.024,.019,.014,.009,.004].map(r=>r*h));
  }
  for(let j=3;j<8;j++) {
    const axis = side.clone().multiplyScalar(sign*(j%2 ? 1 : -1)).addScaledVector(d,rand(-.42,1)).normalize();
    const reach=h*rand(.84,1.14)*(j===7 ? .14 : .51-.04*j);
    const at=(out,across,z)=>stem[j].clone().addScaledVector(axis,reach*out).addScaledVector(d,h*across).addScaledVector(up,h*z);
    const elbow = at(.52,.023,rand(-.035,.04)), tip=at(1,0,rand(.037,.119));
    bough(set,[stem[j],elbow,tip],[.015*h,.011*h,.004*h]);
    for(const [anchor,k] of [[tip,1],[at(.68,.132,.112),.77],[at(.6,-.084,.069),.83]]) {
      if (anchor!==tip) bough(set,[elbow,anchor],[.009*h,.003*h],3);
      const green=vec(.084,.169,.066).multiplyScalar(rand(.77,1.31));
      tuft(set,anchor,k*h*rand(.13,.192),8,green);
      for(let t=0;t<3;t++) {
        const a = rand(0,tau);
        const bud = anchor.clone().addScaledVector(radial(a),k*h*.104).addScaledVector(up,rand(.016,.063)*h);
        bough(set,[anchor,bud],[.006*h,.002*h],3);
        tuft(set,bud,k*h*.104,3,green);
      }
    }
  }
}

/** Track both parapets and the flight. Use distance to each short segment
 * so sparse camera samples leave the same clearance as densely sampled ones. */
function clearance({ centre, radius, id }) {
  const paths = [frames.map(frame=>frame.p), ...Object.values(bridges)
    .flatMap(b=>b.paths.map(path=>path.map(([x,y,z])=>[x*.01,y,z*.01])))];
  const segments=[];
  for(const path of paths) for(let i=1;i<path.length;i++) {
    const [x,,z]=path[i-1], dx=path[i][0]-x, dz=path[i][2]-z;
    const l=dx*dx+dz*dz;
    if(Math.hypot(x-centre.x,z-centre.z)>radius+50+Math.sqrt(l)) continue;
    if(l>1e-5) segments.push({x,z,dx,dz,l});
  }
  return p=>{
    let dist = 1000;
    if (id === "gate" && p.z>0) dist=min(dist,max(0,abs(p.x)-11));
    for(const {x,z,dx,dz,l} of segments) {
      const t=clamp(((p.x-x)*dx+(p.z-z)*dz)/l,0,1);
      dist=min(dist,Math.hypot(p.x-x-t*dx,p.z-z-t*dz));
    }
    return dist;
  };
}

function rim(set, columns, safe) {
  const { id, centre, radius } = set;
  const foreground = ["mirror","gate","mission"].includes(id);
  const apron = id === "summit";
  const face = surface(set.points,set.index);
  const strata = vec(.245,.202,.153);
  let last = -100, trees = 0;
  const step = foreground ? 5 : 6;
  for(let i=0;i<columns.length;i+=step) {
    const { pos, d, along, clear, shelf, moss } = columns[i];
    if(clear<5 || safe(pos)<6) continue;
    const wet = random()<.53+.42*moss;
    const w = rand(.92,3.76);
    if(random()<.78 && safe(pos)>w+3) {
      const high = rand(.06,1.12);
      const cap = pos.clone().addScaledVector(up,high);
      block(set,cap,d,w,w*rand(.66,1.07),high+rand(1.6,5.4),
        strata.clone().lerp(vec(.086,.111,.041),wet?.76:.15));
      // Chip field from the same ledge. Keep each fragment embedded.
      const size = w*rand(.15,.34);
      block(set,cap.clone().addScaledVector(d,w*.32).addScaledVector(up,size*.37),
        along,size,size*rand(.41,1.23),size*.93,strata,.3);
    }
    // Outliers lower down interrupt the straight edge at the skyline, with
    // exposed bedding visible between them. Anchor each on the new surface.
    if(random()<.45 && !apron && !(id==="mirror" && d.z>-.21)) {
      const y=rand(2.3,24);
      const ray=new Ray(centre.clone().addScaledVector(d,radius+52).addScaledVector(up,-y),d.clone().negate());
      const hit=face.raycastFirst(ray,DoubleSide,.01,65);
      if(hit && safe(hit.point)>9) {
        const scale=rand(2.21,5.92);
        const terrace=hit.point.clone().addScaledVector(d,rand(-.16,.12)*scale);
        block(set,terrace,d,scale*rand(.54,1.11),scale,rand(9,22),strata.clone().multiplyScalar(rand(.51,1.13)));
        if(wet) tuft(set,terrace,scale*.71,10,vec(.082,.127,.044));
      }
    }
    if(wet) {
      const green = vec(.086,.148,.049);
      tuft(set,pos,rand(1.36,3.27),10,green);
      for(let j=0;j<3;j++) {
        const anchor = columns[(i+j+1)%columns.length].pos;
        if(anchor.distanceTo(pos)>4) continue;
        tuft(set,anchor,rand(.91,2.18),5,green);
      }
    }
    if (i-last < columns.length*.068 || safe(pos)<13 || clear<12) continue;
    if (trees >= (foreground ? 8 : 5) || random()>.54+.23*shelf) continue;
    // Keep an open view down the approach to the ring, hall and gates.
    const h = rand(5.2,9.7) * (apron ? .62 : 1);
    pine(set,pos,d,along,h);
    last=i;
    trees++;
  }
}

// The small outcrop carrying the summit bird is independent of the main
// terrace. Its local radius and height were surveyed in summit.ref.
function perch(set) {
  const origin=vec(-5.95,327.55,-1456.15);
  for(let j=0;j<28;j++) {
    const a=tau*j/28;
    const dir=radial(a);
    const rise=rand(.51,2.15)+.32*cos(3*a);
    const size=rand(.42,1.09);
    const p=origin.clone().addScaledVector(dir,rand(2.15,2.84)).addScaledVector(up,-rise);
    block(set,p,dir,size*.77,size,rand(4.1,13.8),vec(.38,.33,.27));
    if (random()<.59) tuft(set,p,size*.68,10,vec(.071,.166,.054));
  }
}

// Lichen on exposed tops and thin hanging growth below the wetter joints.
// The two strands lean in different directions but share a rooted junction.
function hanging(set, root, outward, scale) {
  const side=vec().crossVectors(outward,up);
  for (let i=-1;i<=1;i+=2) {
    let p=root;
    const length=rand(1.2,3.7)*scale;
    for(let j=1;j<=6;j++) {
      const v=j/6;
      const q=root.clone().addScaledVector(up,-v*length)
        .addScaledVector(side,scale*(i*.27*v+rand(-.09,.09)))
        .addScaledVector(outward,scale*(.22-.14*cos(3*v)));
      const green=vec(.07,.127,.037).multiplyScalar(rand(.74,1.31));
      const w=scale*(.19-.15*v);
      set.quad(set.add(p.clone().addScaledVector(side,w),green),set.add(q.clone().addScaledVector(side,w),green),
        set.add(q.clone().addScaledVector(side,-w),green),set.add(p.clone().addScaledVector(side,-w),green));
      for(const sign of [-1,1]) {
        const leaf=q.clone().addScaledVector(side,sign*rand(1.1,3.6)*w)
          .addScaledVector(up,-rand(.04,.31)*scale).addScaledVector(outward,.24*scale);
        set.tri(set.add(p,green),set.add(leaf,green.clone().multiplyScalar(1.21)),set.add(q,green));
      }
      p=q;
    }
  }
}

function cover(set, safe) {
  const {id, centre,radius}=set;
  if (id==="summit" || id==="arena") return;
  const shell=surface(set.points,set.index);
  const close=id==="mirror" || id==="mission";
  for(let j=0;j<(close ? 52 : 25);j++) {
    const a=tau*(j*.381966+.03);
    const d=radial(a);
    const y=rand(2,23);
    const ray=new Ray(centre.clone().addScaledVector(d,radius+52).addScaledVector(up,-y),d.clone().negate());
    const p=shell.raycastFirst(ray,DoubleSide,.01,50)?.point;
    if (!p || safe(p)<3) continue;
    const size=rand(.52,1.47);
    if(random()<.76) hanging(set,p,d,size);
    tuft(set,p,size*1.12,6,vec(.079,.152,.038));
  }
}

// Broken sandstone beds seen from the first pavilion. The cut on the
// seaward side is shallow and raked. Plunge the back into the older
// slope and narrow the foot, so that the gaps read as undercuts.
function ledge(set, p, d, w, depth, h, dip, lean, colour) {
  const side=vec().crossVectors(d,up);
  const fracture=rand(-.58,.54), slope=rand(-.21,.35);
  const shape=[[-.75,-1],[.61,-1],[1,-.26],[.89,.49],[.47,.91],
    [fracture*.49,.86],[-.43,1],[-1,.6],[-.91,-.23]];
  const corners=shape.map(([x,y])=>[x*rand(.81,1.14),y*rand(.83,1.11),
    rand(-.08,.08),rand(.74,1.11)]);
  const root=set.add(p,colour);
  const cut=rand(.26,.62);
  const sections=[[0,.63], [rand(.07,.17),.95], [cut,1.03], [cut+.085,.88],
    [.84,.97], [1,.55]];
  let last;
  for(const [v,scale] of sections) {
    const ring=corners.map(([x,z,chip,tint])=>{
      const dx=scale*x+rand(-.063,.065);
      const dz=scale*z+rand(-.081,.081);
      const pos=p.clone().addScaledVector(side,w*dx+h*lean*v)
        .addScaledVector(d,depth*(dz-v*v*.54)+h*.16*v);
      pos.y+=dx*dip*w - dz*slope*depth - h*(v+chip+rand(-.021,.021));
      return set.add(pos,colour.clone().multiplyScalar(tint*rand(.87,1.12)*(scale===.88?.62:1)));
    });
    ring.forEach((u,k)=>{
      const j=(k+1)%ring.length;
      if(last) set.quad(last[j],last[k],u,ring[j]);
      else set.tri(root,u,ring[j]);
    });
    last=ring;
  }
  for(let k=1;k+1<last.length;k++) set.tri(last[0],last[k+1],last[k]);
}

// Work in polar survey coordinates about the pond. The broad projecting
// shoulders alternate with short shelves where a resistant bed has been
// exposed by erosion. Small broken neighbours share its pitch and rake.
function firstApproach(set, safe) {
  const face=surface(set.points,set.index);
  // azimuth, height relative to terrace, breadth, relief, fall, dip, shear
  const beds=[
    [137,-12,8,6,16,.27,.25], [122,-3,8,5,11,-.32,.12],
    [116,-18,10,7,14,-.22,-.34], [110,2,7,6,14,.31,-.23],
    [105,-9,9,5,7,.34,-.21], [102,-25,7,7,13,-.28,.32],
    [97,-14,6,8,17,.57,.27], [93,1,8,6,7,-.17,.18],
    [87,-7,7,6,12,-.39,.35], [84,-21,9,6,8,-.32,-.29],
    [79,1,4,4,9,.57,.22], [78,-16,4,6,14,.29,.13],
    [51,-6,4,5,10,.44,-.18], [46,-18,7,5,14,-.46,-.25],
    [39,-5,8,6,9,.24,.26], [32,-15,9,5,10,.37,-.31],
    [29,1,6,5,9,-.43,-.22], [22,-22,9,7,16,-.16,.3],
    [12,-4,7,7,19,-.42,.33], [5,-18,6,5,7,.52,.15],
    [-6,-8,6,6,9,-.24,-.27], [-10,-22,8,7,18,.44,-.29],
  ];
  for(const [degrees,y,w,depth,h,dip,lean] of beds) {
    const a=degrees*Math.PI/180, d=radial(a), side=radial(a+Math.PI/2);
    const ray=new Ray(set.centre.clone().addScaledVector(d,99)
      .addScaledVector(up,min(y-1,-3)),d.clone().negate());
    const hit=face.raycastFirst(ray,DoubleSide,.01,57);
    if(!hit || safe(hit.point)<w+1.75) continue;
    const p=hit.point.setY(set.centre.y+y);
    const warm=vec(.295,.242,.195).multiplyScalar(rand(.79,1.08));
    ledge(set,p,d,w,depth,h,dip,lean,warm);
    const count=floor(rand(3,7));
    for(let j=0;j<count;j++) {
      const shift=rand(-.79,.81), fall=rand(.07,.82);
      const shard=p.clone().addScaledVector(side,w*shift+h*lean*fall)
        .addScaledVector(d,depth*rand(.42,.91));
      shard.y+=w*shift*dip-h*fall;
      const size=rand(.14,.54);
      if(safe(shard)<w*size+2.65) continue;
      ledge(set,shard,radial(a+rand(-.49,.51)),w*size,depth*rand(.21,.63),
        h*rand(.19,.67),dip+rand(-.19,.17),lean,warm.clone().multiplyScalar(rand(.66,1.05)));
      if(random()<.42) {
        tuft(set,shard,size*w*.75,10,vec(.093,.173,.061));
        hanging(set,shard,d,rand(.67,1.56));
      }
    }
  }
}

// The first bridge looks almost horizontally along the rim. Root clusters
// on the outermost visible facet instead of burying them inside the cap.
function mirrorGroves(set, safe) {
  const { centre, noise } = set;
  const shell=surface(set.points,set.index);
  const green=vec(.105,.235,.043);
  const outside=(d,y)=>{
    const ray=new Ray(centre.clone().addScaledVector(d,95).addScaledVector(up,y),d.clone().negate());
    return shell.raycastFirst(ray,DoubleSide,.01,50)?.point;
  };
  for(const [degrees,y,h] of [[33,0,10.5],[109,1,7],[14,0,6.3],
    [105,-7,5.9],[113,-2,5.3],[91,-9,8.5],[83,-17,5.4],[43,-3,6.3],[25,-9,7.7]]) {
    const a=degrees*Math.PI/180, d=radial(a);
    const p=outside(d,y) ?? outside(d,-2);
    if(p && safe(p)>8) pine(set,p,d,radial(a+Math.PI/2),h);
  }
  for(let j=0;j<64;j++) {
    const a=rand(-.06,2.31);
    const t=noise(9*cos(a)+9,9*sin(a));
    const top= j%3 ? rand(-1.8,1.94) : rand(-16,-3);
    const count=2+floor(3.2*abs(t));
    for(let k=0;k<count;k++) {
      const d=radial(a+.016*k);
      const p=outside(d,top - k*rand(.15,1.17)) ?? outside(d,-1.36);
      if(!p || safe(p)<4.6) continue;
      const size=rand(.86,2.1)*(1+.47*t);
      const bud=p.clone().addScaledVector(d,size*.36).addScaledVector(up,rand(-.11,.49)*size);
      const c=green.clone().multiplyScalar(rand(.66,1.42));
      bough(set,[p,bud],[.12*size,.06*size],3);
      tuft(set,bud,size,9,c);
      if(!k) {
        tuft(set,bud.clone().addScaledVector(up,.29*size),size*.63,7,c);
        hanging(set,bud,d,size*.91);
      }
    }
  }
}

// Overhanging seams on the back wall. Restrict these to the flanks of
// the cave, clear of the inscription, portal, feeding notch and cascade.
function grotto(set, rock) {
  const joints = [
    [166,269,9,2], [169,281,4,1.4], [172,262,6,1.4],
    [186,289,5,1.6], [189,276,3,.87], [199,282,6,1.17],
    [204,274,3,1.2], [205,287,6,1.3],
    [220,283,7,1.6], [221,267,4,1.31], [222,273,5,.74],
  ];
  for(const [x,y,height,size] of joints) {
    const right=x>218;
    const dir=right ? vec(-.98,0,.2).normalize() : vec(0,0,1);
    for(let i=-2;i<=2;i++) {
      const shift=i*size*.54;
      const p=right ? vec(214,y,-1334+shift) : vec(x+shift,y,-1346);
      p.y+=rand(-.7,.68)*size;
      const contact=rock.raycastFirst(new Ray(p,dir.clone().negate()),DoubleSide,.1,40);
      if(!contact) continue;
      const ledge=contact.point;
      const b=size*rand(.36,.85);
      // Tuck the long broken faces into the wall, tapering back into the
      // older geometry. Expose a much shallower surface than the ledge width.
      const inset=ledge.clone().addScaledVector(dir,-.62*b);
      block(set,inset,dir,b*1.28,b*rand(.76,1.34),height*rand(.65,1.6),vec(.36,.301,.24));
      const lip=ledge.clone().addScaledVector(dir,b*.18);
      if(random()<.67) {
        tuft(set,ledge,size*rand(.61,1.34),7,vec(.107,.207,.052));
        hanging(set,lip,dir,rand(.38,.96));
      }
    }
  }
}

// Diffuse dome visibility and key visibility are traced from the same
// offset surface. A short-range weighted occlusion term preserves light
// from nearby ledges. Encode the result in the existing linear colour stream.
function light(set, terrain) {
  const { points,index,colour,id } = set;
  const shell=surface(points,index);
  shell.geometry.computeVertexNormals();
  const normals=shell.geometry.attributes.normal;
  const twilight=id==="abode", moon=id==="summit";
  const key=(moon ? vec(.466,.41,-.79) : vec(-.94,twilight?.48:.145,.32)).normalize();
  const broad=(moon ? vec(.43,.83,-.45) : vec(-.79,.48,.22)).normalize();
  const ray=new Ray(), normal=vec();
  const visible = (d, range) => {
    ray.direction.copy(d);
    return !shell.raycastFirst(ray,DoubleSide,.004,range) && !terrain.raycastFirst(ray,DoubleSide,.004,range);
  };
  const dome=Array.from({length:24},(_,i)=>{
    const y=(i+.5)/12-1;
    return radial(2.399963*i).multiplyScalar(Math.sqrt(1-y*y)).setY(y);
  });
  for(let i=0;i<points.length;i+=3) {
    normal.fromBufferAttribute(normals,i/3);
    ray.origin.fromArray(points,i).addScaledVector(normal,.05);
    let ambient=0, total=0;
    for(const d of dome) {
      const w=normal.dot(d);
      if(w<=0) continue;
      total+=w;
      if(visible(d,14)) ambient += w*(.65+.35*d.y);
    }
    const ao=ambient/max(.01,total);
    const lamp=(d,range)=>normal.dot(d)<=0 || !visible(d,range) ? 0 : normal.dot(d);
    const rim=lamp(key,135), fill=lamp(broad,60);
    // The runtime sandstone grade applies blue to the summit but leaves
    // the twilight bake as supplied. Do not multiply either colour twice.
    const rgb=i>=set.caveStart ? [.177+.27*ao+.49*rim,.186+.28*ao+.48*rim,.23+.38*ao+.56*rim]
      : moon ? [.133+.39*ao+1.9*rim+.33*fill,.133+.43*ao+1.86*rim+.34*fill,.11+.34*ao+1.01*rim+.25*fill]
      : twilight ? [.048+.156*ao+.39*rim,.071+.237*ao+.48*rim,.151+.39*ao+.61*rim]
      : [.051+.35*ao+1.21*rim+.43*fill,.062+.42*ao+.79*rim+.36*fill,.072+.54*ao+.49*rim+.32*fill];
    for(let k=0;k<3;k++) colour[i+k]*=rgb[k];
    const scale=1.16/(1+.6*max(...colour.slice(i,i+3)));
    for(let k=0;k<3;k++) colour[i+k]*=scale;
  }
}

function build({ id, anchor, footprint }) {
  const start=performance.now();
  MathUtils.seededRandom(301+anchor[1]);
  const points=[], colour=[], index=[];
  const set={
    id, centre:vec(...anchor), radius:footprint, noise:field(), points, colour, index,
    add(p,c) { points.push(...p); colour.push(...c); return points.length/3-1; },
    tri(a,b,c) { index.push(a,b,c); },
    quad(a,b,c,d) { index.push(a,b,c,a,c,d); },
  };
  const rock=terrain(id);
  const safe=clearance(set);
  const columns=scarp(set,rock,safe);
  if(id==="mirror") firstApproach(set,safe);
  rim(set,columns,safe);
  if(id==="summit") perch(set);
  cover(set,safe);
  if(id==="mirror") mirrorGroves(set,safe);
  set.caveStart=points.length;
  if(id==="abode") grotto(set,rock);
  light(set,rock);
  if(!points.every(Number.isFinite) || !colour.every(Number.isFinite) || !index.every(i=>i<points.length/3))
    throw Error("Invalid escarpment geometry for " + id);
  const file = Buffer.alloc(8+points.length*8+index.length*4);
  file.writeUInt32LE(points.length/3);
  file.writeUInt32LE(index.length/3,4);
  new Float32Array(file.buffer,8,points.length).set(points);
  new Float32Array(file.buffer,8+points.length*4,colour.length).set(colour);
  new Uint32Array(file.buffer,8+points.length*8,index.length).set(index);
  writeFileSync(new URL(id+".rock.bin",output),file);
  console.log(id,points.length/3,"vertices,",index.length/3,"triangles,", Math.round(performance.now()-start),"ms");
}

mkdirSync(output,{recursive:true});
const ids=process.argv.slice(2);
for(const id of ids.length?ids:areas.map(a=>a.id)) {
  const area=areas.find(a=>a.id===id);
  if(!area) throw Error("Unknown area "+id);
  build(area);
}
