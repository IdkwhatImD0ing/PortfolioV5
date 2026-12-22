import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, type Object3D } from "three";
import sites from "@/lib/sect/causeway-rims.json";
import { GAIN, RAIL, StairBuilder, type Tint } from "@/lib/sect/causeway-stairs";
import { finishRail } from "./causeway-rails";
import { prepareBakedMaterial, type DetailUniforms } from "./materials";

const { rims } = sites;
const stone: Tint = [.53,.513,.475];
const edge: Tint = [.224,.211,.175];
const curb: Tint = [.39,.392,.39];
const bronze: Tint = [.434,.295,.167];

/** Extend the floating flags to the front apron of Mission Hall. The area
 * axes below are the same as mission.py. Keep the seven star drums clear
 * beyond 38 m, and the full six metres between the terminating rail drums. */
export function* templeApproach(root: Object3D, revision?: string, detail?: DetailUniforms | null) {
  if (revision !== rims.mission.revision) return;
  const len = Math.hypot(115,140);
  const p = { x:-150, y:140, z:-625, nx:140/len, nz:-115/len };
  const b = new StairBuilder(2_300,!!detail);
  const course = (x:number, v:number, width:number, depth:number, h:number, foot:number,
    tint:Tint, strength:number, panel=-1) => {
    const bevel = Math.min(.028,width*.12,depth*.13,(h-foot)*.38);
    for (let step=0;step<3;step++) {
      const cut = step===2 ? bevel : 0;
      const gain = strength * (step===2 ? 1 : step===1 ? .72 : .37);
      const y = step===2 ? h : step===1 ? h-bevel*.78 : foot;
      for (let j=0;j<4;j++) {
        const u = x+(j===1||j===2 ? 1 : -1)*(width/2-cut);
        const z = v+(j<2 ? -1 : 1)*(depth/2-cut);
        const access=v>56.5||Math.abs(u)>3.4 ? 161 : 198;
        if (panel>=0) {
          // A thin scroll cast into the border of the walk. Unroll each
          // block along its long edge with an opposite turn on the return.
          const phase = (z-v)/depth+.5;
          b.vertex(p,u,y,z,tint,gain,z,-.478-(Math.abs(u)-3.024)*1.16,panel+phase,RAIL.inner,access);
        } else b.vertex(p,u,y,z,tint,gain);
      }
      if (step) b.join(b.count-8,4,true);
    }
    b.triangle(b.count-4,b.count-2,b.count-3);
    b.triangle(b.count-4,b.count-1,b.count-2);
  };

  // Wear down the two paths between the lanterns. The centre of the
  // original white slab is 80 mm above the paving on the other three sides.
  for (let row=0;row<=24;row++) {
    const z = 38.025 + row*.808;
    for (let j=-6;j<=6;j++) {
      const u = j*.455, wear = Math.exp(-3*(Math.abs(u)-1.14)**2);
      const height = .136-.018*wear-.009*Math.abs(u)+.005*Math.sin(8.33*z+12.19*u);
      const access = row===0 ? 165 : z>56 || j===-6 ? 193 : 234;
      const light = .94+.046*wear+.056*Math.cos(4.641*row+.32*j);
      b.vertex(p,u,height,z,stone,light,u,z,2+row,RAIL.tread,access);
    }
    if (row) b.join(b.count-26,13,false);
  }
  yield;

  for (const side of [-1,1]) {
    for (let i=0;i<10;i++) {
      const z=38.96+i*1.96;
      const age=.93+.073*Math.cos(7.27*i*side);
      course(side*3.026,z,.524,1.953,.134,.071,curb,age,i+1);
      course(side*2.743,z,.049,1.951,.126,.087,bronze,.81*age);
      course(side*3.4,z,.234,1.953,.124,-.03,edge,age);
      course(side*3.331,z,.044,1.949,.133,.114,bronze,age);
    }
    yield;
  }
  // Five stones in the visitor's sill and a longer course below. Stagger
  // the joints in the shade of the overhang. The top stays below the balls
  // at the ends of the railing.
  for (let i=0;i<5;i++) course((i-2)*1.112,57.717,1.109,.645,.142,.023,curb,1.04+.047*i);
  for (let i=0;i<12;i++) {
    const x=(i-5.5)*1.674;
    course(x,57.999,1.67,.266,-.037,-.259,curb,.86+.077*Math.cos(12.33*i));
    course(x,58.004,1.67,.184,-.222,-.306,edge,.71);
  }
  for (let i=0;i<11;i++) {
    course((i-5)*1.823,57.978,1.817,.167,-.292,-.986,curb,.59+.056*Math.sin(7.2*i));
  }
  for (const x of [-9.39,-3.15,3.15,9.39]) {
    course(x,57.868,.846,.725,-.273,-.942,edge,.84);
    course(x,57.943,.92,.646,-.04,-.278,curb,.94);
    course(x,57.902,.781,.682,-.235,-.319,bronze,.48);
  }
  yield;
  const data=b.finish();
  if (!data) return;
  const geometry=new BufferGeometry();
  geometry.setIndex(new BufferAttribute(data.index,1));
  geometry.setAttribute("position",new BufferAttribute(data.position,3));
  geometry.setAttribute("color",new BufferAttribute(data.color,3,true));
  if (data.metric) geometry.setAttribute("railMetric",new BufferAttribute(data.metric,4));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material = new MeshBasicMaterial({ name:"sect.bridge", vertexColors:true });
  material.color.setScalar(GAIN);
  prepareBakedMaterial(material);
  if (detail) finishRail(material,detail,"mission");
  const mesh = new Mesh(geometry,material);
  mesh.name="sect.causeway.apron";
  mesh.matrixAutoUpdate=false;
  root.add(mesh);
  return mesh;
}
