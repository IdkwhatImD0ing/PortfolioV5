import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { glacierEnabled, glacierStrata } from "./glacier";
import { island } from "./island-data";
import { MAGMA, magmaEnabled } from "./island-magma";
import { islandStrata, SITE_BYTES } from "./island-strata";
import { getNoiseTexture, patchMaterial, SECT_PULL } from "./materials";
import { sliceBudget, type SliceOptions, yieldToBrowser } from "./prepare";

// In the original backdrop, the 7,592 rock triangles were reduced to
// 251, independently of the 43 left for the lava. A bright wedge could
// span a whole gully. Retire the vent, the cone and the lava islands.
// A separate guarded cut removes only the former ice spikes.
// addPeakShrines may already have retired the 56 shrine triangles
// after the cone. Both layouts retain exactly the same spans and hash.
const original = [
  { name:"proxylibraryc0", vertices:12843, counts:[55056,54888],
    spans:[50655,51408,54228,54888], hash:1636532007 },
  { name:"proxylibraryglow", vertices:16279, counts:[18501],
    spans:[0,129], hash:1688113299 },
];

const oldIce = { ...original[0], spans:[52359,52413,52416,52893,53199,53910], hash:-551347508 };

function prepareCut(group: readonly Mesh[], glacier:boolean) {
  const edits: (()=>void)[]=[];
  for (const { name, vertices, counts, spans, hash } of glacier ? [...original,oldIce] : original) {
    const matches=group.filter(m=>m.name.replaceAll(".","")===name);
    if (matches.length!==1) return;
    const g=matches[0].geometry, index=g.index;
    if (!index || !counts.includes(index.count) || g.attributes.position?.count!==vertices) return;
    const src=index.array;
    let value=2166136261;
    for (let j=0;j<spans.length;j+=2) {
      for (let i=spans[j];i<spans[j+1];i++) value=Math.imul(value^src[i],16777619);
    }
    if (value!==hash) return;
    edits.push(()=>{
      for (let i=0;i<spans.length;i+=2) src.fill(0,spans[i],spans[i+1]);
      index.needsUpdate=true;
    });
  }
  return ()=>edits.forEach(edit=>edit());
}

// The far body and its molten channels share the same decimation and the
// same position grid. Each channel retains its own colour from the atlas.
function bytes(base64: string) {
  const s=atob(base64), out=new Uint8Array(s.length);
  for (let i=0;i<s.length;i++) out[i]=s.charCodeAt(i);
  return out;
}

function* farBody(magma:boolean) {
  const { vertices, count, points, faces } = island.distant;
  const position=new Float32Array(vertices*3);
  const color=new Uint8Array(vertices*4);
  const index=new Uint16Array(count);
  const buffer=new Uint8Array(vertices*8);
  MeshoptDecoder.decodeVertexBuffer(buffer,vertices,8,bytes(points));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),count,2,bytes(faces));
  const packed=new DataView(buffer.buffer);
  for (let i=0;i<vertices;i++) {
    if (!(i%512)) yield;
    const v=packed.getUint32(i*8,true);
    position[i*3]=281+(v&1023)*.1;
    position[i*3+1]=213+((v>>>10)&1023)*.1;
    position[i*3+2]=-1042+((v>>>20)&1023)*.1;
    color[i*4]=buffer[i*8+4];
    color[i*4+1]=buffer[i*8+5];
    // Only the molten corners trade atlas blue for the bank coordinate.
    color[i*4+2]=buffer[i*8+(magma && v>>>30 ? 7 : 6)];
    color[i*4+3]=255*(v>>>30);
  }
  return { position, color, index };
}

const response=/* glsl */ `
uniform float uIslandDay;
#ifdef SECT_GLACIER
uniform sampler2D tIceNoise;
// Geometry follows the shelf's large fractures. Within a single face the
// buried layers bend downward, crossing the steeper clefts in the surface.
// The mip footprint is measured before the divergent material branch.
vec3 glacierLight(vec4 q, vec3 p, vec3 n, vec3 v, float pixel, vec3 sky, float moonlit) {
  vec3 local = p - vec3(330.,282.,-993.);
  // The fractures run across the ice wall. Each band also sinks inward
  // with depth, so that the ice under a shelf has its own visible grain.
  float u = dot(local.xz,vec2(.706,.708));
  float depth = dot(local.xz,vec2(.708,-.706));
  float lod = clamp(log2(max(.5,pixel*14.)),0.,7.);
  vec2 cut = vec2(u+.08*local.y,local.y+.19*depth);
  float warp = textureLod(tIceNoise,cut*vec2(.032,.014),max(0.,lod-1.3)).r-.5;
  float grain = textureLod(tIceNoise,cut*vec2(.114,.083)+.73,lod+.36).r-.5;
  float layer = local.y+.17*u+.13*depth+1.42*warp+.51*grain;
  float vein = textureLod(tIceNoise,vec2(.079*u+.023*depth+.238*warp+.069*grain,.017*layer),lod).r;
  float bed = textureLod(tIceNoise,vec2(.023*u,.143*layer),lod+.18).r;
  float frost = textureLod(tIceNoise,vec2(.171*u+.153*grain,.235*layer+.17*warp),lod+.93).r-.5;
  float relief = 1.-smoothstep(.39,1.27,pixel);
  // Air is trapped in the broken rim of each fissure. Its little white
  // shoulder sits alongside the darker, clearer core of the fracture.
  float split = 1.-smoothstep(.017,.094,abs(vein-.382));
  float shoulder = 1.-smoothstep(.011,.081,abs(vein-.491));
  float notch = relief*split*smoothstep(.29,.61,bed);
  float lip = relief*shoulder*smoothstep(.33,.71,bed+grain*.43);
  float flakes = .39*grain+.32*(bed-.5)+.24*frost;
  float air = clamp(q.r+relief*flakes+.15*lip-.33*notch,0.,1.);
  float crust = q.b+.12*n.y+.19*q.g+.28*warp+relief*(.51*grain+.29*(vein-.5)+.31*frost);
  float snow = smoothstep(.31,.94,crust-.26*notch+.18*lip);
  // Transmission is baked from path length to the next exit. The thick
  // undercut stays blue and a thin splinter can collect light from behind.
  float pass = clamp((q.a*255.-128.)/63.,0.,1.);
  float rim = pow(1.-clamp(dot(n,v),0.,1.),3.);
  vec3 sun = vec3(-.94397,.12187,.30671);
  float front = max(0.,dot(n,sun));
  float beam = q.g*uIslandDay*(.89+.27*front);
  vec3 cold = vec3(.43,.714,1.);
  vec3 direct = vec3(1.,.872,.722);
  vec3 albedo = mix(vec3(.021,.174,.346),vec3(.774,.893,.987),snow);
  float high = smoothstep(218.,287.,p.y);
  vec3 diffuse = (.046+air*air*(.41+.79*high))*sky*vec3(.77,.926,1.);
  diffuse += direct*beam*.93+cold*moonlit*.43;
  float shine = q.g*uIslandDay*pow(max(0.,dot(reflect(-v,n),sun)),22.);
  vec3 scatter = (vec3(.018,.396,.651)*(.033+.086*high+.191*pass)+rim*.034*cold)*(.32+.68*air);
  return albedo*diffuse*(1.-.36*notch)+sky*scatter+direct*shine*.29;
}
#endif
vec3 islandLight(vec4 q, vec3 p) {
  vec3 dx=dFdx(p), dy=dFdy(p);
  vec3 n=normalize(cross(dx,dy)+vec3(.0,1e-10,.0));
  float pixel=max(length(dx),length(dy));
  float day=uIslandDay;
  vec3 sky=mix(vec3(.16,.235,.34),vec3(1.),day);
  if (q.a<.05 || q.a>.95) {
    // The glass stays luminous as the sun sets.
    vec3 atlas=q.rgb*(.0125229+q.rgb*(.6821711+.305306*q.rgb));
    if (q.a>.95) return atlas*vec3(2.,.992,.619);
    return atlas*sky;
  }
  vec3 v=normalize(cameraPosition-p);
  vec3 sun=vec3(-.94397,.12187,.30671);
  vec3 moon=normalize(vec3(1839.3,1708.2,-5940.5)-p);
  float beam=day*q.g*max(.0,dot(n,sun));
  float moonlit=(1.-day)*q.r*max(.0,dot(n,moon));
  vec3 cold=vec3(.52,.715,1.);
  vec3 warm=vec3(1.,.676,.426);
  #ifdef SECT_GLACIER
    if (q.a>.5) {
      pixel=sqrt(length(cross(dx,dy)));
      return glacierLight(q,p,n,v,pixel,sky,moonlit);
    }
  #endif
  float slope=dot(p.xz,vec2(.137,-.29));
  float relief=1.-smoothstep(.18,.934,pixel);
  float shelf=p.y+.73*sin(slope)+.185*cos(p.z*1.47+p.x*.88);
  float vane=p.x*.81+p.z*1.64+sin(p.z*.45+p.x*.74)+.13*p.y;
  float streak=sin(vane*1.8+.26*sin(shelf));
  float heat=q.b*q.b;
  if (q.a<.5) {
    // Cross-joints cut through the taller vertical basalt columns. The
    // highest temperatures are at the measured lip of an open channel.
    float grain=.71+1.19*q.a+relief*(.087*streak+.065*sin(shelf*2.3));
    float joint=smoothstep(.75,1.,cos(shelf*1.65+.47*streak));
    vec3 graphite=vec3(.071,.063,.067)*grain*(1.-.32*relief*joint);
    vec3 source=sky*(.071+.48*q.r)+.83*beam*warm+.51*moonlit*cold;
    return graphite*source+heat*vec3(.391,.078,.015);
  }
  // Light transmitted through a thin tip stays blue even in the
  // shadow of the overhang. Broad caps collect a more opaque snow.
  float rim=pow(1.-clamp(dot(n,v),.0,1.),3.);
  float snow=smoothstep(238.,292.,shelf+5.*n.y+relief*1.6*streak);
  float cleft=smoothstep(.17,.77,q.r);
  vec3 tint=mix(vec3(.054,.204,.335),vec3(.829,.922,.982),snow*(.56+.44*cleft));
  tint*=.53+.69*q.a+relief*(.074*streak+.043*sin(shelf*2.5));
  vec3 ice=tint*(sky*(.129+.65*q.r)+warm*beam*.76+moonlit*cold*.64);
  vec3 r=reflect(-v,n);
  float gloss=day*q.g*pow(max(.0,dot(r,sun)),19.);
  return ice+sky*cold*(.013+.089*rim)*(.41+.59*q.r)+warm*.27*gloss;
}
`;

function iceFirePaint(glacier:boolean, magma:boolean) {
  const mat=new MeshBasicMaterial({
    name:"sect.island.icefire", vertexColors:true, side:DoubleSide, toneMapped:false,
  });
  if (glacier) mat.defines={ ...mat.defines, SECT_GLACIER:1 };
  patchMaterial(mat,{lit:false,exposure:1});
  const patch=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+"|icefire"+(magma?"|magma":"");
  mat.onBeforeCompile=(shader,renderer)=>{
    patch.call(mat,shader,renderer);
    shader.uniforms.uIslandDay=SECT_PULL.uSectPullAmount;
    if (glacier) shader.uniforms.tIceNoise={value:getNoiseTexture()};
    shader.fragmentShader=shader.fragmentShader
      .replace("void main() {", response+"\nvoid main() {")
      .replace("#include <color_fragment>",
        "#include <color_fragment>\n diffuseColor=vec4(islandLight(vColor,vSectWorld),1.);");
    if (magma) shader.fragmentShader=shader.fragmentShader
      .replace("void main() {", MAGMA+"\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "if (vColor.a>.95) outgoingLight=islandMagma(vSectWorld,vColor.b,vColor.r);\n#include <opaque_fragment>");
  };
  return mat;
}

function islandMesh(data: { position:Float32Array; color:Uint8Array; index:Uint16Array }, mat:MeshBasicMaterial, name:string) {
  const g=new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(data.position,3));
  g.setAttribute("color",new BufferAttribute(data.color,4,true));
  g.setIndex(new BufferAttribute(data.index,1));
  g.computeBoundingSphere();
  const mesh=new Mesh(g,mat);
  mesh.name="sect.island."+name;
  mesh.matrixAutoUpdate=false;
  return mesh;
}

function* build(low:boolean, glacier:boolean, magma:boolean) {
  const body=yield* farBody(magma);
  const sites=atob(island.sockets), light=atob(island.light);
  if (sites.length%SITE_BYTES || light.length!==sites.length/SITE_BYTES*36) return;
  const relief=yield* (glacier ? glacierStrata(sites,light,low) : islandStrata(sites,low,light));
  return { body, relief };
}

/** Once at global load. Only the inner body follows the library proxies.
 * The spurs belong to both views, so they never swap at a distance cut.
 * Prepare both batches before touching the original, even on cancellation. */
export async function addIceFire(
  root:Object3D, proxies:ReadonlyMap<string,Mesh[]>, rev:Readonly<Record<string,string>>|undefined,
  low:boolean, opts:SliceOptions={},
) {
  if (opts.signal?.aborted || rev?.["backdrop.glb.gz"]!==island.backdrop ||
      rev["library.glb.gz"]!==island.library ||
      (typeof window!=="undefined" && /[?&]icefire=0\b/.test(window.location.search))) return;
  const group=proxies.get("library");
  if (!group) return;
  const glacier=glacierEnabled(rev);
  const cut=prepareCut(group,glacier);
  if (!cut) return;
  await MeshoptDecoder.ready;
  const magma=magmaEnabled(rev);
  const steps=build(low,glacier,magma);
  const now=opts.now??(()=>performance.now());
  const budget=sliceBudget(opts.budgetMs);
  let until=now()+budget();
  for (;;) {
    if (opts.signal?.aborted) return;
    const step=steps.next();
    if (step.done) {
      if (!step.value) return;
      const paint=iceFirePaint(glacier,magma);
      const core=islandMesh(step.value.body,paint,"distant");
      const ledges=islandMesh(step.value.relief,paint,"jointed");
      core.userData.proxyOf="library";
      cut();
      root.add(core,ledges);
      group.push(core);
      return {core,ledges};
    }
    if (now()>=until) {
      await (opts.pause??yieldToBrowser)();
      until=now()+budget();
    }
  }
}
