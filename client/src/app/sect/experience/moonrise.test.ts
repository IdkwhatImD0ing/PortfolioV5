import { BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, type MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import { bridgeTrim } from "./bridges";
import { createDetailUniforms, patchMaterial, SECT_PULL } from "./materials";
import { joineryFixture } from "./joinery.fixture";
import { isMeshPointer } from "./mesh-pack.fixture";
import { disposeObjects } from "./prepare";
import { addMoonrise } from "./moonrise";
import { banks, railReach, stairLamps } from "./moonrise-lights";

describe("climb to the moon",()=>{
  it("puts all 19 paper sources inside the lit bays and keeps light off the cell cuts",()=>{
    const lamps = stairLamps();
    expect(lamps).toHaveLength(19);
    const slots = new Set<number>();
    for (const {x,y,z,slot} of lamps) {
      expect(y).toBeGreaterThan(254);
      expect(y).toBeLessThan(320.01);
      const {start,length} = banks[slot<10 ? 0:1];
      for (const sign of [-1,1]) {
        const at = (-x-z-start+sign*Math.SQRT2*railReach)/length;
        expect(Math.floor(at)).toBe(slot%10);
      }
      slots.add(slot);
    }
    expect(slots.size).toBe(lamps.length);
    expect(slots.has(5)).toBe(false);
  });

  it.each([false,true])("lights the measured receiver without changing the landing on low=%s",async low=>{
    const detail = low ? null:createDetailUniforms(new Texture(),{time:{value:0},sunDir:new Vector3(),rockOctaves:1});
    const rail = bridgeTrim("abode",paths.abode.rev,false,detail)!;
    const root = new Group();
    root.add(rail);
    const key = rail.material.customProgramCacheKey();
    const roll = (signal?: AbortSignal)=>addMoonrise(root,"abode",low,{
      targets:new Map(), highlights:new Map(), budgetMs:signal ? 0:2000,
      pause:async()=>abort.abort(),signal,
    });
    const abort = new AbortController();
    if (low) {
      await roll(abort.signal);
      expect(abort.signal.aborted).toBe(true);
      expect(root.children).toHaveLength(1);
      expect(rail.material.customProgramCacheKey()).toBe(key);
    }
    await roll();
    await roll();
    expect(root.userData.moonrise).toBe(true);
    expect(rail.material.customProgramCacheKey()).toBe(key+"|climb");
    const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof rail.material.onBeforeCompile>[0];
    rail.material.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.uniforms.uClimbDay).toBe(SECT_PULL.uSectPullAmount);
    const lamp = shader.uniforms.uClimbLamp.value as Float32Array;
    expect(lamp.length).toBe(80);
    expect(shader.fragmentShader).toContain("climbLight(outgoingLight,vSectWorld)");
    if (!low) expect(shader.fragmentShader).toContain("railing(outgoingLight)");
    const {position,color} = rail.geometry.attributes;
    // Each real luminous shade straddles its computed emitter, on
    // both grades of the post. Empty pillar bands must not contribute.
    for (const {slot} of stairLamps()) {
      const hit = new Vector3().fromArray(lamp,slot*4);
      let points = 0;
      for (let i=0; i<position.count; i++) {
        if (color.getX(i)<.69 || Math.abs(position.getY(i)-hit.y)>.231) continue;
        if (Math.hypot(position.getX(i)-hit.x,position.getZ(i)-hit.z)<.343) points++;
      }
      expect(points).toBeGreaterThanOrEqual(8);
    }
    expect(root.children).toHaveLength(low ? 2:1);
    if (low) {
      const treads = root.children[1] as Mesh;
      expect(treads.material).toBe(rail.material);
      expect(treads.geometry.index!.count/3).toBeLessThan(29000);
      expect(treads.geometry.boundingBox!.max.y).toBeCloseTo(320,1);
    }
  });
});
describe.skipIf(isMeshPointer("full/summit") || isMeshPointer("full/low/summit"))("moon pavilion",()=>{
  it.each([false,true])("matches eight lamp and column axes and keeps the original picks, low=%s",async low=>{
    const { root,parts } = await joineryFixture(low?"low/":"","summit",name=>
      /^(baked\.summit_A0|baked\.craft\.summit$)/.test(name) && !name.includes("rock"));
    const targets = new Map<string,Mesh[]>();
    for (const {mesh} of parts) {
      const id = mesh.userData.hotspot;
      if (id) targets.set(id,[...(targets.get(id)??[]),mesh]);
    }
    const sites = targets.get("summit")!;
    const arch = targets.get("summit-arch")!;
    expect(sites).toHaveLength(6);
    expect(arch).toHaveLength(3);
    const uniform={value:.7};
    const opts={targets,highlights:new Map([["summit",{uniform}]]),budgetMs:1000};
    const abort = new AbortController();
    await addMoonrise(root,"summit",low,{...opts,signal:abort.signal,budgetMs:0,pause:async()=>abort.abort()});
    expect(abort.signal.aborted).toBe(true);
    expect(root.userData.moonrise).toBeUndefined();
    for (const site of sites) patchMaterial(site.material as MeshBasicMaterial,{
      lit:true,exposure:1,subject:"summit",highlight:uniform,
    });
    const keys = sites.map(m=>m.material as MeshBasicMaterial).map(m=>m.customProgramCacheKey());
    await addMoonrise(root,"summit",low,opts);
    await addMoonrise(root,"summit",low,opts);
    expect(root.userData.moonrise).toBe(true);
    expect(targets.get("summit")).toBe(sites);
    expect(targets.get("summit-arch")).toBe(arch);
    for(const {mesh,before} of parts) {
      const src = mesh.geometry.index!.array;
      expect(src.length===before.length && src.every((k,i)=>k===before[i])).toBe(true);
    }
    for (const [k,node] of sites.entries()) {
      const mat = node.material as MeshBasicMaterial;
      expect(mat.customProgramCacheKey()).toContain(keys[k]+"|moon-");
      const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.uniforms.uMoonDay).toBe(SECT_PULL.uSectPullAmount);
      expect(shader.fragmentShader).toContain("vec3 sheen =");
    }
    const row = root.getObjectByName("summit.cornice") as InstancedMesh;
    expect(row.count).toBe(8);
    expect(root.children.filter(m=>m.name===row.name)).toHaveLength(1);
    const p = new Vector3(), post = new Vector3(), lamp = new Vector3(), turn = new Matrix4();
    const body = parts.find(({mesh})=>mesh.material.name==="baked.craft.summit")!.mesh;
    body.updateMatrixWorld(true);
    const shade = body.geometry.attributes.position;
    for (let k=0;k<8;k++) {
      row.getMatrixAt(k,turn);
      const yaw = Math.PI/8;
      post.set(7*Math.sin(yaw),8.44,7*Math.cos(yaw)).applyMatrix4(turn);
      lamp.set(9.03*Math.sin(yaw),8.69,9.03*Math.cos(yaw)).applyMatrix4(turn);
      expect(post.distanceTo(lamp)).toBeCloseTo(Math.hypot(2.03,.25),4);
      let n=0;
      for(let i=0;i<shade.count;i++) {
        p.fromBufferAttribute(shade,i).applyMatrix4(body.matrixWorld);
        if(p.distanceToSquared(lamp)<.51*.51)n++;
      }
      expect(n).toBeGreaterThan(28);
    }
    const arc = root.getObjectByName("summit.clasps") as Mesh;
    const sill = root.getObjectByName("summit.course") as Mesh;
    expect(arc.geometry.index!.count/3).toBeLessThan(low ? 6300:16800);
    expect(sill.geometry.index!.count/3).toBeLessThan(low ? 6600:10000);
    for (const face of [arc,sill]) {
      expect(face.rotation.y).toBeCloseTo(Math.atan2(185,165));
      expect(face.position.toArray()).toEqual([0,320,-1500]);
      const paint = face.material as MeshBasicMaterial;
      const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof paint.onBeforeCompile>[0];
      paint.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.fragmentShader).toContain("vCove.x>2.5");
      expect(shader.uniforms.uMoonDay).toBe(SECT_PULL.uSectPullAmount);
    }
    for (const {geometry:g} of [row,arc,sill]) {
      const ids = g.index!.array;
      const {position,normal,inlay}=g.attributes;
      if (g===row.geometry) expect(ids.length*8/3).toBeLessThan(low ? 9100:27000);
      let bad=0;
      const a=p.clone(), b=p.clone(), area=p.clone();
      for (let i=0;i<ids.length;i+=3) {
        const x=ids[i], y=ids[i+1], z=ids[i+2];
        p.fromBufferAttribute(position,x);
        a.fromBufferAttribute(position,y).sub(p);
        b.fromBufferAttribute(position,z).sub(p);
        area.fromBufferAttribute(normal,x).add(p.fromBufferAttribute(normal,y)).add(p.fromBufferAttribute(normal,z));
        if (!(a.cross(b).dot(area)>0) || inlay.getZ(x)!==inlay.getZ(y) || inlay.getZ(x)!==inlay.getZ(z)) bad++;
      }
      expect(bad).toBe(0);
    }
    let closed=0;
    row.addEventListener("dispose",()=>closed++);
    disposeObjects([root]);
    expect(closed).toBe(1);
  });
});


describe.skipIf(isMeshPointer("full/backdrop"))("abode and summit on the horizon",()=>{
  const rev={
    "backdrop.glb.gz":"b9cf5644c6db8fb6",
    "abode.glb.gz":"0ccfc99cf150323e",
    "summit.glb.gz":"d962166b1073acd5",
  };
  async function backdrop() {
    const pack = await joineryFixture("","backdrop",(_material,_count,name)=>
      /^proxy(abodec[23]|summit(c[01]|glow))$/.test(name.replaceAll(".","")));
    const proxies = new Map<string,Mesh[]>();
    for (const {mesh} of pack.parts) {
      // GLTFLoader sanitises the node name on import.
      mesh.name = mesh.name.replaceAll(".","");
      const area = mesh.name.includes("summit") ? "summit":"abode";
      proxies.set(area,[...(proxies.get(area)??[]),mesh]);
    }
    const opts={targets:new Map(),highlights:new Map(),proxies,rev,budgetMs:2000};
    return {...pack,opts};
  }

  it.each([false,true])("preserves the terrain indices and the handoff groups on low=%s",async low=>{
    const { root,parts,opts }=await backdrop();
    expect(parts).toHaveLength(5);
    const abort=new AbortController();
    await addMoonrise(root,"global",low,{...opts,signal:abort.signal,budgetMs:0,pause:async()=>abort.abort()});
    await addMoonrise(root,"global",low,{...opts,rev:{...rev,"backdrop.glb.gz":"stale"}});
    expect(root.userData.moonrise).toBeUndefined();
    for (const {mesh,before} of parts) expect(mesh.geometry.index!.array.every((x,i)=>x===before[i])).toBe(true);
    // An independent terrain pass may mask a triangle before this cut.
    const summit=root.getObjectByName("proxysummitc0") as Mesh;
    const abode=root.getObjectByName("proxyabodec3") as Mesh;
    const colour=new BufferAttribute(new Uint8Array(abode.geometry.attributes.position.count*3).fill(201),3,true);
    abode.geometry.setAttribute("color",colour);
    colour.setXYZ(12478,.082,.084,.073);
    const dark=colour.getX(12478);
    summit.geometry.index!.array.fill(0,0,3);
    await addMoonrise(root,"global",low,opts);
    await addMoonrise(root,"global",low,opts);
    expect(colour.getX(12478)).toBe(dark);
    expect(colour.getX(11196)).toBeLessThan(.52);
    expect(colour.getX(17270)).toBeLessThan(.52);
    expect(colour.getX(11195)).toBeCloseTo(201/255,6);
    expect(colour.getX(17271)).toBeCloseTo(201/255,6);
    const models=["summit","abode"].map(name=>{
      const group = opts.proxies.get(name)!;
      const candidates=group.filter(m=>m.name==="moonrise.distant."+name);
      expect(candidates).toHaveLength(1);
      const m=candidates[0];
      expect(m.userData.proxyOf).toBe(name);
      expect(m.parent).toBe(root);
      expect(m.geometry.attributes.normal).toBeUndefined();
      expect(m.geometry.attributes.riser.count).toBe(m.geometry.attributes.position.count);
      const data = m.geometry.attributes.position.array;
      expect(data.every(Number.isFinite)).toBe(true);
      return m;
    });
    expect(models[0].material).toBe(models[1].material);
    expect(models.reduce((t,m)=>t+m.geometry.index!.count/3,0)).toBeLessThan(low ? 10600:14200);
    for (const {mesh,before} of parts) {
      const active=mesh.geometry.index!.array;
      expect(active.length).toBe(before.length);
      expect(active.every((x,i)=>x===before[i] || x===0)).toBe(true);
    }
    expect(Array.from(summit.geometry.index!.array.slice(0,3))).toEqual([0,0,0]);
    const lamp=root.getObjectByName("proxysummitglow") as Mesh;
    expect(lamp.geometry.drawRange.count).toBe(0);
    const paint=models[0].material as MeshBasicMaterial;
    const shader={...ShaderLib.basic,uniforms:{}} as Parameters<typeof paint.onBeforeCompile>[0];
    paint.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.uniforms.uRiserDay).toBe(SECT_PULL.uSectPullAmount);
    expect(shader.fragmentShader).toContain("smallArchitecture(vSectWorld,vColor.rgb)");
    disposeObjects([root]);
  });

  it("retains a complete earlier terrace if a single portal index changes",async()=>{
    const {root,parts,opts}=await backdrop();
    const glow=root.getObjectByName("proxysummitglow") as Mesh;
    glow.geometry.index!.array[3]+=1;
    await addMoonrise(root,"global",true,opts);
    expect(root.getObjectByName("moonrise.distant.abode")).toBeTruthy();
    expect(root.getObjectByName("moonrise.distant.summit")).toBeUndefined();
    for (const {mesh,before} of parts) {
      if (!mesh.name.startsWith("proxysummitc")) continue;
      expect(mesh.geometry.index!.array.every((x,i)=>x===before[i])).toBe(true);
    }
    disposeObjects([root]);
  });
});
