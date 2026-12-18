/**
 * Alpine ice for the east half of Ice-Fire Island. Called from pack-island.
 * Work in world metres on the exported rock and cap. The shell is detailed
 * before decimation and lit afterwards, including each actual pendant.
 */
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { BufferGeometry, BufferAttribute, Vector3, Ray, DoubleSide, Matrix4 } from "three";
import { disk, sky } from "./causeway-rays.mjs";

function profile(hull,theta,y) {
  const dx=Math.cos(theta),dz=Math.sin(theta),t=(282-y)/64;
  const cx=330.08-3.48*t,cz=-992.67+.87*t;
  const ray=new Ray(new Vector3(cx+dx*51,y,cz+dz*51),new Vector3(-dx,0,-dz));
  const r=hull.raycastFirst(ray,DoubleSide,0,51);
  return r ? 51-r.distance : 0;
}

const {max,min,floor,abs,sin,cos,sqrt} = Math;
const clamp = x=>min(1,max(0,x));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=x=>x*x*(3-2*x);
const step=(a,b,x)=>ease(clamp((x-a)/(b-a)));
function hash(i,j,k=0) {
  let x=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1274126177);
  x=Math.imul(x^(x>>>13),1274126177);
  return ((x^(x>>>16))>>>0)/4294967296;
}
function ridge(u,v,k) {
  const a=floor(u),b=floor(v),x=ease(u-a),y=ease(v-b);
  return 2*mix(mix(hash(a,b,k),hash(a+1,b,k),x),mix(hash(a,b+1,k),hash(a+1,b+1,k),x),y)-1;
}
// Broken ice fields. Each fracture drops to an unequal shoulder on either side.
function fracture(u,v,k) {
  let a=100,b=100,id;
  for(let j=floor(v)-1;j<=floor(v)+1;j++) for(let i=floor(u)-1;i<=floor(u)+1;i++) {
    const x=i+.09+.82*hash(i,j,k)-u, y=j+.07+.86*hash(i,j,k+7)-v;
    const d=x*x+y*y;
    if(d<a){b=a;a=d;id=hash(i,j,k+19);}
    else if(d<b)b=d;
  }
  return {gap:sqrt(b)-sqrt(a),value:id};
}
function surface(body,crown) {
  let position=[],index=[],frost=[];
  function point(x,y,z,w) {
    const i=position.length/3;
    // The lip of the meltwater fall cuts through the east face.
    if(y<282.1&&z>-1000.1&&z<-978.9&&x>355.9)x=355.86-(x-355.9)*.12;
    position.push(x,y,z);frost.push(w);return i;
  }
  const lobe=(x,d)=>Math.exp(-x*x/(d*d));
  // The last 22 columns roll into the rock behind the visible seam.
  const nx=232,ny=140;
  for(let j=0;j<=ny;j++) {
    for(let i=0;i<=nx;i++) {
      const t=j/ny,s=i/210;
      // More samples at the steep fore edge and on the cornice.
      const w=mix(-1.092,1.906,s+.078*sin(Math.PI*s));
      const u=w*33;
      const y0=218.5+73*min(1,t*1.054+.05*sin(t*Math.PI));
      const grain=ridge(u*.781,y0*.43,15),broad=ridge(u*.145,y0*.094,51);
      const knot=ridge(u*.295,y0*.246,95);
      const bend=u + broad*.71 + knot*.26 + grain*.13;
      const tier=y0-.15*u+.89*broad+.32*knot;
      const crevasse=fracture(.196*bend-.009*y0,tier*.043,92);
      const chip=fracture(.59*u+.18*knot+.017*y0,tier*.136+.17*broad,131);
      const gap=1-step(.00,.17,crevasse.gap);
      const fissure=1-step(.015,.24,chip.gap);
      const level=clamp((y0-219)/63), scale=.19+.81*step(218,242,y0);
      // Wrap across the bright ice in the source atlas. At the top this
      // reaches around the old lip. Below, stop short of the lava vein.
      const end=min(2.14,2.06+.098*step(254,265,y0)+.037*ridge(2.4,.27*y0,79)+.016*knot-.077*step(273,283,y0));
      const edge=step(0,.074,s)*(1-step(end-.134,end,w));
      const head=step(273,287,y0);
      const crest=1.75*broad+1.14*knot+1.03*grain+1.55*(crevasse.value-.43)-2.3*gap+.93*chip.value;
      const crownRise=head*(crest*1.22+2.6*lobe(u-35,7)-2.2*lobe(u-24,5)-2.6);

      const hang=(c,d,h,drop,k)=>{
        const slide = u +1.4*(broad+.23*knot)+k*(y0-h);
        const edge=1-step(.42,1.13,abs(slide-c)/d);
        return edge*drop*lobe(y0-h,drop*1.12);
      };
      const fringe=hang(36,6,277.2,3.7,.11)+hang(28.9,6,277,4,.03)
                  +hang(32.6,5.2,253,4.9,-.09)+hang(26,5.6,242,4.0,-.15)
                  +hang(44,5,247,6.1,.19)+hang(51,4,262,4.9,.13)
                  +hang(54,5,225,3.7,.3)+hang(25,4.1,234,4.8,.1)
                  +hang(-18,6.,262,9.4,.18)+hang(-9,7,242,10.3,.09);
      const scallop=lobe(y0-275,7)*(.84+1.88*ridge(u*.47,y0*.022,14));
      const y=y0+crownRise+(.13*grain+.76*broad+.26*knot)*scale-(fringe*.7+scallop)*(.89+.19*knot)
        -step(.951,1,t)*(12.2+1.34*knot);
      const theta=w+.008*knot+.012*broad+.003*grain;
      const h=(282-y)/64,cx=330.08-3.48*h,cz=-992.67+.87*h;
      const thrust=lobe(u-30,.8+.13*(291-y0))*lobe(y0-269,11);
      const mantle=mix(1.5,2.91,level)+1.31*broad+.35*knot+.15*grain;
      // Cast against the rock at each azimuth and trace the actual
      // outline of the ice cap where it rises above the rock.
      const base=profile(body,theta,min(277,max(y0,220)))||31*level+2;
      const capRadius=max(profile(crown,theta,282),35.5*step(1.66,1.86,theta));
      const front = 272.1+3.71*ridge(.103*u,0,37)+3.44*lobe(u-40,4.8)+2.4*ridge(.39*u,.1,143);
      const wall = step(front-4.4,front+1.6,y0+.8*knot+.67*broad);
      const r0=mix(base,max(base,capRadius-1.11*step(283,271,y0)),wall);
      const split=1.38*crevasse.value+.34*chip.value-2.15*gap-.39*fissure;
      const overhang=.91*lobe(y0+.73*broad-281,4.3)-1.53*lobe(y0-front+2.85,1.3);
      const lower=2.6*lobe(y0+.42*u-267,3)*lobe(u-34,21)-1.37*lobe(y0+.42*u-263,2);
      const distance=scale*(mantle+split+overhang+.83*lower+.31*thrust)+fringe*.07;
      const r=mix(base-1.8,r0+distance,edge*step(0,.043,t));
      const roll=step(.913,.977,t)*(9+1.87*knot)+step(.943,1,t)*(7.8+1.65*broad);
      // Frost splits the exposed cornice and breaks the underside
      // into shelves. Taller lobes turn downward under their weight.
      const buckle=.31+broad*.55+.49*grain;
      const toe=lobe(u-31,14)*(.91+.91*ridge(.18*u,y0*.29,9)+.59*grain)*(1.-step(231,244,y0));
      const shear=fracture(.36*u+.01*y0+.123*knot,.062*y0+.095*broad,773);
      const plane=step(259,269,y0)*step(22,33,r)*(.32*shear.value-1.26*(1.-step(.02,.25,shear.gap)));
      const socket=lobe(u-33,9)*lobe(y0-248,13)*(.34+1.25*ridge(.19*u,y0*.19,19)+1.52*ridge(.21*u,y0*.31,49));
      const knuckle=lobe(u-32,7)*lobe(y0-238,6)*(.43+max(-.11,1.7*knot+.57*grain));
      const depth=max(1,r-roll+toe+plane+socket+knuckle);
      const dent=ridge(.27*u+.086*depth,depth*.41,72)+.58*ridge(u*.71,depth*.65,32);
      const shelf=step(23,31,depth)*lobe(y0-front,3.24);
      const scallops=1.33*lobe(u-32,11)+.87*lobe(u-40,6);
      const nick=-(max(0,buckle)+.53*dent+.42)*shelf*scallops*1.7;
      const shatter=-(.45+max(0,dent))*.78*step(.69,1,t)*step(23,38,depth);
      const retreat=step(1.65,2.02,w)*step(271,285,y0);
      const serration=step(276,287,y0)*step(27,35,depth)*(.89+1.46*ridge(.78*u,.156*depth,41)+1.04*ridge(u*1.46,.5*depth,78)-2.74*fissure-.98*gap);
      const height=y+.99*nick-knuckle*.63-.67*abs(socket)+shatter-toe*.83-retreat*(5.86+2.21*broad+1.24*knot)+serration;
      const flake=clamp(.15+.17*level+.46*head+.15*knot+.16*grain-.38*gap-.14*fissure-.12*scallop);
      point(cx+cos(theta)*depth,height,cz+sin(theta)*depth,flake);
    }
  }
  const id=(i,j)=>i+(nx+1)*j;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    let a=id(i,j),b=a+1,c=id(i,j+1),d=c+1;
    if((i+j)&1)index.push(a,c,b,c,d,b);else index.push(a,c,d,a,d,b);
  }
  // Close into the island. Top returns meet the original glacier, the
  // side and underside turn deep inside the volcanic rock.
  let previous;
  for(let j=0;j<=ny;j++) {
    const t=j/ny,y=220+62*t;
    const center=point(327+6*t, y-3, -992, .5);
    if(j){
      const a=id(0,j-1),b=id(0,j),c=id(nx,j-1),d=id(nx,j);
      index.push(b,a,previous,center,b,previous,c,d,previous,d,center,previous);
    }
    if(j===0||j===ny)for(let i=0;i<nx;i++) {
      const a=id(i,j),b=id(i+1,j);
      if(j)index.push(a,center,b);else index.push(a,b,center);
    }
    previous=center;
  }
  return {position:Float32Array.from(position),index:Uint32Array.from(index),frost:Float32Array.from(frost)};
}
function simplify({position,index,frost},count){
  const [raw,err]=MeshoptSimplifier.simplifyWithAttributes(index,position,3,frost,1,[.007],null,count*3,.075,[]);
  const ix=clean(raw);
  console.log("simplified",ix.length/3,"triangles; estimated maximum deviation",err);
  const [remap,n]=MeshoptSimplifier.compactMesh(ix);
  const pos=new Float32Array(3*n), snow=new Float32Array(n);
  remap.forEach((j,i)=>{if(j<n){for(let k=0;k<3;k++)pos[3*j+k]=Math.round(position[3*i+k]*64)/64;snow[j]=frost[i];}});
  return {position:pos,index:ix,frost:snow};
}
function light({position,index,frost},surfaces,tree) {
  const geom=new BufferGeometry();
  geom.setAttribute("position",new BufferAttribute(position,3));
  geom.setIndex(new BufferAttribute(index,1));geom.computeVertexNormals();
  const solids=surfaces.slice();
  for(const i of index)solids.push(position[i*3],position[i*3+1],position[i*3+2]);
  const all=tree(solids),ray=new Ray(),t=new Vector3(),n=new Vector3(),b=new Vector3();
  const color=new Uint8Array(frost.length*4);
  for(let i=0;i<frost.length;i++) {
    n.fromBufferAttribute(geom.attributes.normal,i);
    t.set(0,1,0);if(abs(n.y)>.96)t.set(1,0,0);t.cross(n).normalize();b.crossVectors(n,t);
    ray.origin.fromArray(position,3*i).addScaledVector(n,.059);
    let ambient=0,sun=0;
    for(const d of sky) {
      const dir=ray.direction.copy(n).multiplyScalar(d.x).addScaledVector(t,d.y).addScaledVector(b,d.z);
      const hit=all.raycastFirst(ray,DoubleSide,.012,39);
      ambient+=(.74+.26*dir.y)*(hit?1-Math.exp(-hit.distance*.3):1);
    }
    for(const d of disk) {
      ray.direction.copy(d);
      if(!all.raycastFirst(ray,DoubleSide,.012,117))sun++;
    }
    color[i*4]=Math.round(255*ambient/sky.length);
    color[i*4+1]=Math.round(255*sun/disk.length*(.1+.9*max(0,n.dot(disk[0]))));
    // The first exit behind the surface establishes the path through the ice.
    // Small splinters and broken lips admit more blue light than the core.
    ray.direction.copy(n).negate();
    ray.origin.fromArray(position,3*i).addScaledVector(n,-.032);
    const exit=all.raycastFirst(ray,DoubleSide,.015,11);
    const scatter=exit ? Math.exp(-exit.distance*.54) : 0;
    color[i*4+2]=Math.round(255*frost[i]);
    color[i*4+3]=Math.round(63*scatter);
  }
  return {position,index,color};
}

// A fringe only where a notch in the ice actually faces down. Cast from the
// valley, then grow back into the nearest lip. One-sided melt makes the
// thinner splinters within each group shorter and more translucent.
function pendants({position,index,frost},tree,locked){
  const shell=[];
  for(const i of index)shell.push(position[3*i],position[3*i+1],position[3*i+2]);
  const ice=tree(shell);
  const pos=[...position],ix=[...index],flakes=[...frost];
  const ray=new Ray();
  ray.direction.set(0,1,0);
  let seed=8739,count=0;
  function dice(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const fronts=[
    [43,38.3,253,6,3.8],[47,39,251,7,6.3],[56,41,248,9,4.3],[65,39,247,7,2.7],
    [75,38,244,7,4.8],[91,36,246,9,2.3],[102,34,243,7,3.3],[-38,35,240,6,3.6],
    [48,30,228,7,3.7],[62,28,220,7,4.6],[70,26,224,6,2.6],[77,23,218,9,5.8],
    [56,19,215,6,4.7],[58,14,213,6,4.1],[48,9.5,210,5,3.8],[39,6.8,208,4,2.8],
    [49,34.2,247,4,3.75],[63,37,250,5,5.6],[52,37.4,251,5,3.9],
  ];
  for (const [az,r,start,total,drop] of fronts)for(let j=0;j<total;j++){
    const tilt=(j/total-.5)*5.2+(dice()-.5)*.6;
    const a=az*Math.PI/180+tilt/r;
    const rad=r+(dice()-.5)*3.4;
    const x=329.5+rad*cos(a),z=-992.3+rad*sin(a);
    ray.origin.set(x,start,z);
    const hit=ice.raycastFirst(ray,DoubleSide,.08,55);
    const l=drop*(.56+.92*dice())*(1-.15*abs(tilt));
    const w=.13+l*(.048+.113*dice());
    const dx=.22*(dice()-.5),dz=.19*(dice()-.5);
    const tone=.15+.34*dice();
    if(!hit||hit.face.normal.y>-.21)continue;
    const {a:ia,b:ib,c:ic}=hit.face;
    locked[index[ia]]=locked[index[ib]]=locked[index[ic]]=1;
    const y=hit.point.y;
    const ring=4;
    const id=pos.length/3;
    const push=(x,y,z,snow)=>{pos.push(Math.round(x*64)/64,Math.round(y*64)/64,Math.round(z*64)/64);flakes.push(snow);};
    for(let k=0;k<ring;k++){
      const f=a+6.283185307*k/ring;
      push(x+w*cos(f),y+.31+.65*w,z+w*sin(f),.24);
    }
    for(let k=0;k<ring;k++){
      const f=a+6.283185307*k/ring+.095;
      const h=l*(.36+.06*cos(f*2+a*31));
      push(x+w*.69*cos(f)+dx*h,y-h,z+.54*w*sin(f)+dz*h,tone);
    }
    push(x+l*dx,y-l,z+l*dz,.17);
    for(let k=0;k<ring;k++){
      const a=id+k,b=id+(k+1)%ring,c=a+ring,d=b+ring;
      ix.push(a,b,c,c,b,d,c,d,id+2*ring);
      if(k>0&&k+1<ring)ix.push(id,b,a);
    }
    count++;
  }
  console.log("Rooted pendants",count,"total",ix.length/3);
  return {position:Float32Array.from(pos),index:Uint32Array.from(ix),frost:Float32Array.from(flakes)};
}

// A collapse can leave a coincident pair of opposite triangles. Remove
// both before the visibility bake and check the result on both tiers.
function clean(index) {
  const faces=new Map();
  for (let i=0;i<index.length;i+=3) {
    const k=index.slice(i,i+3).sort().join();
    faces.set(k,faces.has(k)?-1:i);
  }
  const result=[],edges=new Map();
  for(const i of faces.values()) if(i>=0) {
    for(let k=0;k<3;k++) {
      const a=index[i+k],b=index[i+(k+1)%3],key=min(a,b)*65536+max(a,b);
      edges.set(key,(edges.get(key)??0)+(a<b?1:100));
      result.push(a);
    }
  }
  for(const code of edges.values())if(code!==101)throw Error("Unpaired glacier edge");
  return Uint32Array.from(result);
}

export function packGlacier(shells, tree) {
  const wall=simplify(surface(tree(shells.body),tree(shells.glacier)),8600);
  const locked=new Uint8Array(wall.frost.length);
  const shape=pendants(wall,tree,locked);
  const { position, index, color }=light(shape,[...shells.body,...shells.glacier,...shells.cone,...shells.lava],tree);
  // The second index buffer keeps the same radiance and the actual support
  // triangle beneath each icicle, even on a fresh load with Low selected.
  const [simple]=MeshoptSimplifier.simplifyWithAttributes(wall.index,wall.position,3,wall.frost,1,[.008],locked,2710*3,.09,[]);
  const low=clean(Uint32Array.from([...simple,...shape.index.subarray(wall.index.length)]));

  // Verify contact after quantisation. The same fourteen
  // triangles form each pendant on both tiers.
  const terrain = tree([...shells.body,...shells.glacier,...shells.cone]);
  const flow = tree(shells.lava);
  const frame = new Matrix4();
  const total = shape.index.length-wall.index.length;
  const face = new BufferGeometry();
  face.setAttribute("position",new BufferAttribute(position,3));
  for (const tier of [index,low]) {
    face.setIndex(new BufferAttribute(tier,1));
    if (flow.intersectsGeometry(face,frame)) throw Error("Blocked lava");
    const ledge = [];
    for (const i of tier.subarray(0,tier.length-total)) ledge.push(position[i*3],position[i*3+1],position[i*3+2]);
    const support = tree(ledge);
    face.setIndex(new BufferAttribute(tier.subarray(0,tier.length-total),1));
    if (!terrain.intersectsGeometry(face,frame)) throw Error("Missing shell contact");
    const stride=14*3;
    for (let j=tier.length-total;j<tier.length;j+=stride) {
      face.setIndex(new BufferAttribute(tier.subarray(j,j+stride),1));
      if (!support.intersectsGeometry(face,frame)) throw Error("Unrooted ice");
    }
  }
  const [order,n]=MeshoptEncoder.reorderMesh(index,true,true);
  const bytes=Buffer.alloc(n*8),seen=new Set();
  for (let j=0;j<order.length;j++) {
    const i=order[j];
    if(i>=n)continue;
    const [x,y,z]=position.subarray(3*j,3*j+3);
    const xyz=[(x-280)*64,(y-204)*64,(z+1048)*64];
    if(xyz.some(v=>!Number.isInteger(v)||v<0||v>8191)||seen.has(xyz.join()))throw Error("Resurvey glacier grid");
    if(x>=356&&x<=377&&y<=282&&y>=212&&z<=-979&&z>=-1000)throw Error("Meltwater channel blocked");
    seen.add(xyz.join());
    // Three 13 bit positions, 6 bits of transmission, 6 bits of
    // direct light, 6 bits of sky exposure, 7 bits of snow cover.
    const path=color[4*j+3],sun=Math.round(color[4*j+1]*63/255);
    bytes.writeUInt16LE(xyz[0]|((path&7)<<13),i*8);
    bytes.writeUInt16LE(xyz[1]|((path>>3)<<13),i*8+2);
    bytes.writeUInt16LE(xyz[2]|((sun&7)<<13),i*8+4);
    const sky=Math.round(color[4*j]*63/255),snow=Math.round(color[4*j+2]*127/255);
    bytes.writeUInt16LE((sun>>3)|(sky<<3)|(snow<<9),i*8+6);
  }
  const alternate=low.map(i=>order[i]);
  if(alternate.some(i=>i>=n))throw Error("Missing mobile corner");
  const pack=ix=>Buffer.from(MeshoptEncoder.encodeIndexBuffer(
    new Uint8Array(ix.buffer,ix.byteOffset,ix.byteLength),ix.length,4)).toString("base64");
  console.log("Ice",n,"vertices",index.length/3,"triangles",alternate.length/3,"on Low");
  return {
    vertices:n,points:Buffer.from(MeshoptEncoder.encodeVertexBufferLevel(bytes,n,8,3,1)).toString("base64"),
    high:{count:index.length,faces:pack(index)},low:{count:alternate.length,faces:pack(alternate)},
  };
}
