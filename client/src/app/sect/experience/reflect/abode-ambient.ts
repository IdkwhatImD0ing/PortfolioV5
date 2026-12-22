import { DataTexture, RGBAFormat, type Mesh, type MeshBasicMaterial, type Object3D } from "three";
import { DETAIL_LOOK, detailVertexGlsl } from "@/lib/sect/detail";
import { getNoiseTexture } from "../materials";

export type OrchardRange = {
  firstIndex:number; lastIndex:number; firstLeaf:number; lastLeaf:number;
};

// A local horizon map on the old lawn, computed once while the meshes
// are being prepared. Only the red channel is used by the wet stone
// shader. Preserve its noise and sampler on the two ground materials.
const span = 112;
const datum = 249.93;

export function* orchardLight(stone: Mesh, plants: Mesh, range: OrchardRange) {
  const noise = getNoiseTexture();
  const { width:n, data:grain } = noise.image;
  const scale = n/span, centre = n*.5-.5;
  const count = n*n;
  const sky = new Float32Array(count);
  const leaves = new Uint8Array(count);
  const map = new Uint8Array(count*4);
  const p = stone.geometry.attributes.position, ix = stone.geometry.index!.array;
  // Project all the new boulders and beds onto one common receiver.
  // Keep the uppermost intersection in each column, in grid units.
  for (let i=range.firstIndex; i<range.lastIndex; i+=3) {
    if ((i-range.firstIndex)%1536===0) yield;
    const a = ix[i], b = ix[i+1], c = ix[i+2];
    const ya = p.getY(a)-datum, yb = p.getY(b)-datum, yc = p.getY(c)-datum;
    if (Math.max(ya,yb,yc)<.03) continue;
    const ax = (p.getX(a)-185)*scale+centre, az = (p.getZ(a)+1335)*scale+centre;
    const bx = (p.getX(b)-185)*scale+centre, bz = (p.getZ(b)+1335)*scale+centre;
    const cx = (p.getX(c)-185)*scale+centre, cz = (p.getZ(c)+1335)*scale+centre;
    const det = (bx-ax)*(cz-az)-(bz-az)*(cx-ax);
    if (Math.abs(det)<.0001) continue;
    const xmin = Math.max(0,Math.ceil(Math.min(ax,bx,cx)));
    const xmax = Math.min(n-1,Math.floor(Math.max(ax,bx,cx)));
    const zmin = Math.max(0,Math.ceil(Math.min(az,bz,cz)));
    const zmax = Math.min(n-1,Math.floor(Math.max(az,bz,cz)));
    for (let z=zmin; z<=zmax; ++z) for (let x=xmin; x<=xmax; ++x) {
      const u = ((x-ax)*(cz-az)-(z-az)*(cx-ax))/det;
      const v = ((z-az)*(bx-ax)-(x-ax)*(bz-az))/det;
      if (u<0 || v<0 || u+v>1) continue;
      const k = z*n+x;
      sky[k] = Math.max(sky[k],scale*(ya+(yb-ya)*u+(yc-ya)*v));
    }
  }
  const l = plants.geometry.attributes.position;
  for (let i=range.firstLeaf; i<range.lastLeaf; i+=4) {
    if (((i-range.firstLeaf)&2047)===0) yield;
    // Treat a spray as a porous crown. Its influence at the ground
    // fades with the distance from the leaves to the receiver.
    let x = 0, y = 0, z = 0;
    for (let j=i; j<i+4; ++j) {
      x += l.getX(j); y += l.getY(j); z += l.getZ(j);
    }
    const u = (x*.25-185)*scale+centre, v = (z*.25+1335)*scale+centre;
    const h = y*.25-datum;
    if (h<-.1 || u<1 || v<1 || u>=n-2 || v>=n-2) continue;
    const a = Math.floor(u), b = Math.floor(v), k = b*n+a;
    const gain = 64/(1+.25*h*h), s = u-a, t = v-b;
    leaves[k] = Math.min(255,leaves[k]+gain*(1-s)*(1-t));
    leaves[k+1] = Math.min(255,leaves[k+1]+gain*s*(1-t));
    leaves[k+n] = Math.min(255,leaves[k+n]+gain*(1-s)*t);
    leaves[k+n+1] = Math.min(255,leaves[k+n+1]+gain*s*t);
  }
  const directions = [1,-1,n,-n,n+1,-n+1,n-1,-n-1];
  for (let k=0; k<count; k++) {
    if ((k&1023)===0) yield;
    map[k*4] = grain![k];
    const x = k%n, z = Math.floor(k/n);
    if (x<12 || x>=n-12 || z<12 || z>=n-12) continue;
    // The broad skylight field is softer than the leaf contacts. Use
    // one horizon per 2x2 footprint, with full-resolution occluders.
    // Cosine-weighted light hidden by an elevation angle is sin²(angle).
    if (((x|z)&1)===0) {
      let loss = 0;
      for (let i=0; i<8; ++i) {
        const d = directions[i];
        const slope = Math.max(sky[k+d],sky[k+2*d]*.5,sky[k+3*d]/3,sky[k+5*d]/5,
          sky[k+8*d]/8,sky[k+12*d]/12);
        const square = slope*slope;
        loss += square/((i<4 ? 1 : 2)+square);
      }
      const shade = Math.round(255*loss/8);
      map[k*4+1] = map[(k+1)*4+1] = shade;
      map[(k+n)*4+1] = map[(k+n+1)*4+1] = shade;
    }
    map[k*4+2] = (4*leaves[k]+2*(leaves[k-1]+leaves[k+1]+leaves[k-n]+leaves[k+n])
      +leaves[k-n-1]+leaves[k-n+1]+leaves[k+n-1]+leaves[k+n+1])/16;
    // Upper surface in the same column, for contact on raised ground.
    map[k*4+3] = Math.min(255,sky[k]*(255/(scale*8)));
  }
  const t = new DataTexture(map,n,n,RGBAFormat);
  t.name = "abode.orchard.horizon";
  t.wrapS = noise.wrapS; t.wrapT = noise.wrapT;
  t.magFilter = noise.magFilter; t.minFilter = noise.minFilter;
  t.generateMipmaps = noise.generateMipmaps;
  t.needsUpdate = true;
  return t;
}

const shelter = /* glsl */ `
  vec3 orchardShade(vec3 base,vec3 p) {
    vec2 q = p.xz-vec2(185.,-1335.);
    vec2 gx = dFdx(q), gy = dFdy(q);
    if (abs(p.y-249.89)>.74 || dot(q,q)>2500.) return base;
    vec2 sky = textureLod(tWetNoise,q/112.+.5,.72).gb;
    mat2 field = mat2(.17,.37,-.49,.31);
    float leaf = textureGrad(tWetNoise,field*q,field*gx,field*gy).r;
    float light = (1.-.89*sky.r)*(1.-.57*sky.g);
    float rim = 1.-smoothstep(47.,50.,length(q));
    return base*(1.+.48*(leaf-.5)*rim)*(1.-(1.-light)*rim*vec3(.93,.87,.76));
  }
`;

// Use the footprint of the overlying rock to darken the soil at its
// foot. A little leaf litter remains on wet, upward-facing shelves.
// Give Low finer oblique fractures where no stone scans are present.
const knolls = /* glsl */ `
  if (vGarden.x>.11 && p.y>237. && p.y<258.) {
    vec2 site = p.xz-vec2(185.,-1335.);
    vec3 cover = textureLod(tGardenNoise,site/112.+.5,.71).gba;
    float column = cover.b*8.+249.93-p.y;
    float shade = smoothstep(.08,1.43,column)*smoothstep(.18,.87,n.y);
    float margin = 1.-smoothstep(48.,50.,length(site));
    float leafShade = cover.g*(1.-smoothstep(250.,252.4,p.y));
    base *= 1.-margin*max(.64*shade,.42*leafShade)*vec3(.97,.84,.72);
    mat3x2 bed = mat3x2(.22,.04, -.08,-.27, .17,-.19);
    mat3x2 cut = mat3x2(-.57,.31, .18,.56, .69,.32);
    float joint = textureGrad(tGardenNoise,bed*p+.086*vec2(fleck,cloud),bed*dx,bed*dy).r;
    float flake = textureGrad(tGardenNoise,cut*p+.117*vec2(cloud,joint),cut*dx,cut*dy).r;
    float moss = smoothstep(.21,.37,vGarden.x);
    float seam = 1.-smoothstep(.014,.081,abs(joint-.46+.23*(flake-.5)));
    float depth = 1.67*(joint-.5)+1.46*(flake-.5)-.26*seam;
    #ifdef CRAG_SHADOW
      depth *= .58;
    #endif
    float crag = clamp(1.+depth,.34,1.77);
    float patchiness = .83+.91*(joint-.45)+.67*(flake-.37);
    vec3 grass = vec3(1.08,1.17,.62)*clamp(patchiness,.52,1.47);
    base *= mix(grass,vec3(crag),moss);
    vec3 rough = vec3(joint-.5,.48-flake,.57*(flake-joint));
    n = normalize(n+moss*(rough-n*dot(n,rough))*.71);
  }
`;

const { slabM:[width,row], offset, jointM } = DETAIL_LOOK.paving;
const wear = /* glsl */ `
  vec3 abodeWalk(vec3 base,vec2 q,vec2 verge) {
    vec2 gx = dFdx(q), gy = dFdy(q);
    vec2 w = max(vec2(.0001),abs(gx)+abs(gy));
    if (verge.y<.4) return base;
    vec2 size = vec2(${width},${row});
    q.x += (1.-mod(floor(q.y/size.y),2.))*size.x*${offset};
    vec2 tile = floor(q/size);
    vec2 d = mod(q,size);
    vec2 edge = min(d,size-d);
    // Integrate the thin mortar joint over each pixel. The old lichen
    // and damp earth survive along the two less travelled margins.
    vec2 full = clamp((${jointM}-edge)/w+.5,0.,1.);
    vec2 back = clamp((-${jointM}-edge)/w+.5,0.,1.);
    vec2 joint = full-back;
    float grout = max(joint.x,joint.y);
    float rim = (1.-abs(verge.x))*verge.y;
    mat2 grain = mat2(.19,-.13,.08,.21);
    float worn = textureGrad(tWetNoise,grain*q,grain*gx,grain*gy).r;
    float splash = textureGrad(tWetNoise,q*.67,gx*.67,gy*.67).r;
    float soil = 1.-smoothstep(.03,.83,rim+.81*(worn-.5)+.52*(splash-.5));
    vec2 hash = fract(tile*vec2(.62896,.3741));
    float hue = fract(dot(hash,hash.yx+vec2(11.02,3.68)));
    float slab = .943+.097*(hue-.5)+.31*(splash-.5)+.18*(worn-.5);
    vec3 stain = mix(vec3(1.),vec3(.62,.66,.48),soil*(.76+.58*worn));
    return base*stain*slab*(1.-.44*grout);
  }
`;

export function* shelterOrchard(root: Object3D, stone: Mesh, plants: Mesh, range: OrchardRange) {
  const ground = new Set<MeshBasicMaterial>();
  const paths = new Set<MeshBasicMaterial>();
  root.traverse(obj => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const mat = mesh.material as MeshBasicMaterial;
    if (mat.isMeshBasicMaterial && mat.userData.detail==="ground"
      && mat.customProgramCacheKey().includes("|terrace-lawn")) ground.add(mat);
    if (mat.isMeshBasicMaterial && mat.userData.detail==="paving"
      && mesh.geometry.attributes.terraceVerge && mesh.geometry.attributes.uv1
      && mat.customProgramCacheKey().includes("|terrace-verge")) paths.add(mat);
  });
  if (!ground.size) return;
  const local = yield* orchardLight(stone,plants,range);
  const receivers = new Set([...ground,...paths]);
  const rock = stone.material as MeshBasicMaterial;
  if (rock.name==="sect.garden.masonry") receivers.add(rock);
  for (const mat of receivers) {
    const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key+"|abode-horizon";
    mat.onBeforeCompile = (shader,renderer) => {
      patch.call(mat,shader,renderer);
      if (mat===rock) {
        shader.uniforms.tGardenNoise = { value:local };
        shader.fragmentShader = shader.fragmentShader.replace("float exposed = max(",
          knolls+"\nfloat exposed = max(");
        return;
      }
      if (!shader.uniforms.tWetNoise) return;
      shader.uniforms.tWetNoise = { value:local };
      if (paths.has(mat)) {
        if (!shader.vertexShader.includes("vSectUv1")) {
          const chart = detailVertexGlsl("paving");
          shader.vertexShader = chart.pars+shader.vertexShader.replace("#include <project_vertex>",
            "#include <project_vertex>\n"+chart.main);
          shader.fragmentShader = "varying vec2 vSectUv1;\n"+shader.fragmentShader;
        }
        shader.fragmentShader = shader.fragmentShader
          .replace("void main() {",wear+"\nvoid main() {")
          .replace("#include <opaque_fragment>",
            "outgoingLight = abodeWalk(outgoingLight,vSectUv1,vVerge);\n#include <opaque_fragment>");
        return;
      }
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {",shelter+"\nvoid main() {")
        .replace("#include <opaque_fragment>",
          "outgoingLight = orchardShade(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
    };
    mat.addEventListener("dispose",() => {
      if (receivers.delete(mat) && !receivers.size) local.dispose();
    });
  }
}
