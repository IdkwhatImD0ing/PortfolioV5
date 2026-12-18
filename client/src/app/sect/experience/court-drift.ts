import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, type Object3D,
} from "three";
import { DETAIL_LOOK } from "@/lib/sect/detail";
import { seededRandom } from "@/lib/sect/travel";
import { cragShadows, CRAG_PARS } from "./crags";
import { prepareBakedMaterial, SECT_LIVE } from "./materials";
import { GATE_POSTS } from "./gate-post-geometry";

// Plum petals, fine stone spalls and a few dry, keeled leaves. Their
// catchments come from the actual obstacles. Most collect in wind shadows
// on the east side. Keep a lightly swept central walk through both gates.
const pigments = [
  [0xd5948e, 0xeca6a2, 0xf7c4bb, 0xaa7160, 0xc67875],
  [0x7e7661, 0x918b79, 0xd8d0bd, 0x675e52, 0xbcb09f],
  [0x663f15, 0x8a552a, 0x8e613b, 0x58432c, 0x725733],
].map(group => group.map(rgb => new Color(rgb)));

type Pile = { x: number; z: number; spread: number; count: number; chips: number };

function catches(r: () => number) {
  const list: Pile[] = [];
  const add = (x: number, z: number, spread: number, count: number, chips = .3) =>
    list.push({ x, z, spread, count, chips });
  for (const [x] of GATE_POSTS) {
    add(x + 1.12, 12 + r()-.45, .42, 27, .42);
    add(x + r()-.54, 10.89, .49, 15);
    add(x + .51, 13.15, .43, 13);
    add(x - 1.19, 11.4 + r(), .36, 6, .68);
    add(x + 1.36, 15.14, .83, 15, .61);
  }
  for (const side of [-1,1]) {
    for (const z of [20, -2, -14]) {
      add(side*8+.62,z+.26,.34,16);
      add(side*8-.49,z+.32,.41,7,.67);
    }
    add(side*10.6+.6,31.49,.5,18);
    add(side*10.6+1.08,30.38,.51,21);
    add(side*16.3,24.94,.79,29);
    for (let j=0; j<9; j++) {
      add(side*(17.45+r()*1.69), -22+r()*54, 1.2, side>0?23:14,.2);
      add(side*(4.37+r()*.92), -24-r()*11.4, .76, 11);
    }
    for (let i=0; i<37; i++) {
      const x = side*(2.8+r()*13);
      add(x,-22+r()*55, .41+r(), 3+Math.floor(r()*6), .22);
    }
  }
  // A few wisps that made it through the opening.
  for (let i=0; i<26; i++) add((r()-.5)*10,-23+r()*55,.7,3,.18);
  return list;
}

function open(x: number,z: number) {
  const a = Math.abs(x);
  if (a>19.18 || z>33.75 || z< -35.68 || (a>5.46 && z< -23.1)) return false;
  if (Math.abs(Math.hypot(x,z-23)-5)<.68) return false;
  if (Math.abs(a-10.6)<1.07 && Math.abs(z-30)<1.37) return false;
  if (Math.abs(a-16)<2.94 && Math.abs(z-22)<2.99) return false;
  for (const [col] of GATE_POSTS) {
    if (Math.abs(x-col)<1.03 && Math.abs(z-12)<1) return false;
    if (Math.abs(x-col)<.38 && Math.abs(z-13.2)<.87) return false;
  }
  return Math.hypot(a-8, Math.min(Math.abs(z+2),Math.abs(z+14),Math.abs(z-20)))>.67;
}

function batch(shade: boolean) {
  const vertices: number[] = [], colors: number[] = [], centres: number[] = [], faces: number[] = [];
  return {
    draw(x: number,z: number,cs: number,sn: number,size: number,breadth: number,k: number,c: Color,fade: number,tip: number) {
      const start = vertices.length/3;
      function add(u: number, v: number, h: number, light: number) {
        vertices.push(x+cs*u-sn*v,40+h,z+sn*u+cs*v);
        colours(c,light*fade);
        centres.push(x,z);
      }
      function colours(c: Color, level: number) {
        for (const comp of [c.r,c.g,c.b]) colors.push(Math.round(Math.min(1,comp*level)*255));
      }
      const w = size*breadth;
      if (shade) {
        const dx = size*.19*cs-size*.04*sn;
        const dz = -size*.19*sn-size*.04*cs;
        add(-size*1.22+dx,dz,.001,1);
        add(dx,-w*1.08+dz,.001,1);
        add(size*1.32+dx,dz,.001,1);
        add(dx,w*1.22+dz,.001,1);
        faces.push(start,start+1,start+2, start,start+2,start+3);
        return;
      }
      // All four sides dip to the stone. The folded leaf meets the
      // floor on its keel, the fractured marble chip stands a little proud.
      const h = size*(k===0?.16:k===1?.62:.23);
      add(-size,0,.0016,.49);
      add(-.14*size,-w,h*.38+.001,.81);
      add(size, -.38*w, tip*h+.002,.92);
      add(size*.71,w*.7,h*.32+.001,1.03);
      add(-.27*size,w,.002,.63);
      add(.075*size,0,(k===2?.07:1)*h+.001,1.23);
      for (let j=0; j<5; j++) faces.push(start+5,start+(j+1)%5,start+j);
    },
    finish() {
      const g = new BufferGeometry();
      g.setAttribute("position",new BufferAttribute(new Float32Array(vertices),3));
      g.setAttribute("color",new BufferAttribute(new Uint8Array(colors),3,true));
      g.setAttribute("centre",new BufferAttribute(new Float32Array(centres),2));
      g.setIndex(faces);
      g.computeBoundingSphere();
      return g;
    },
  };
}

export function courtGeometry() {
  const r = seededRandom(55734);
  const [sx,sy] = DETAIL_LOOK.paving.slabM;
  const organic = batch(false), shadow = batch(true);
  for (const pile of catches(r)) {
    for (let n=0; n<pile.count; n++) {
      const u=(r()+r()+r()-1.5)*pile.spread;
      const v=(r()+r()+r()-1.5)*pile.spread;
      let x=pile.x+u+.43*v, z=pile.z+v;
      const k=r()<pile.chips?1:r()<.72?0:2;
      // Follow Blender's second UV exactly. The seams of the even
      // rows are displaced half a brick. The far landing uses it too.
      if (n%6) {
        const shift = Math.floor((z+1)/sy)%2===0?sx*DETAIL_LOOK.paving.offset:0;
        const jx = Math.round((x+shift)/sx)*sx-shift;
        const jz = Math.round((z+1)/sy)*sy-1;
        const q = (r()-.5)*(k===1?.069:.146);
        if (Math.abs(jx-x)<Math.abs(jz-z)) x=jx+q;
        else z=jz+q;
      }
      if (!open(x,z)) continue;
      const angle = k===2 ? -.25+r()*2.2 : r()*Math.PI*2;
      const size = (k===1?.026:k===0?.037:.068)*(.56+.92*r());
      const c = pigments[k][Math.floor(r()*pigments[k].length)];
      const width = (.73+.42*r())*(k===2?.29:k===0?.73:.58);
      const spec = [x,z,Math.cos(angle),Math.sin(angle),size,width,k,c,.75+r()*.41,r()] as const;
      organic.draw(...spec);
      shadow.draw(...spec);
    }
  }
  return [organic.finish(),shadow.finish()];
}

export function addCourtDrift(root: Object3D) {
  if (typeof window !== "undefined" && /[?&](?:court|drift)=0\b/.test(location.search)) return;
  const [petals,shade] = courtGeometry();
  for (const shadow of [false,true]) {
    const mat = new MeshBasicMaterial({
      name: shadow ? "gate.leafShade" : "gate.drift",
      side: DoubleSide, vertexColors: !shadow,
      transparent: shadow, opacity: shadow?.39:1, depthWrite: !shadow,
      color: shadow?0x231524:0xffffff,
    });
    mat.forceSinglePass = true;
    prepareBakedMaterial(mat);
    const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key+"|court-drift"+Number(shadow);
    mat.onBeforeCompile = (shader,renderer) => {
      patch.call(mat,shader,renderer);
      shader.vertexShader = "attribute vec2 centre;\n" + shader.vertexShader.replace("#include <begin_vertex>",
        `#include <begin_vertex>
        float reach = length(vec3(centre.x,40.,centre.y)-cameraPosition);
        float keep = 1.-smoothstep(23.,50.,reach);
        transformed.xz = mix(centre,transformed.xz,keep);
        transformed.y = 40.+(transformed.y-40.)*keep;`);
      if (shadow) return;
      Object.assign(shader.uniforms,cragShadows(SECT_LIVE));
      shader.fragmentShader = shader.fragmentShader.replace("void main() {","#define CRAG_SHADOW\n"+CRAG_PARS+"\nvoid main() {")
        .replace("#include <opaque_fragment>",`
          float shade = cragUmbra(vSectWorld,vec3(.52,.847,-.1));
          outgoingLight *= mix(vec3(1.04,.94,.8),vec3(.32,.39,.51),shade);
          #include <opaque_fragment>`);
    };
    const mesh = new Mesh(shadow?shade:petals,mat);
    mesh.name = mat.name;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
}
