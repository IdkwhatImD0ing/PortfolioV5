import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, Uint8BufferAttribute, Vector3,
} from "three";
import { seededRandom } from "@/lib/sect/travel";
import { WIND_GLSL } from "@/lib/sect/wind";
import { prepareBakedMaterial } from "./materials";

const tau = Math.PI * 2;

// Three flowering spurs and a strip of furrowed bark in one atlas. Each
// triangular spur begins at the apex of its triangle, attached to real wood.
function blossomMap() {
  const width = 512;
  const data = new Uint8Array(width * width * 4);
  const random = seededRandom(178);
  data.fill(184);
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  function spot(x: number, y: number, r: number, v: number, bud = false) {
    for (let j = Math.ceil(y-r); j <= y+r; j++) {
      for (let i = Math.ceil(x-r); i <= x+r; i++) {
        if ((i-x)**2 + (j-y)**2 > r*r) continue;
        const k = (i+j*width)*4;
        data[k] = v;
        data[k+1] = bud ? .83*v : v;
        data[k+2] = bud ? .94*v : v;
        data[k+3] = 255;
      }
    }
  }
  for (let variant = 0; variant < 3; variant++) {
    const x = (variant%2)*256 + 128, y = (variant>>1)*256 + 12;
    const phase = random()*tau;
    const stem = (t: number) => x + t*(Math.sin(phase+t*6)*11-9);
    for (let i = 0; i < 217; i++) spot(stem(i/216),y+i,2.7-i*.008,21);
    for (let j = 0; j < 11; j++) {
      const a = .08+.067*j, len = .94-a;
      const bend = (j%2 ? 1 : -1)*(22 + random()*61)*Math.sin(Math.PI*a);
      const h = len*(.56+.43*random());
      const cx = (t: number) => stem(a) + bend*t + Math.sin(t*7+j)*t*5;
      const cy = (t: number) => y+216*(a+t*h);
      for (let i = 0; i < 96; i++) spot(cx(i/96),cy(i/96),1.9-i*.009,25);
      for (let i = 0; i < 15-variant*3; i++) {
        const t = random();
        const px = cx(t) + 21*(random()-.5), py = cy(t)+13*(random()-.5);
        const size = 2.4+random()*4.4;
        const v = 112 + 126*random();
        for (let k = 0; k < 5; k++) {
          const b = i + k*tau/5;
          spot(px + size*Math.cos(b), py + size*Math.sin(b), size*.83, v+16*Math.sin(b), true);
        }
        spot(px,py,size*.53,71);
      }
    }
  }
  // Uneven interlocking scales and short horizontal lenticels on the trunk.
  const furrows = Float32Array.from({ length: 282 }, () => random());
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x+12+5*Math.sin(.039*y+.053*x)+3*Math.sin(.12*y+.14*x);
      const v = 67+107*furrows[Math.floor(u)]+59*furrows[Math.floor(u*.19)]+21*random();
      const i = (x+256 + (256+y)*width)*4;
      data[i] = data[i+1] = data[i+2] = v;
      data[i+3] = 255;
    }
  }
  for (let i = 0; i < 223; i++) {
    const x = 268+random()*231, y = 262+random()*242;
    const r = 2+8*random();
    for (let j = -r; j < r; j++) spot(x+j,y+.1*j,.8,random()*167+88);
  }
  const map = new DataTexture(data, width, width);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Contiguous rings follow the spine of each limb. The three trees share a
 * single cutout draw. The structural random stream is independent of LOD. */
export function gatePlums(low: boolean, time = { value: 0 }) {
  const random = seededRandom(89665), bloom = seededRandom(92);
  const xyz: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = [];
  const axis = new Vector3(), right = new Vector3(), up = new Vector3();
  function limb(path: Vector3[], radii: number[], sides: number, shade: number) {
    const phase = random()*tau;
    const last = path.length-1;
    for (let j = 0; j <= last; j++) {
      axis.subVectors(path[Math.min(j+1,last)], path[Math.max(j-1,0)]).normalize();
      if (j === 0) right.set(0,0,1).cross(axis).normalize();
      else right.addScaledVector(axis,-right.dot(axis)).normalize();
      up.crossVectors(right,axis);
      const p = path[j], offset = xyz.length/3;
      for (let i = 0; i <= sides; i++) {
        const a = phase + tau*i/sides + .14*Math.sin(1.72*j);
        const x = Math.cos(a), y = Math.sin(a);
        const dx = x*right.x+y*up.x, dy = x*right.y+y*up.y, dz = x*right.z+y*up.z;
        const r = radii[j]*(1+.092*Math.sin(3*a+.55*j)+.067*Math.sin(5*a+1.9*j));
        const sun = Math.max(0,-.92*dx+.22*dy+.26*dz);
        const fill = .85+.38*dy;
        const lit = sun*sun*shade*(.79+.21*Math.cos(a*3+j));
        xyz.push(p.x+r*dx,p.y+r*dy,p.z+r*dz);
        rgb.push(7*fill+39*lit,5*fill+21*lit,5*fill+11*lit);
        uv.push(.53+.44*i/sides,.53+.44*j/last);
        if (i < sides && j > 0) {
          const v = offset+i, u = v-sides-1;
          indices.push(u,v,u+1,u+1,v,v+1);
        }
      }
    }
  }

  // Fine ascending shoots. Flowers follow nodes on the wood and leave gaps
  // along the stem. Branches in deep shade carry fewer pale open petals.
  function spurs(base: Vector3, tip: Vector3, size: number, exposure: number, angle: number) {
    const count = low ? 19 : 41;
    const side = Math.cos(angle), depth = Math.sin(angle);
    for (let i = 0; i < count; i++) {
      const t = Math.sqrt(bloom());
      const x = base.x+(tip.x-base.x)*t, y = base.y+(tip.y-base.y)*t, z = base.z+(tip.z-base.z)*t;
      const a = angle + (bloom()-.5)*4.6;
      const lean = .26+.78*bloom();
      const reach = size*(low?1.34:1)*(.29+.82*bloom());
      const dx = .36*side+Math.cos(a)*lean, dz = .36*depth+Math.sin(a)*lean;
      const rise = (1.22-.56*lean) * (.48+.81*bloom());
      const tx = x+reach*dx, ty = y+reach*rise, tz = z+reach*dz;
      const width = reach*(.28+.27*bloom()), turn = a+1.57+(bloom()-.5)*1.8;
      const sx = Math.cos(turn)*width, sy = width*(bloom()-.5), sz = Math.sin(turn)*width;
      const light = exposure*(.39+.55*bloom() + .46*t - .28*dx + .13*dz);
      const variant = Math.floor(3*bloom()), u = (variant%2)*.5, v = (variant>>1)*.5;
      const index = xyz.length/3;
      xyz.push(x,y,z,tx-sx,ty-sy,tz-sz,tx+sx,ty+sy,tz+sz);
      uv.push(u+.25,v, u,v+.5, u+.5,v+.5);
      for (const b of [.27,.82,1.25]) {
        const k = Math.max(0,Math.min(1,light*b));
        const pink = k*k*(.27+.73*bloom());
        rgb.push(21+234*k,4+162*pink,10+151*pink);
      }
      indices.push(index,index+1,index+2);
    }
  }
  function tree(x: number, y: number, z: number, s: number, lean: number) {
    const point = (dx: number,dy: number,dz: number) => new Vector3(x+dx*s*lean,y+s*dy,z+s*dz);
    const spine = [
      point(.19,-1.36,-.21), point(0,-.07,.04), point(-.29,.61,.22), point(-.25,1.12,.27),
      point(-.64,1.78,.23), point(-.53,2.25,.38), point(.09,2.69,.33),
      point(.31,3.11,.11), point(.19,3.42,-.18), point(.63,4.12,-.38),
    ];
    limb(spine,[.53,.48,.37,.34,.31,.26,.212,.185,.145,.082].map(r=>s*r),low?6:9,.89);
    for (let i = 0; i < 5; i++) {
      const a = i*2.4+lean;
      const u = Math.cos(a), v = Math.sin(a);
      limb([spine[2],point(.54*u,.09,.68*v),point(1.14*u,-.15,.87*v),point(1.54*u,-.54,1.52*v)],
        [.164*s,.152*s,.087*s,.02*s],4,.56);
    }
    for (let i = 0; i < 7; i++) {
      const origin = spine[i+3];
      const angle = i*2.39+lean;
      const reach = s*(2.65-i*.27)*(.82+.36*random());
      const offset = (p: Vector3, a: number, r: number, dy: number) =>
        new Vector3(p.x+Math.cos(a)*r,p.y+s*dy,p.z+Math.sin(a)*r);
      const mid = offset(origin,angle-.39,.4*reach,.42+.16*i);
      const elbow = offset(origin,angle,.79*reach,.28+.15*i+.4*random());
      const end = offset(origin,angle+.12,reach,.6+.2*i+.61*random());
      const r = s*(.174-.014*i);
      limb([origin,mid,elbow,end],[r,r*.81,r*.65,r*.43],low?4:6,.71);
      for (let j = -1; j <= 1; j++) {
        const a = angle+j*.91+.49*random();
        const run = s*(1.05+1.08*random());
        const start = j === -1 ? mid : j === 0 ? end : elbow;
        const fork = offset(start,a,run,.41+random()*1.27);
        const bend = offset(start,a+.38,.63*run,.33*(fork.y-start.y)/s);
        limb([start,bend,fork],[s*.067,s*.046,s*.024],4,.77);
        const light = (.47+.32*random()+i*.046)*(1.-.38*Math.cos(a));
        for (let k = 0; k < 4; k++) {
          const b = a+(k-1.5)*1.03;
          const from = k === 0 ? bend : fork;
          const tip = offset(from,b,s*(.39+.93*random()),random()*1.36-.45);
          const node = offset(from,b-.29,.5*from.distanceTo(tip),.48*(tip.y-from.y)/s);
          const rad = s*(.023+.014*random());
          if (low) limb([from,tip],[rad,s*.007],3,.79);
          else limb([from,node,tip],[rad,.59*rad,s*.007],3,.79);
          spurs(from,tip,s*(.48+.52*random()),light,b);
        }
      }
    }
  }
  tree(-25.8,39.8,36,1.32,1);
  tree(23.4,39.8,39,1.04,-1.2);
  tree(-16,19.4,66,.84,-1);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new Uint8BufferAttribute(rgb, 3, true));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({
    name: "plum.blossom", vertexColors: true, side: DoubleSide, map: blossomMap(), alphaTest: 0.32,
    alphaToCoverage: true,
  });
  prepareBakedMaterial(material);
  const aa = { value: true };
  material.onBeforeRender = renderer => {
    aa.value = (renderer.getRenderTarget()?.samples ?? 1) > 0;
  };
  const patch = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "|plum2";
  material.onBeforeCompile = (shader, renderer) => {
    patch.call(material, shader, renderer);
    shader.uniforms.uPlumTime = time;
    shader.uniforms.uPlumAA = aa;
    // Only the two ends of the flowering spurs move. All spur bases and
    // every vertex inside the bark patch retain their exact attachment.
    shader.vertexShader = WIND_GLSL + "uniform float uPlumTime;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
      float tip = step(.49,uv.y) * step(.49,abs(fract(uv.x*2.) - .5))
                * (1. - step(.52,uv.x)*step(.52,uv.y));
      float gust = sectGust(position,uPlumTime);
      float wave = sin(dot(position,vec3(1.7,.63,.96)) + 3.1*uPlumTime);
      transformed.xz += tip*(vec2(-.02,.096)*gust + vec2(.034,.021)*(.33+gust)*wave);`,
    );
    shader.fragmentShader = "uniform bool uPlumAA;\n" + shader.fragmentShader.replace(
      "#include <alphatest_fragment>", /* glsl */ `
      vec2 a = dFdx(vMapUv), b = dFdy(vMapUv);
      float span = dot(a,a)+dot(b,b);
      float aspect = span / max(abs(a.x*b.y-a.y*b.x),1e-9);
      float wood = step(.51,vMapUv.x)*step(.51,vMapUv.y);
      float edge = smoothstep(7.,19.,aspect)*smoothstep(.005,.053,span);
      float coverage = diffuseColor.a * (1.-.91*edge*(1.-wood));
      float band = clamp(fwidth(diffuseColor.a)*.63,.17,.31);
      if (uPlumAA) {
        diffuseColor.a = smoothstep(alphaTest-band,alphaTest+band,coverage);
        if (diffuseColor.a < .04) discard;
      } else if (coverage < alphaTest) discard;`,
    );
  };
  const mesh = new Mesh(geometry, material);
  mesh.name = "gate.plums";
  return mesh;
}
