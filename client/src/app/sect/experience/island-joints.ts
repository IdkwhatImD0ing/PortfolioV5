import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import type { Crag } from "@/lib/sect/karst";
import { seededRandom, seedOf } from "@/lib/sect/travel";
import { backdropTile } from "./island-atlas";

function cragTurn(c: Crag, i: number) {
  return Math.sin(i * 2.4) * (c.dip === undefined ? .43 : .21)
    + (i % 2 && c.dip === undefined ? Math.PI : 0);
}

// The offline visibility bake uses the exact shears and angles of the
// instanced rock. The index is local to its own sector.
export function cragTransform(matrix: Matrix4, c: Crag, i: number) {
  const x = Math.cos(c.angle), z = Math.sin(c.angle);
  // Local -Y travels down and out. Turn the faults around the vertical
  // between adjacent outcrops, keeping the foot embedded in the slope.
  const a = c.angle + cragTurn(c, i);
  const lean = c.lean ?? Math.cos(i * 3.6) * c.width * (c.lip ? .43 : .76);
  const s = Math.sin(a), t = Math.cos(a);
  matrix.set(
    t * c.depth, -x * c.spread + z * lean, -s * c.width, c.x,
    0, c.height, c.dip ?? 0, c.y,
    s * c.depth, -z * c.spread - x * lean, t * c.width, c.z,
    0, 0, 0, 1,
  );
}

// Local x is the outward normal of a bed, z runs along its face.
// A short chipped rim, a bench of softer rock and a second fracture
// near the tip. Each column cuts across the beds at a different height.
// The small mesh preserves the outer limits of the rim and foot.
const section = [
  [.94,-.58,.17], [.86,.74,-.21], [.18,.97,-.43], [-.77,.72,.08],
  [-.84,-.59,.04], [-.24,-1.03,.34],
] as const;
const beds = [
  // drop, radius, light, lateral fault, moss
  [.038,.92,.91,0,.56],
  [.191,1,.87,.045,.09],
  [.23,.79,.43,-.105,0],
  [.274,.97,.86,-.036,.07],
  [.694,.84,.65,-.079,0],
  [.905,.39,.39,.026,0],
] as const;
export function pendantShape(low:boolean) {
  // On Low take the shared outer corners of both broad ledges and the
  // same three-sided fracture at the foot. Leave the recess for High.
  const full=[0,1,2,3,4,5], square=[0,1,3,4], foot=[0,1,3];
  const rings=[full,full,square,full,full,foot];
  const cuts=low ? [0,4,5] : beds.map((_,i)=>i);
  const points=[0,0,0], tint=[.13,.16,.063], faces:number[]=[], slots=[0];
  let above=0, previous:number[]=[];
  for (const cut of cuts) {
    const [t,r,ao,split,moss]=beds[cut];
    const edge=low && cut!==5 ? square : rings[cut];
    const first=points.length/3;
    const base=1+rings.slice(0,cut).reduce((n,row)=>n+row.length,0);
    for (const lane of edge) {
      slots.push(base+rings[cut].indexOf(lane));
      if (cut===5 && lane===1) {
        points.push(.137,-1,.404);
        tint.push(.061,.054,.052);
        continue;
      }
      const [x,z,shift]=cut===5 && lane===3 ? [-.98,.114,.073] : section[lane];
      const drop=t+shift*Math.min(.134,t,(1-t)*1.59);
      const radius=r*(1+.16*shift-.09*Math.sin(x*8+z*5+drop*11));
      points.push(radius*x+split,-drop,radius*z-.12*split+Math.max(0,t-.54)*.57);
      const lit=ao*(.92+.31*shift);
      tint.push(lit*(.325-.18*moss),lit*(.29-.065*moss),lit*(.27-.202*moss));
    }
    if (!cut) {
      for(let i=0;i<edge.length;i++) faces.push(0,first+(i+1)%edge.length,first+i);
    } else {
      // Walk the two perimeters in order. A missing corner terminates a
      // joint at the nearest surviving vertex across the bedding plane.
      const m=previous.length, n=edge.length;
      let a=0,b=0;
      while(a<m || b<n) {
        const u=above+a%m, v=first+b%n;
        if (b===n || (a<m && (previous[a+1] ?? section.length)<=(edge[b+1] ?? section.length))) {
          a++;
          faces.push(u,above+a%m,v);
        } else {
          b++;
          faces.push(u,first+b%n,v);
        }
      }
    }
    above=first;
    previous=edge;
  }
  faces.push(above,above+1,above+2);
  const g=new BufferGeometry();
  g.setAttribute("islandCorner",new Float32BufferAttribute(slots,1));
  g.setAttribute("position",new Float32BufferAttribute(points,3));
  g.setAttribute("color",new Float32BufferAttribute(tint,3));
  g.setIndex(faces);
  // Equal weight per facet. Area weighting lets broad side walls
  // turn the narrow upward-facing ledge normals into the rock.
  const normals=new Float32Array(points.length);
  const a=new Vector3(), b=new Vector3(), c=new Vector3();
  for (let i=0;i<faces.length;i+=3) {
    a.fromArray(points,faces[i]*3);
    b.fromArray(points,faces[i+1]*3).sub(a);
    c.fromArray(points,faces[i+2]*3).sub(a);
    b.cross(c).normalize();
    for (let k=0;k<3;k++) {
      const j=faces[i+k]*3;
      a.fromArray(normals,j).add(b).toArray(normals,j);
    }
  }
  g.setAttribute("normal",new Float32BufferAttribute(normals,3));
  g.normalizeNormals();
  return g;
}

// The far walls only need the first few sprays on a shelf. Keep the
// leading pine on every ledge, including on the smaller mobile mesh.
export function rimPlantCount(c: Crag, low: boolean, sample: number) {
  const limit = Math.abs(c.x)>260 ? (low ? 2 : 3) : (low ? 3 : 5);
  return 2+Math.min(limit,Math.floor(c.width*(.46+.37*sample)));
}

/** Open pine canopies share a wall with scrub instead of a line of poles
 * above the rock. The lower trunk grows out of the joint before turning
 * upwards. Use the two side views of each species on backdrop_cards.
 */
export function islandCrowns(crags:readonly Crag[], low:boolean, packed:boolean) {
  const points:number[]=[], uv:number[]=[], index:number[]=[];
  const matrix=new Matrix4(), root=new Vector3();
  for (const [i,c] of crags.entries()) {
    if (!c.lip) continue;
    cragTransform(matrix,c,i);
    const rand=seededRandom(seedOf("rim"+c.z));
    const count=rimPlantCount(c,low,rand());
    const dx=Math.cos(c.angle), dz=Math.sin(c.angle);
    const turn=cragTurn(c,i), cs=Math.cos(turn), sn=Math.sin(turn);
    for (let j=0;j<count;j++) {
      const pine=j===0 && c.pine;
      const kind=pine ? "pine" : rand()<.067 ? "flower" : "shrub";
      const sample=rand();
      const height=pine ? Math.min(2.31*c.width,5.2+rand()*4.82) :
        Math.min(c.width*1.32,1.38+rand()*3.31);
      const w=height*(pine ? .52 : .7);
      const side=(rand()-.5)*c.width*1.03;
      const lip=pine ? .16 : .34+.39*rand();
      // Keep the roots inside both bevels and above the first recessed bed.
      // Use the rock's full shear so an inclined shelf carries its scrub.
      const across=(side*cs-lip*c.depth*sn)/c.width;
      const along=(lip*c.depth*cs+side*sn)/c.depth;
      const inset=1/Math.max(1,Math.abs(along)/.688,Math.abs(across)/.47);
      const sink=pine ? .031+.062*height/c.height : .044+.34*height/c.height;
      const {x,y,z}=root.set(inset*along,-Math.min(.116,Math.max(.053,sink)),inset*across).applyMatrix4(matrix);
      const angle=rand()*Math.PI;
      const lean=pine ? height*(.12+.3*rand()) : -.06*height;
      for (let k=0;k<2;k++) {
        const a=angle+k*Math.PI/2;
        const cell=backdropTile(kind,sample,k,packed);
        const u=(cell%32)/32, v=Math.floor(cell/32)/21;
        const sx=Math.cos(a)*w, sz=Math.sin(a)*w;
        const rows=pine ? 2 : 1;
        for (let row=0;row<=rows;row++) {
          const t=row===rows ? 1 : row===1 ? .39 : 0;
          const reach=lean*(row===0 ? 0 : row===1 ? .81 : 1);
          const cx=x+dx*reach, cz=z+dz*reach, h=y+t*height;
          const i=points.length/3;
          points.push(cx-sx,h,cz-sz,cx+sx,h,cz+sz);
          const vt=v+(63-62*t)/1344;
          uv.push(u+1/2048,vt,u+63/2048,vt);
          if (row) index.push(i-2,i-1,i+1, i-2,i+1,i);
        }
      }
    }
  }
  ledgePines(crags[0].x>0,points,uv,index,packed,low);
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(points,3));
  g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  g.setIndex(index);
  return g;
}
// Closest ledges, from the actual tree-card roots on gate.A1. The two
// faces of a branch cluster use different sprites. In front of the broad
// canopies, keep an open path through the peach to the sky beyond.
const PINES = [
  // base x,y,z; height; horizontal displacement at the crown
  [-140.55,41.1,1.57,7.8,-.4,-2.78], [-137.3,41.2,5.45,5.81,2.37,-1.14],
  [-135.5,41.1,10.88,10.3,2.6,1.8], [-139.53,41.2,18.51,7.21,.38,3.63],
  [-149,41.1,5,11.4,-1.6,-2.3], [-141,41.15,13.5,4.4,1,-1.1],
  [-176,123.9,37.1,6.97,1.53,-3.11], [-172.3,123.8,44,4.42,1.7,.64],
  [108.5,47.26,-86.35,4.86,-1.25,1.31], [112.3,47.24,-84.6,3.76,.67,1.62],
  [246,14.18,8.7,4.72,-1.96,.77], [264,13.42,9.3,5.81,1,1.48],
  // The western shelf is seen from both ends of the bridge. These
  // roots intersect the narrower Low ledges as well as the upper bevel.
  [-449,83.1,-164,5.1,1.1,4.3], [-447,113.2,-149,5.71,.1,2.5],
  [-434.7,151.8,-205.8,5.2,1.2,-2.7], [-437,127.85,-215.1,5.4,1,-3.1],
  [-310,93.37,136.3,6.6,1.1,4.6], [-321.8,144,7.9,4.3,.9,1.2],
  // Young trees growing from the shelves on the Mirror wall. These
  // have fewer branches and brighter new growth above the lower scrub.
  [-173.81,133.7,-245.55,6.2,2.2,-1.45,true], [-161.32,126.1,-225.92,7.1,3.6,1.8,true],
  [-175.37,152.38,-214.14,7.6,2.2,3.4,true], [-153.6,88.42,-208.74,6.9,2.4,1.8,true],
  [-161,158.76,-233.51,5.8,3.2,-.95,true], [-165.75,116.91,-235.55,6.6,3.48,-.6,true],
  [-176.97,234.5,-217.75,7.5,-1.3,2.52,true], [-164.35,176.38,-224.53,6.4,2.31,.58,true],
] as const;

function ledgePines(east:boolean, points:number[], uv:number[], index:number[], packed:boolean, low:boolean) {
  const rand=seededRandom(3431);
  const up=new Vector3(0,1,0);
  // Three-sided stems follow the elbows of each wind-grown pine.
  // The centre of tile 323 is opaque dark umber all the way to mip 3.
  function stem(path:Vector3[], width:number) {
    for (let i=0;i<path.length;i++) {
      const a=path[i], base=points.length/3;
      if (i===path.length-1) {
        // The end of a twig sits inside its spray. Close to a single tip.
        points.push(a.x,a.y,a.z);
        uv.push(224/2048,672/1344);
        index.push(base-3,base-2,base, base-2,base-1,base, base-1,base-3,base);
        break;
      }
      const d=path[i+1].clone().sub(path[Math.max(i-1,0)]).normalize();
      const u=d.clone().cross(up).normalize(), v=d.clone().cross(u);
      const radius=width*(1-.68*i/(path.length-1));
      for (let k=0;k<3;k++) {
        const t=k*2*Math.PI/3;
        const p=a.clone().addScaledVector(u,radius*Math.cos(t)).addScaledVector(v,radius*Math.sin(t));
        points.push(p.x,p.y,p.z);
        uv.push(224/2048,672/1344);
        if (i) {
          const x=base+k, y=base+(k+1)%3;
          index.push(x-3,y-3,x,y-3,y,x);
        }
      }
    }
  }
  function spray(p:Vector3, r:number, angle:number, young=false, twig=false) {
    const h=r*(.37+.28*rand());
    for (let i=0;i<2;i++) {
      const cell=young ? backdropTile("tree",rand(),2,packed) : backdropTile("crown",rand(),0,packed);
      const u=(cell%32)/32, v=Math.floor(cell/32)/21;
      const a=angle+i*1.54;
      const x=r*Math.cos(a), z=r*Math.sin(a), dy=h*(rand()-.5)*1.26;
      // Keep the main crowns crossed on both tiers. Preserve the
      // remaining branch angles when skipping the tiny side views.
      if (low && twig && i) continue;
      const first=points.length/3;
      for (const [side,top] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const w=side*(1-.09*top);
        points.push(p.x+x*w,p.y+h*top+dy*side,p.z+z*w);
        uv.push(u+(32+31*side)/2048,v+(32-31*top)/1344);
      }
      index.push(first,first+1,first+2,first,first+2,first+3);
    }
  }
  for (const [x,y,z,h,dx,dz,young] of PINES) {
    if (east !== (x>0)) continue;
    const bend=(t:number,k:number,b:number)=>new Vector3(x+dx*k-dz*b,y+h*t,z+dz*k+dx*b);
    const tree=young ? [bend(-.056,0,0),bend(.35,.37,-.09),bend(.63,.62,.08),bend(.91,1,0)]
      : [bend(-.056,0,0),bend(.26,.15,-.08),bend(.43,.47,.08),
        bend(.56,.38,.13),bend(.76,.84,-.03),bend(.91,1,0)];
    for (let j=1;j<tree.length;j++) {
      const a=Math.atan2(dz,dx)+2.4*j+.39*rand();
      const limb=(along:number,side:number,rise:number)=>tree[j].clone().addScaledVector(
        new Vector3(along*Math.cos(a)-side*Math.sin(a),rise,along*Math.sin(a)+side*Math.cos(a)),h);
      const b=j===tree.length-1 ? .06 : .21+.19*rand();
      const crown=limb(b,.04,.061);
      if (j===tree.length-1) {
        // Keep the main leader wide enough to reach through the last
        // crown. Tapering twice leaves a subpixel break against the sky.
        stem([...tree,crown.clone().addScaledVector(up,.046*h)],.039*h);
      } else if (young) {
        stem([tree[j],crown],.023*h);
      } else {
        stem([tree[j],limb(.43*b,-.047,.007),crown],.021*h);
      }
      spray(crown,h*((young ? .27 : .163)+.086*rand()),a,young);
      spray(limb(.65*b,.089,.096),(young ? .223 : .156)*h,a+.7,young,true);
      if (j%2) spray(limb(.86*b,-.087,.047),(young ? .18 : .131)*h,a-.4,young,true);
    }
    if (young) continue;
    // Sprays of scrub mask the cuts at the root, leaving daylight in
    // between. Each grows on the actual shelf at this tree.
    spray(bend(.044,0,.075),h*.204,rand()*6);
    spray(bend(.109,.16,-.16),h*.179,rand()*6);
  }
}
