import { DataTexture, type Mesh, type MeshBasicMaterial, type Object3D, RGBAFormat } from "three";
import { DETAIL_LOOK, detailVertexGlsl } from "@/lib/sect/detail";
import { getNoiseTexture, SECT_PULL } from "../materials";
import { treeShade, type TreeShade } from "../pine-trees";
import { centre, yaw } from "../scripture-plan";

interface Bed {
  mesh: Mesh;
  start: number;
  end: number;
  sprigs: boolean;
}

const c = Math.cos(yaw), s = Math.sin(yaw);
const {slabM:[width,row],offset,jointM} = DETAIL_LOOK.paving;

// Keep the authored paving scale when the full stone scans are off.
// The two little walks, the octagonal landings and the main path share
// a secondary UV set. The top of the dais has the same scale.
const joints = /* glsl */ `
  varying vec2 vSectUv1;
  vec3 studyPaving(vec3 base, vec3 p) {
    vec2 q = vSectUv1;
    vec2 w = max(vec2(.00001),fwidth(q));
    vec2 size = vec2(${width},${row});
    vec2 tile = q/size;
    tile.x += ${offset}*step(mod(floor(tile.y),2.),.5);
    vec2 e = size*min(fract(tile),1.-fract(tile));
    vec2 area = min(.5*w+e,vec2(${jointM}))-max(e-.5*w,vec2(-${jointM}));
    vec2 coverage = max(vec2(0.),area/w);
    vec2 hash = fract(floor(tile)*vec2(.2271,.6742));
    float value = fract(dot(hash,hash.yx+vec2(7.19,3.77)));
    float fleck = texture2D(tWetNoise,q*1.673).r-.5;
    float fade = 1.-smoothstep(41.,126.,distance(cameraPosition,p));
    float edge = min(e.x,e.y);
    float dirt = 1.-smoothstep(.005,.062+.037*fleck,edge);
    float dark = .44*max(coverage.x,coverage.y)+.13*dirt;
    return base*(1.+fade*(.211*fleck+.164*(value-.5)-dark));
  }
`;

export function studyPaving(mat: MeshBasicMaterial) {
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = ()=>key.call(mat)+"|court-paving";
  mat.onBeforeCompile = (shader,renderer)=>{
    patch.call(mat,shader,renderer);
    if (shader.vertexShader.includes("vSectUv1") || !shader.uniforms.tWetNoise) return;
    const coord = detailVertexGlsl("paving");
    shader.vertexShader = coord.pars+shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n"+coord.main);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",joints+"\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "outgoingLight = studyPaving(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
  };
}

/**
 * Project the newly planted beds, in quarter metre cells of the
 * library's local ground plane. The original scan has one red channel
 * and the ground material already uses 15 samplers. Preserve that noise
 * byte for byte and store the two occlusion fields in green and blue.
 * The court pines reach beyond this window. Alpha holds the fraction
 * of open sky in a second window covering the full 96 m of lawn.
 */
export function* gardenContact(beds: Bed[], trees: TreeShade[] = []) {
  const noise = getNoiseTexture(), {width:n,height} = noise.image;
  const data = noise.image.data!; // getNoiseTexture is a resident CPU noise field
  const texels = n*height;
  const map = new Uint8Array(texels*4);
  const votes = new Uint8Array(texels*2);
  const kx = (-.8474*c-.27534*s)/.45399;
  const kz = (-.8474*s+.27534*c)/.45399;
  function deposit(u: number, v: number, channel: number, value: number) {
    const x = Math.floor(u), z = Math.floor(v);
    if (x<1 || z<1 || x>=n-2 || z>=height-2) return;
    const i = x+n*z+channel*texels;
    const dx = u-x, dz = v-z;
    votes[i] = Math.min(255,votes[i]+value*(1-dx)*(1-dz));
    votes[i+1] = Math.min(255,votes[i+1]+value*dx*(1-dz));
    votes[i+n] = Math.min(255,votes[i+n]+value*(1-dx)*dz);
    votes[i+n+1] = Math.min(255,votes[i+n+1]+value*dx*dz);
  }
  for (const {mesh,start,end,sprigs} of beds) {
    const position = mesh.geometry.attributes.position;
    const count = sprigs ? 4:1;
    for (let i=start; i<end; i+=count) {
      if (((i-start)&2047)===0) yield;
      // A leaf card is mostly open air. Use its centre and a much
      // smaller projected opacity than that of an opaque stone.
      let x = 0, z = 0, h = 0;
      for (let j=i; j<i+count; ++j) {
        x += position.getX(j);
        z += position.getZ(j);
        h += position.getY(j);
      }
      x = x/count-centre.x;
      z = z/count-centre.z;
      h = h/count-164.983;
      if (h<-.18) continue;
      const u = n*((c*x-s*z)/64+.5)-.5;
      const v = height*((s*x+c*z)/64+.3125)-.5;
      if (h<1.36) deposit(u,v,0,(sprigs ? 54:81)*(1-Math.max(0,h)/1.36));
      if (h>0) deposit(u-h*kx*n/64,v-h*kz*height/64,1,sprigs ? 15:70);
    }
  }
  // The skylight field is soft at the edge of each crown. A broad
  // western key also falls through the open branches of the pines.
  function blur(i: number) {
    return (4*votes[i]+2*(votes[i-1]+votes[i+1]+votes[i-n]+votes[i+n])
      +votes[i-n-1]+votes[i-n+1]+votes[i+n-1]+votes[i+n+1])/16;
  }
  for (let i=0; i<texels; ++i) {
    map[i*4] = data[i];
    if (i>n && i<texels-1-n) {
      map[i*4+1] = blur(i);
      map[i*4+2] = blur(i+texels);
    }
    map[i*4+3] = 255;
    if (i%8192===8191) yield;
  }
  for (let i=0; i<trees.length; i++) {
    if (i%24===0) yield;
    const {x,z,radius,opacity} = trees[i];
    const u = n*((x-centre.x)/96+.5)-.5, v = height*((z-centre.z)/96+.5)-.5;
    const r = radius*n/96;
    for (let j=Math.max(0,Math.ceil(v-r)); j<=Math.min(height-1,v+r); j++) {
      for (let k=Math.max(0,Math.ceil(u-r)); k<=Math.min(n-1,u+r); k++) {
        const f = 1-((k-u)**2+(j-v)**2)/(r*r);
        if (f>0) {
          const a = (k+j*n)*4+3;
          map[a] = Math.round(map[a]*(1-opacity*f*f));
        }
      }
    }
  }
  const t = new DataTexture(map,n,height,RGBAFormat);
  t.name = "library.garden.contact";
  t.wrapS = noise.wrapS;
  t.wrapT = noise.wrapT;
  t.minFilter = noise.minFilter;
  t.magFilter = noise.magFilter;
  t.generateMipmaps = noise.generateMipmaps;
  t.needsUpdate = true;
  return t;
}

const contact = /* glsl */ `
  uniform float uBedDay;
  vec3 gardenFloor(vec3 base, vec3 p) {
    vec2 d = p.xz-vec2(${centre.x},${centre.z});
    vec2 q = mat2(${c},${s},${-s},${c})*d;
    // Static root and canopy contact stays in the indirect light when
    // the directional shadow maps warm up or the sun goes down.
    if (abs(p.y-164.69)<.78 && max(abs(d.x),abs(d.y))<47.) {
      float openSky = textureLod(tLotusSoil,d/96.+.5,.0).a;
      float contact = (1.-openSky)*(1.-smoothstep(.28,.78,abs(p.y-164.69)));
      base *= 1.-contact*vec3(.72,.65,.61);
    }
    if (abs(p.y-164.98)>.36 || abs(q.x)>31.86 || abs(q.y-12.)>31.86) return base;
    vec2 st = q/64.+vec2(.5,.3125);
    float level = clamp(log2(max(.5,.0046*length(cameraPosition-p))),.0,3.);
    vec2 shadow = textureLod(tLotusSoil,st,level).gb;
    vec3 carpet = base*(1.-shadow.x*vec3(.658,.582,.506));
    return carpet*(1.-shadow.y*uBedDay*vec3(.526,.418,.321));
  }
`;

/** Called only on the library ground, after the pond-margin hook. A
 * per-load copy keeps the global noise and water materials untouched. */
export function* seatGarden(root: Object3D, beds: Bed[], low: boolean) {
  const ground = new Set<MeshBasicMaterial>();
  const paving = new Set<MeshBasicMaterial>();
  root.traverse(o=>{
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = m.material as MeshBasicMaterial;
    if (low && mat.isMeshBasicMaterial && mat.name==="baked.library_A0.detail.paving" &&
        (m.geometry.attributes.uv1?.count===152 || m.geometry.attributes.uv1?.count===8)) paving.add(mat);
    if (mat.isMeshBasicMaterial && mat.userData.detail==="ground" &&
        /^baked\.library_A[01]\.detail\.ground$/.test(mat.name)) ground.add(mat);
  });
  for (const mat of paving) studyPaving(mat);
  if (!ground.size) return;
  const map = yield* gardenContact(beds,treeShade(root));
  for (const mat of ground) {
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = ()=>key.call(mat)+"|court-soil";
    mat.onBeforeCompile = (shader,renderer)=>{
      compile.call(mat,shader,renderer);
      if (!shader.uniforms.tLotusSoil) return;
      shader.uniforms.tLotusSoil = {value:map};
      shader.uniforms.uBedDay = SECT_PULL.uSectPullAmount;
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {",contact+"\nvoid main() {")
        .replace("#include <opaque_fragment>",
          "outgoingLight = gardenFloor(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    };
    mat.addEventListener("dispose",()=>{
      ground.delete(mat);
      if (!ground.size) map.dispose();
    });
  }
}
