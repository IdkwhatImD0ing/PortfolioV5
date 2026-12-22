import {
  BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial,
  type Object3D, type ShaderMaterial,
} from "three";
import { spillTravel, SPILL, SPILL_TIME, SPUR } from "@/lib/sect/cascade";
import { fromPour, POURS, type PourFrame, warpPour } from "@/lib/sect/pour";
import { seededRandom } from "@/lib/sect/travel";
import { FALL } from "@/lib/sect/waterfall";
import { getNoiseTexture, prepareBakedMaterial } from "../materials";
import { approachCanopy } from "./abode-canopy";
import { cascadeRocks } from "./abode-ledges";
import { GardenMesh, type Tint } from "./garden-mesh";

const C = .75939988, S = .65062418;
const LIP: PourFrame = { origin: [214.082,296.005,-1346.046], across: [C,0,S], out: [-S,0,C] };

/**
 * The original distant set has no stream on the cliff. Draw the same
 * sheet as the resident set with three sparse strips, using the actual
 * pour, gravity, light profile, phase and fog. The longest strip plunges
 * through the pool so the alpha fade sits below the receiving surface.
 */
function* fallingWater(sheet: ShaderMaterial, low: boolean) {
  const spec = POURS[0], n = low ? 5 : 8, rows = low ? 16 : 25;
  const pts: number[] = [], uv: number[] = [], seeds: number[] = [];
  const fall: number[] = [], indices: number[] = [];
  for (let layer = 0; layer < 3; ++layer) {
    for (let j = 0; j <= rows; ++j) {
      const t = j/rows, d = 47*t*t;
      const out = spec.crestOut + 3.95*t + layer*(.07+.29*t);
      for (let i = 0; i <= n; ++i) {
        const u = i/n, a = (u-.5)*6;
        const o = out + t*.22*Math.cos(5*a+layer);
        const p = warpPour(spec,[a,o,spec.top-d],0);
        const [x,y,z] = fromPour(LIP,p);
        const k = pts.length/3;
        pts.push(x,y,z);
        uv.push(u,t*t);
        seeds.push(.37+.23*layer,.5+.12*layer,layer*.38);
        fall.push(a,spec.level-p[2],47.55,6);
        if (i && j) indices.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k);
      }
    }
    yield;
  }
  // Even at 1190 the spur casts a silhouette. Keep its narrow,
  // slower spill on the same ballistic arc as loose-water's fan. The
  // ordinary sheet attributes suffice for this three-pixel-wide branch.
  const main = pts.length/3, slices = low ? 8 : 12, across = low ? 3 : 4;
  for (let j = 0; j <= slices; ++j) {
    const t = j/slices, age = t*(SPILL_TIME+.13), drag = spillTravel(age);
    for (let i = 0; i <= across; ++i) {
      const u = i/across, channel = 2*u-1;
      const drop = (SPILL.down+.61*channel)*age+.5*FALL.g*age*age;
      const p = fromPour(LIP,[
        SPUR.across+.53*channel+(SPILL.lateral+.86*channel)*drag,
        SPUR.out+SPILL.reach+(SPILL.forward+.43*channel)*drag,
        SPUR.up+SPILL.lift-.12*channel-drop,
      ]);
      const k = pts.length/3;
      pts.push(...p);
      uv.push(u,t);
      seeds.push(.29,.41,.37);
      fall.push(channel*.61,drop,23.14,1.22);
      if (i && j) indices.push(k-across-2,k-across-1,k-1,k-1,k-across-1,k);
    }
  }
  yield;
  const g = new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(pts,3));
  g.setAttribute("color",new Float32BufferAttribute(seeds,3));
  g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  g.setAttribute("aFall",new Float32BufferAttribute(fall,4));
  g.setAttribute("aPour",new BufferAttribute(new Float32Array(pts.length/3).fill(1,0,main),1));
  g.setIndex(indices);
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 1.5;
  const mesh = new Mesh(g,sheet);
  mesh.name = "sect.abode.distant.fall";
  mesh.renderOrder = 2;
  return mesh;
}

// Positions in the balcony frame, in metres. The first five groves of
// bamboo and six peach trees already have sparse branches in the backdrop.
// Give them a volume and a contact shadow at the same sites as the full trees.
const groves = [
  [-33,-14,13],[-28,8,11],[-25,-22,10],[32,-4,12],[37,18,10],
  [-21.5,-11,10],[24.5,-13.36,7.5],[-16,12,6],[16,10,7],[-1,26,6.5],[-15,30,6],
] as const;
const bamboo: Tint = [.046,.067,.044], peach: Tint = [.36,.176,.203], leaf: Tint = [.039,.052,.031];

function* hedges(g: GardenMesh, low: boolean) {
  const random = seededRandom(1478);
  const sides = low ? 7 : 9;
  function spray(x: number, y: number, z: number, r: number, h: number, tint: Tint) {
    const gain = .69+.64*random();
    const tip = (a: number, up: number, o: number, light: number) =>
      g.vertex(185+C*a-S*o,250+up,-1335+S*a+C*o,tint,gain*light,0,1,0);
    // Overlapping, tapered blades of foliage. A closed polyhedron
    // reads as a dark lump even when the crown is only 12 pixels wide.
    for (let i = 0; i < sides; ++i) {
      const a = (i+.65*random())*Math.PI*2/sides, size = r*(.66+.69*random());
      const c = Math.cos(a), s = Math.sin(a), k = h*(random()*1.8-.73);
      const base = tip(x,y-.48*h,z,.29);
      const width = size*(.15+.23*random());
      const u = x+size*c*.55, v = z+size*s*.55;
      tip(u-width*s,y+k*.47+.31*h,v+width*c,.49+random()*.54);
      tip(x+size*c,y+k,z+size*s,.56+random()*.94);
      tip(u+width*s,y+k*.57-.16*h,v-width*c,.27+random()*.46);
      g.index.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  let grove = 0;
  for (const [x,z,h] of groves) {
    const reed = grove++ < 5;
    const clusters = (reed ? 2 : 1)*(low ? 9 : 16);
    for (let i = 0; i < clusters; ++i) {
      const a = i*2.4, t = random(), r = h*(reed ? .26 : .45)*Math.sqrt(t);
      const y = h*(reed ? .27+.63*random() : .61+.25*random()-.23*t);
      spray(x+r*Math.cos(a),y,z+r*Math.sin(a),(.75+.6*random())*h*(reed ? .11 : .18),
        h*(reed ? .21 : .091),reed ? bamboo : peach);
    }
    for (let i = 0; i < 6; ++i) {
      const a = random()*6.28, r = 1+random()*2.8;
      spray(x+r*Math.cos(a),.4,z+r*Math.sin(a),1.7,.84,leaf);
    }
    yield;
  }
  cascadeRocks(g,low ? .52 : .32);
  yield;
  return yield* g.build("abode",{value:0},low,() => {
    const name = "sect.abode.distant.groves";
    const mat = new MeshBasicMaterial({name,vertexColors:true,side:DoubleSide});
    mat.color.setScalar(1.5);
    prepareBakedMaterial(mat);
    return mat;
  });
}

// The coarse colour bake averages distant plants, turf and rock into
// yellow patches. Restrict the replacement to this lawn in the two
// packed backdrop meshes. Keep the original cliff, paving and rail.
const earth = /* glsl */ `
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
  {
    vec3 d = vDistantLawn-vec3(185.,250.,-1335.);
    vec2 q = mat2(.75939988,-.65062418,.65062418,.75939988)*d.xz;
    float r2 = dot(q,q);
    if (r2 < 2770. && d.y > -.67 && d.y < .24) {
      float grove = 90.;
      ${groves.map(([x,z]) => `
      { vec2 delta = q-vec2(${x.toFixed(2)},${z.toFixed(2)});
        grove = min(grove,dot(delta,delta)); }`).join("")}
      float ink = max(vColor.r,vColor.g);
      if (vColor.b < .065) {
        float grain = textureLod(tDistantLawn,q*.284,.82).r;
        float grass = .47*grain+.53*textureLod(tDistantLawn,q*.81,1.43).r;
        float dye = textureLod(tDistantLawn,q*.027,0.).r;
        float pool = distance(vDistantLawn.xz,vec2(208.28,-1339.23));
        float slab = min(max(abs(q.x+8.)-1.7, -4.17-q.y),max(q.x+9.7,abs(q.y)-1.5));
        float occlusion = .48+.52*smoothstep(.21,18.,grove);
        occlusion *= .43+.57*smoothstep(.05,1.8,slab);
        occlusion *= .34+.66*smoothstep(-22.,-3.,q.y);
        float rich = smoothstep(.33,.82,dye*.67+grass*.33);
        vec3 turf = mix(vec3(.045,.056,.024),vec3(.075,.084,.041),rich);
        turf *= clamp(1.03+.85*(grass-.5)+.58*(dye-.5)+.63*(ink-.11),.43,1.68);
        turf *= occlusion * (.53+.47*smoothstep(7.2,9.81,pool));
        vec3 water = vec3(.016,.032,.036)*(.54+1.5*grass);
        float foot = distance(vDistantLawn.xz,vec2(211.075,-1342.047));
        float spur = distance(vDistantLawn.xz,vec2(205.84,-1343.07));
        float froth = min(foot,2.23*spur+1.18)-2.61*(grain-.5);
        water += vec3(.24,.31,.39)*(1.-smoothstep(.74,4.42,froth));
        float shore = smoothstep(6.48,7.21,pool+(grass-.5)*1.15);
        outgoingLight = mix(water,turf,shore);
      }
    }
  }
#endif
`;

function lawn(src: MeshBasicMaterial) {
  const mat = src.clone();
  mat.customProgramCacheKey = () => src.customProgramCacheKey()+"|abode.lawn";
  mat.onBeforeCompile = (shader,renderer) => {
    src.onBeforeCompile.call(mat,shader,renderer);
    const world = "varying vec3 vDistantLawn;\n";
    shader.vertexShader = world + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvDistantLawn = (modelMatrix*vec4(position,1.)).xyz;",
    );
    shader.uniforms.tDistantLawn = {value:getNoiseTexture()};
    shader.fragmentShader = world + "uniform sampler2D tDistantLawn;\n" +
      shader.fragmentShader.replace("#include <opaque_fragment>",earth+"\n#include <opaque_fragment>");
  };
  return mat;
}

// The original yellow highlights are in the distant tree cards, which
// are independent of the terrain. Keep their cut-outs, wind and AA
// settings. Only the five bamboo patches receive this cool sky light.
function shadeReeds(mat: MeshBasicMaterial) {
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key()+"|abode-reeds";
  mat.onBeforeCompile = (shader,renderer) => {
    compile.call(mat,shader,renderer);
    if (!shader.fragmentShader.includes("vSectCardWorld")) return;
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
      {
        vec3 d = vSectCardWorld-vec3(185.,250.,-1335.);
        if (abs(d.y-6.5)<7.2 && dot(d.xz,d.xz)<2460.) {
          vec2 q = mat2(.75939988,-.65062418,.65062418,.75939988)*d.xz;
          float radius = 90.;
          ${groves.slice(0,5).map(([x,z]) => `{
            vec2 delta = q-vec2(${x.toFixed(2)},${z.toFixed(2)});
            radius = min(radius,dot(delta,delta));
          }`).join("")}
          float bright = max(outgoingLight.r,outgoingLight.g);
          vec3 blue = vec3(.042,.057,.043)*(.34+1.26*bright);
          outgoingLight = mix(blue,outgoingLight,smoothstep(27.,51.,radius));
        }
      }
      #include <opaque_fragment>`);
  };
}

/** Defer all scene changes until the shared preparation's abort check. */
export function* distantGarden(
  root: Object3D, proxies: Map<string, Mesh[]>, low: boolean, sheet?: ShaderMaterial,
): Generator<void, (() => void) | undefined> {
  const list = proxies.get("abode");
  if (!list || list.some(m => m.name === "sect.abode.distant.groves")) return;
  const terrace = list.filter(m => /^proxyabodec[23]$/.test(m.name));
  if (terrace.length !== 2) return;
  const wood = new GardenMesh();
  const canopy = yield* approachCanopy(list,wood,low,sheet?.uniforms.uTime ?? {value:0});
  const leaves = yield* hedges(wood,low);
  if (!leaves) return;
  const added: Mesh[] = [leaves];
  if (canopy) added.push(canopy.mesh);
  if (sheet) added.push(yield* fallingWater(sheet,low));
  return () => {
    canopy?.cut();
    const patches = new Map<MeshBasicMaterial,MeshBasicMaterial>();
    for (const mesh of terrace) {
      const src = mesh.material as MeshBasicMaterial;
      if (!src.isMeshBasicMaterial || !src.vertexColors) continue;
      if (!patches.has(src)) patches.set(src,lawn(src));
      mesh.material = patches.get(src)!;
    }
    const cards = list.find(m => m.name === "treescardsproxyabode")?.material as MeshBasicMaterial | undefined;
    if (cards?.isMeshBasicMaterial) shadeReeds(cards);
    for (const mesh of added) {
      mesh.userData.proxyOf = "abode";
      list.push(mesh);
      root.add(mesh);
    }
  };
}
