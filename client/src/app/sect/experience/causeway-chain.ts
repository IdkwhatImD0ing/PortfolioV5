import {
  BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, Vector3,
  type Object3D,
} from "three";
import paths from "@/lib/sect/bridge-paths.json";
import { GAIN, StairBuilder, type Tint } from "@/lib/sect/causeway-stairs";
import { finishScan } from "./finish-maps";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";

// Measured on world._chain_bridge, the slatted crossing from Forge to Arena.
// Local u is across the planks, q goes up the slope, h rises from the apron.
// Together (u,q,h) form a right-handed system.
type Point = readonly [number, number, number];
const s = Math.SQRT1_2;
const foot = { x: 115 - 54*s, y: 95, z: -335 - 54*s, nx: s, nz: -s };
const span = 150 * Math.SQRT2 - 99;
const rise = 23.7, boards = 323, bays = 44;
const linkCount = bays * 4;
const iron: Tint = [.085, .086, .089];
const chain: Tint = [.119, .114, .102];
const brass: Tint = [.354, .189, .061];
const cord: Tint = [.193, .128, .074];
const cypress: Tint = [.228, .122, .062];
const plank: Tint = [.332, .223, .135];
const red: Tint = [.287, .047, .021];
const stone: Tint = [.286, .254, .217];
const KIND = { iron: 0, wood: 1, tread: 2, stone: 3, silk: 4 };

function deck(q: number) {
  const t = Math.max(0, Math.min(1, (q - 4) / (span - 8)));
  return rise * t - 22 * t * (1 - t);
}

// The chain follows a continuous tension curve, independent of the
// level landings and the stepped walk. Leave room for eyes above the rail.
function crown(t: number) {
  return 3.15 + (rise + .69) * t - 27.24 * t * (1 - t);
}

function light(u: number, q: number, h: number) {
  return .45 + .25*h + .74*Math.max(0, -.887*u + .445*q + .123*h)
    + .29*Math.max(0, -.746*u + .485*q + .454*h);
}

function put(b: StairBuilder, u: number, q: number, h: number, tint: Tint, gain: number) {
  // Sky and sun are open along the span except beneath the two gates.
  const cover = Math.max(0, Math.min(.53, (q-span+3)*.171, 1.09-.13*(h-rise)));
  const apron = Math.max(0,.74-Math.abs(q-.6)) * Math.max(0,1.6-h);
  b.vertex(foot, u, h, -q, tint, gain * (1 - cover - .17*apron), u, q, h);
}

/** Round stock, timbers and the stepped stone shoes share a section cutter. */
function rod(
  b: StairBuilder, a: Point, z: Point, r: number, tint: Tint,
  sides = 6, end = r, gain = 1, close = true,
) {
  const x = z[0] - a[0], y = z[1] - a[1], h = z[2] - a[2];
  const d = Math.sqrt(x*x + y*y + h*h), l = Math.sqrt(x*x + y*y);
  const px = l ? y/l : 1, py = l ? -x/l : 0;
  const qx = py * h/d, qy = -px * h/d, qz = (px*y - py*x)/d;
  b.kind = tint === stone ? KIND.stone : tint === cypress || tint === red ? KIND.wood :
    tint === cord ? KIND.silk : KIND.iron;
  const i = b.count;
  const m = sides === 4 ? Math.SQRT2 : 1;
  for (let j = 0; j < 2; j++) {
    const [u, q, v] = j ? z : a;
    const radius = m * (j ? end : r);
    for (let k = 0; k < sides; k++) {
      const angle = (k + .5) * 2*Math.PI / sides;
      const c = Math.cos(angle), s = Math.sin(angle);
      const nx = c*px + s*qx, ny = c*py + s*qy, nz = s*qz;
      const side = light(nx, ny, nz);
      const foot = h > .6 && !j ? .83 : 1;
      put(b, u + nx * radius, q + ny * radius, v + nz * radius, tint, side * gain * foot);
    }
  }
  b.join(i, sides, true);
  if (!close) return;
  for (let j = 1; j < sides - 1; j++) {
    b.triangle(i, i+j, i+j+1);
    b.triangle(i+sides, i+sides+j+1, i+sides+j);
  }
}

/** Each forged eye is a racetrack with two semicircular ends. Rotate
 * neighbouring links by a quarter turn so the eyes interlock in space. */
function link(b: StairBuilder, u: number, k: number) {
  const a = .6 + (k+.5)*span/linkCount;
  const y = crown((k+.5)/linkCount);
  const dx = span/linkCount;
  const dz = crown((k+1)/linkCount) - crown(k/linkCount);
  const d = Math.sqrt(dx*dx + dz*dz), c = dx/d, s = dz/d;
  const twist = k*Math.PI*.5 + .17*Math.sin(k*2.91) + .19;
  const ct = Math.cos(twist), st = Math.sin(twist);
  const gain = .96 + .19*Math.sin(k*12.74) - .09*Math.cos(k*2.11);
  b.kind = KIND.iron;
  const start = b.count;
  for (let j = 0; j < 10; j++) {
    const angle = ((j % 5)-2)*Math.PI*.25 + (j >= 5 ? Math.PI : 0);
    const nx = Math.cos(angle), ny = Math.sin(angle);
    const v = (j < 5 ? 1 : -1)*(d*.5 - .09) + .161*nx;
    const w = .161*ny;
    const cx = u + w*ct, cy = a + v*c - w*s*st, cz = y + v*s + w*c*st;
    for (let t = 0; t < 4; t++) {
      const f = t === 0 ? 1 : t === 2 ? -1 : 0;
      const g = t === 1 ? 1 : t === 3 ? -1 : 0;
      const du = f*ny*ct + g*st;
      const dq = f*(nx*c - ny*s*st) + g*s*ct;
      const dh = f*(nx*s + ny*c*st) - g*c*ct;
      put(b, cx + .065*du, cy + .065*dq, cz + .065*dh, chain,
        gain * light(du,dq,dh) * (t === 2 ? .53 : 1));
    }
    if (j) b.join(b.count-8, 4, true);
  }
  for (let t = 0; t < 4; t++) {
    const a = start+t, z = start+(t+1)%4;
    b.triangle(a+36,a,z);
    b.triangle(a+36,z,z+36);
  }
}

function terminal(b: StairBuilder, side: number, top: boolean) {
  const u = 1.9 * side, q = .6 + (top ? span : 0);
  const y = top ? rise : 0, d = top ? 1 : -1;
  const seat = top ? 3.84 : 3.15;
  const collar = (h: number, t: number, r: number, col: Tint, size = r, n = 4) =>
    rod(b,[u,q,y+h],[u,q,y+h+t],r,col,n,size);
  // Cut stone shoes, the wrap of metal around the mortise, and a tapering
  // post over the old square core. A channelled drum takes the return leg.
  collar(-.51,.75,.719,stone,.68);
  collar(.24,.13,.705,stone,.59);
  collar(.37,.27,.529,iron,.49);
  collar(.54,.044,.54,brass);
  collar(.64,seat-.28,.419,red,.385);
  for (const h of [.7,1.065,seat-.395,seat+.226]) {
    collar(h,.141,.453,iron);
    if (b.detailed) collar(h+.036,.046,.468,brass);
  }
  collar(seat+.36,.129,.492,brass,.527);
  collar(seat+.489,.179,.572,iron,.58);
  collar(seat+.668,.113,.534,brass,.409);
  collar(seat+.781,.236,.429,iron,.233,8);
  collar(seat+1.017,.081,.246,brass,.19,8);
  collar(seat+1.098,.324,.156,iron,.001,8);
  rod(b,[u-.64,q,y+seat],[u+.64,q,y+seat],.256,iron,8);
  for (const sign of [-1,1]) {
    const a = u + .482*sign;
    rod(b,[a,q,y+seat],[a+.104*sign,q,y+seat],.321,brass,8);
    if (b.detailed) {
      rod(b,[a+.103*sign,q,y+seat],[a+.22*sign,q,y+seat],.146,brass,8,.086);
      for (const h of [.768,1.128,seat-.338,seat+.306]) {
        rod(b,[u+.45*sign,q,y+h],[u+.498*sign,q,y+h],.06,brass,6,.038);
      }
    }
  }
  const anchor = u + .58*side;
  rod(b,[u,q,y+seat],[anchor,q+d*2.6,y+.28],.136,iron,6);
  rod(b,[anchor,q+d*2.6,y-.16],[anchor,q+d*2.6,y+.34],.46,stone,4,.411);
  rod(b,[anchor,q+d*2.6,y+.34],[anchor,q+d*2.6,y+.47],.302,iron,4);
  if (!b.detailed) return;
  for (const sign of [-1,1]) {
    // Quarter-round escutcheons and short projecting bolts on both axes.
    const front = (x: number, z: number, h: number): Point => [u+x,q+z*sign,y+h];
    rod(b,front(0,.365,seat-.99),front(0,.448,seat-.99),.227,iron,10);
    rod(b,front(0,.448,seat-.99),front(0,.472,seat-.99),.192,brass,10,.174);
    rod(b,front(0,.472,seat-.99),front(0,.54,seat-.99),.136,iron,8,.061);
    for (const x of [-.292,.292]) {
      rod(b,front(x,.419,.758),front(x,.497,.758),.052,brass,5,.039);
      rod(b,front(x,.419,seat+.289),front(x,.497,seat+.289),.062,brass,5,.044);
      rod(b,front(x,.422,.13),front(x,.424,.3),.026,iron,4);
    }
    for (let k = 0; k < 8; k++) {
      const p = k*Math.PI*.25;
      const v = (r: number): Point => [u+(.468+r)*sign,q+.27*Math.cos(p),y+seat+.27*Math.sin(p)];
      rod(b,v(.097),v(.146),.025,iron,4,.016);
    }
  }
  rod(b,[u,q,y+seat-.81],[u,q+d*1.57,y+.16],.124,cypress,4);
  for (const k of [.14,.173,.206,.848,.881]) {
    const stay = (t: number): Point => [u+.58*side*t,q+d*2.6*t,y+seat+(.28-seat)*t];
    rod(b, stay(k), stay(k+.026), .17, brass, 6);
  }
}

function hanger(b: StairBuilder, side: number, k: number) {
  const u = side*1.9, t = k/bays;
  const q = .6 + span*t, h = deck(q);
  const top = crown(t);
  rod(b,[u,q,h-.393],[u,q,top],.052,iron,4,.056);
  for (const y of [h-.25,h+1.1,top]) {
    const col = k % 5 === 0 || k === 1 || k === bays-1 ? brass : k%3 ? cord : iron;
    rod(b,[u,q-.097,y],[u,q+.097,y],y === top ? .212 : .179,col,b.detailed ? 7 : 5);
  }
  if (!b.detailed) return;
  // Shallow sag in the loose hand line, the turn of the binding and
  // the pin that keeps the crossbeam on the lower cable.
  const a = q-span/bays, m = .5*(a+q);
  const p: Point = [u,m,deck(m)+.452];
  rod(b,[u,a,deck(a)+.566],p,.035,cord,4,.035,.89,false);
  rod(b,p,[u,q,h+.566],.035,cord,4,.035,.89,false);
  rod(b,[u,q,h+.46],[u,q,h+.658],.091,cord,6);
  rod(b,[u,q,h-.646],[u,q,h-.376],.096,iron,6,.082);
  if (!(k%4)) {
    for (const dh of [-.242,.136]) {
      rod(b,[u,q,h+1.1+dh],[u,q,h+1.2+dh],.093,red,6,.085);
    }
  }
}

function slat(b: StairBuilder, k: number) {
  const q = (k+.5)*span/boards, y = Math.round(deck(q)*140/rise)*rise/140;
  const half = (span/boards - .05)*.5;
  const age = .78 + .173*Math.sin(k*1.393) + .063*Math.cos(k*11.31);
  const inset = .086 + .017*Math.sin(k*12.429);
  const center = .09*Math.sin(.124*k);
  b.kind = KIND.tread;
  const start = b.count;
  for (const side of [1,-1]) {
    for (const u of [-1.589,-1.589+inset,-1.339,center-.41,center+.41,1.339,1.589-inset,1.589]) {
      const stop = Math.abs(u), edge = stop>1.58;
      const shade = edge ? .43 : stop>1.39 ? .632 : stop>1.3 ? .803 : 1;
      const walk = .0038 * Math.sin(u*2.2 + k*4.19);
      put(b,u,q+side*half,y+(edge ? .032 : .047 + walk),plank,age*shade*(side>0?.733:1.14));
    }
  }
  b.join(start,8,false);
}

function* fittings(low: boolean) {
  const b = new StairBuilder(low ? 10_500 : 39_000,!low);
  for (const side of [-1,1]) {
    terminal(b,side,false);
    terminal(b,side,true);
    yield;
    const u = side*1.9;
    if (!low) {
      for (let k = 0; k < linkCount; k++) {
        link(b,u,k);
        if (!(k%32)) yield;
      }
    }
    for (let k = 1; k <= bays; k++) {
      if (low) {
        rod(b,[u,.6+span*(k-1)/bays,crown((k-1)/bays)],[u,.6+span*k/bays,crown(k/bays)],
          .121,chain,5,.121,.89,false);
      }
      if (k < bays) hanger(b,side,k);
      else if (!low) {
        const q = .6+span, a = q-span/bays;
        rod(b,[u,a,deck(a)+.566],[u,q,rise+.566],.035,cord,4,.035,.89,false);
      }
      if (side === 1 && k < bays) {
        const q = .6+span*k/bays, y = deck(q)-.441;
        rod(b,[-2.16,q,y],[2.16,q,y],.143,cypress,4);
      }
      if (!(k%16)) yield;
    }
  }
  if (!low) for (let k = 0; k < boards; k++) {
    slat(b,k);
    if (!(k%64)) yield;
  }
  return b.finish();
}

/** Suppress subpixel relief as the boards recede. The rivets and the
 * hanger shadows use exactly the spacing of the physical boards and ties. */
const WEATHER = /* glsl */ `
centroid varying vec4 vChain;
uniform sampler2D tChain;
uniform float uChain;
uniform vec3 uChainSun;
vec3 forgeChain(vec3 base) {
  vec3 p = vSectWorld;
  vec3 n = cross(dFdx(p),dFdy(p));
  n *= inversesqrt(max(1.e-23,dot(n,n)));
  vec3 view = cameraPosition-p;
  view *= inversesqrt(max(1.e-13,dot(view,view)));
  vec3 m = vChain.xyz;
  float kind = vChain.w;
  float px = .5*(length(dFdx(p))+length(dFdy(p)));
  float near = 1.-smoothstep(.072,.25,px);
  vec2 uv = kind>1.5 && kind<2.5 ? m.xy*vec2(.25,-.837) : vec2(m.x-m.y*.79,m.z+.39*m.x)*vec2(.51,-.24);
  vec3 wood = (texture2D(tChain,uv).rgb-.5)*uChain;
  float shine = .06;
  if (kind < .5) {
    // Sky, reflected shaded forest and the raking key along the forged flats.
    vec3 r = reflect(-view,n);
    float sunset = pow(max(0.,dot(r,uChainSun)),24.);
    float fresnel = pow(clamp(1.-dot(n,view),.0,1.),3.);
    float sky = smoothstep(.08,.72,r.y+.43*wood.y);
    base *= .91 + .51*sky + .38*wood.r;
    base += (.019+.073*fresnel)*sky*vec3(.63,.76,.97) + sunset*vec3(.31,.219,.152);
  } else if (kind < 2.5) {
    shine += .26;
    base *= exp2(clamp(near*(wood.x*1.82+wood.y*.31),-.88,.61));
    if (kind > 1.5) {
      float edge = abs(m.x);
      float shadow = abs(fract((m.y-.6+.583*(m.x+1.9))*` + (bays/span).toFixed(8) + /* glsl */ `+.5)-.5);
      float bolt = length(vec2(edge-1.373,(fract(m.y*` + (boards/span).toFixed(8) + /* glsl */ `)-.5)*.35));
      float nail = (1.-smoothstep(.018,.034+px*.52,bolt))*min(1.,.043/max(.001,px));
      float wear = 1.-smoothstep(.06,.49,abs(edge-.452+.067*sin(.47*m.y)+.114*wood.r));
      float damp = smoothstep(1.148,1.54,edge-.32*wood.x);
      float soot = (1.-smoothstep(.015,.083,shadow))*smoothstep(-.05,.91,1.-.68*(m.x+1.9));
      base *= 1.-.44*soot-.24*damp-.69*nail;
      base *= mix(vec3(1.),vec3(1.07,1.14,1.21),wear);
      shine += .54*wear + .65*nail;
    }
  }
  vec3 halfVector = view + uChainSun;
  halfVector *= inversesqrt(max(1.e-8,dot(halfVector,halfVector)));
  float glint = pow(max(0.,dot(n,halfVector)),21.);
  base += near*shine*glint*vec3(.105,.065,.039);
  return base;
}
`;

function finishChain(material: MeshBasicMaterial, detail: DetailUniforms) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "|forge-chain";
  material.onBeforeCompile = function(shader, renderer) {
    prior.call(this,shader,renderer);
    const scan = finishScan("joinery");
    Object.assign(shader.uniforms, { tChain: scan.tFinishScan, uChain: scan.uFinishScan, uChainSun: detail.uSectSun });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 chainMetric;
        centroid varying vec4 vChain;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vChain = vec4(chainMetric.xy*.01,chainMetric.z/256.,floor(chainMetric.w/256.));`);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", WEATHER + "\nvoid main() {")
      .replace("#include <opaque_fragment>", `
        outgoingLight = forgeChain(outgoingLight);
        #include <opaque_fragment>`);
  };
}

/** Remove a complete shell only when its boundary, triangle count and
 * source set agree. The two banks share buffers with adjacent shrubs. */
function retire(mesh: Mesh, spans: number[][], size: number) {
  const g = mesh.geometry, ix = g.index;
  if (!ix || ix.count !== size) return;
  const a = ix.array;
  let removed = 0;
  for (const [first, count, from, extent] of spans) {
    for (let i = first; i < first+count; i++) if (a[i] < from || a[i] >= from+extent) return;
  }
  for (const [first, count] of spans) {
    a.copyWithin(first-removed, first+count-removed);
    removed += count;
  }
  g.setIndex(new BufferAttribute(a.subarray(0, a.length-removed),1));
}

function settleTrees(mesh: Mesh, scenes: readonly Object3D[]) {
  // An isolated juniper intersects the first rail and grows directly
  // through the walk. Its replacement stands in a cleft below the deck.
  const p = mesh.geometry.getAttribute("position"), index = mesh.geometry.index;
  if (!p || p.count !== 9132 || !index) return;
  mesh.updateWorldMatrix(true,false);
  const v = new Vector3(), matrix = mesh.matrixWorld;
  const members = new Uint8Array(p.count);
  let found = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(matrix);
    const u = (v.x - v.z - 450)*s, q = (-v.x - v.z - 220)*s - 54;
    if (Math.abs(u)<5 && q>10 && q<20) { members[i] = 1; found++; }
  }
  if (found !== 1140) return;
  const a = index.array;
  for (let i = 0; i < a.length; i += 3) {
    if (members[a[i]] !== members[a[i+1]] || members[a[i]] !== members[a[i+2]]) return;
  }
  let end = 0;
  for (let i = 0; i < a.length; i++) if (!members[a[i]]) a[end++] = a[i];
  mesh.geometry.setIndex(new BufferAttribute(a.subarray(0,end),1));

  // Two solid broadleaf canopies on the opposite bank, now airy pines in
  // the shared needle set. Preserve the rest of both near-tree primitives.
  for (const root of scenes) {
    if (!root.getObjectByName("forge.shoots")) continue;
    const wood = root.getObjectByName("treesnearforge_1");
    const leaves = root.getObjectByName("treesnearforge_2");
    if (!(wood instanceof Mesh) || !(leaves instanceof Mesh)) continue;
    if (wood.geometry.getAttribute("position").count !== 100642 ||
        leaves.geometry.getAttribute("position").count !== 59760) continue;
    retire(wood, [[12132,4044,6336,2112],[30525,3435,15930,1790]],188790);
    retire(leaves, [[6840,2280,3420,1140],[18240,2280,9120,1140]],119520);
  }
}

export function* forgeCrossing(
  scenes: readonly Object3D[], low: boolean, rev?: Readonly<Record<string, string>>, detail?: DetailUniforms | null,
) {
  const { forge } = paths;
  if (rev?.["forge.glb.gz"] !== forge.rev) return;
  for (const root of scenes) {
    const model = root.getObjectByName("bakedcraftforge") ?? root.getObjectByName("baked.craft.forge");
    if (!(model instanceof Mesh)) continue;
    const data = yield* fittings(low);
    if (!data) return;
    const g = new BufferGeometry();
    g.setAttribute("position",new BufferAttribute(data.position,3));
    g.setAttribute("color",new BufferAttribute(data.color,3,true));
    if (data.metric) g.setAttribute("chainMetric",new BufferAttribute(data.metric,4));
    g.setIndex(new BufferAttribute(data.index,1));
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
    const material = new MeshBasicMaterial({ name: "baked.craft.forge.chain", vertexColors: true });
    material.color.setScalar(GAIN);
    material.userData.baked = true;
    prepareBakedMaterial(material,detail);
    if (detail && data.metric) finishChain(material,detail);
    const mesh = new Mesh(g,material);
    mesh.name = "sect.causeway.chain";
    mesh.matrixAutoUpdate = false;
    settleTrees(model,scenes);
    root.add(mesh);
    return mesh;
  }
}
