import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Scene } from "three";
import { GATE_PENDANTS, GATE_SHADE_Z } from "./gate-bay-geometry";
import { GATE_POSTS } from "./gate-post-geometry";

// Reduced silhouette for the frosted image in the marble. The real pass
// spends most of its time below a pixel. Keep objects down to the size of
// a lamp, and the major light and shade breaks along each shaft. The eye
// and the clipping plane are still those of the moving reflected camera.
type Light = readonly [number,number,number];
const dark: Light = [.013,.019,.018];
const edge: Light = [.096,.103,.087];
const shade: Light = [.205,.21,.194];
const stone: Light = [.61,.478,.345];
const timber: Light = [.15,.018,.008];
const sun: Light = [.68,.102,.038];
const silk: Light = [1.72,.74,.246];
const brass: Light = [.42,.19,.035];

export function courtModel() {
  const pos: number[] = [], rgb: number[] = [], index: number[] = [];
  function ring(x: number, y: number, z: number, w: number, d: number, color: Light, sides: number, lit?: Light) {
    for (let i=0; i<sides; i++) {
      const angle=(i+.5)*Math.PI*2/sides;
      const k=sides===4?Math.SQRT2:1;
      const dx=Math.cos(angle), dz=Math.sin(angle);
      pos.push(x+w*dx*k,y,z+d*dz*k);
      if (lit) {
        const mix = Math.max(.0,-.945*dx+.307*dz);
        for (let j=0;j<3;j++) rgb.push(color[j]+mix*(lit[j]-color[j]));
      } else rgb.push(...color);
    }
  }
  // Square, octagonal or turned profiles, closed underneath and at the top.
  type Step = [number,number,number,Light,Light?];
  function turn(x: number,z: number,sides: number,steps: Step[]) {
    const start = pos.length/3;
    for (let b=0;b<steps.length;b++) {
      const [y,w,d,col,lit] = steps[b];
      ring(x,y,z,w,d,col,sides,lit);
      if (b===0) continue;
      for (let i=0;i<sides;i++) {
        const a=start+sides*(b-1);
        const j=(i+1)%sides;
        index.push(a+i,a+i+sides,a+j,a+j,a+i+sides,a+j+sides);
      }
    }
    for (let i=2;i<sides;i++) {
      const end=start+(steps.length-1)*sides;
      index.push(start,start+i-1,start+i,end,end+i,end+i-1);
    }
  }
  function block(x:number,z:number,y:number,w:number,d:number,h:number,color:Light,lit?:Light) {
    turn(x,z,4,[[y,w,d,color,lit],[y+h,w,d,color,lit]]);
  }
  for (const [x,h] of GATE_POSTS) {
    // Both skirts reach the same line as the real stone on the paving.
    // Two drum seats share one profile through the middle of the pier.
    turn(x,12,4,[
      [40,1.157,1.157,edge,shade],[40.16,1.149,1.149,shade,stone],
      [40.41,.94,.94,shade,stone],[41.63,.88,.88,shade,stone],
      [41.93,1.048,1.048,shade,stone],[42.08,.91,.91,shade,stone],
    ]);
    turn(x,12,4,[
      [40,.345,2.3775,edge,shade],[40.176,.345,2.3775,shade,stone],
      [40.26,.307,2.33,edge,stone],[40.71,.266,2.29,shade,stone],
      [40.97,.14,2.26,shade,stone],[41.31,.14,1.68,shade,stone],
      [41.734,.226,1.784,shade,stone],[42.13,.224,1.68,shade,stone],
      [42.51,.15,1.168,edge,stone],
    ]);
    const neck = Math.abs(x)<8.955?51.52:48.88;
    turn(x,12,12,[
      [42.09,.8,.8,edge],[42.59,.72,.72,dark],[42.7,.72,.72,brass],
      [42.78,.65,.65,timber,sun],[neck-.62,.65,.65,timber,sun],
      [neck-.6,.7,.7,brass],[neck-.5,.7,.7,dark],[neck,.69,.69,edge],
      [neck+.06,.63,.63,timber,sun],[39+h,.628,.628,timber],
    ]);
  }
  for (const [x,y,k] of GATE_PENDANTS) {
    const r=.521*k;
    turn(x,GATE_SHADE_Z,10,[
      [y-k*2.19,.06,.06,timber],[y-k*1.76,.18,.18,dark],
      [y-k*1.66,r*.66,r*.66,brass],[y-k*1.25,r,r,silk],
      [y-k*.95,r*.63,r*.63,brass],[y-k*.8,.15,.15,dark],
    ]);
  }
  for (const [x,y,w,d] of [[0,54.94,7.63,3.14],[-8.955,51.52,3.16,2.51],
    [8.955,51.52,3.16,2.51],[-13.05,48.88,2.93,2.01],[13.05,48.88,2.93,2.01]]) {
    const top = x===0?60.3:y+4.97;
    block(x,12,y,w,.58,top-y,dark);
    block(x,12,top-.41,w+1.35,d,.43,dark);
    turn(x,12,4,[[top,w+1.28,d,dark],[top+1.91,w-.38,.28,edge]]);
  }
  for (const sign of [-1,1]) {
    // Secondary gateway.
    turn(sign*4.17,-38.5,8,[[40,.41,.41,stone],[41.34,.31,.31,edge],
      [41.38,.226,.226,timber,sun],[47.35,.226,.226,timber]]);
    for (const z of [20,-2,-14]) {
      const x=sign*8;
      turn(x,z,8,[
        [40,.6745,.6745,edge],[40.09,.629,.629,shade,stone],
        [40.33,.43,.43,dark],[41.42,.22,.22,edge],
        [41.59,.4,.4,dark],[41.68,.24,.24,silk],[42.39,.24,.24,silk],
        [42.43,.53,.53,dark],[43.17,.055,.055,dark],
      ]);
    }
    // Lions, blades and hanging pennants.
    block(sign*10.6,30,40,.87,1.21,1.68,shade,stone);
    turn(sign*10.6,30,8,[[41.68,.77,1.16,shade,stone],[43.24,.77,.89,shade,stone],[44.43,.51,.55,shade,stone]]);
    turn(sign*16,22,8,[[40,2.84,2.84,edge],[43,2.84,2.84,dark]]);
    block(sign*16,22,43,sign===1?1.16:.56,.14,13,sign===1?dark:shade);
    block(sign*16,22,56,1.78,.38,.44,brass);
    block(sign*16,22,56,.31,.31,9,dark);
    for (const z of [30,20,0,-14]) block(sign*18.19,z,45,.87,.094,8,
      z===30||z===0?timber:[.014,.092,.088]);
    block(sign*19.67,5,40,.1,29,1.08,shade,stone);
    block(sign*13,-23.68,40,7,.1,1.08,shade,stone);
  }
  block(0,-38.5,45.86,4.62,.55,1.55,dark);
  turn(0,-38.5,4,[[47.39,5.77,1.68,dark],[49.28,4,.15,edge]]);

  const g = new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(new Float32Array(pos),3));
  g.setAttribute("color",new BufferAttribute(new Float32Array(rgb),3));
  g.setIndex(index);
  const mat = new MeshBasicMaterial({vertexColors:true,side:DoubleSide,fog:false,toneMapped:false});
  const mesh = new Mesh(g,mat);
  mesh.name = "gate.slab-reflection";
  mesh.matrixAutoUpdate=false;
  const scene = new Scene();
  scene.add(mesh);
  return {scene,mesh,dispose(){g.dispose();mat.dispose();}};
}
