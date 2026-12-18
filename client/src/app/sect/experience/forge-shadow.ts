import {
  BufferAttribute, Color, DoubleSide, InstancedBufferGeometry, LinearMipmapLinearFilter,
  Matrix4, Mesh, OrthographicCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget,
  type Texture, type WebGLRenderer,
} from "three";
import { FORGE_DEPTH_FRAGMENT, FORGE_DEPTH_VERTEX, forgeMode, type ForgeMode } from "@/lib/sect/forge-shadow";
import type { LoadedSet } from "./assets";
import type { IdlePlan } from "./idle";

type Ring = IdlePlan["rigid"][number];
// Packed in the loading slices, never on the first visible frame. The
// arrays belong to this one residency, and until it draws nothing is
// allocated on the GPU.
const prepared = new WeakMap<Ring, InstancedBufferGeometry>();

export const ORBIT_VIEW = {
  tOrbit: { value: null as Texture | null },
  // X fades the pass. Y is the atlas size, zero for the original analytic
  // projection and -1 for the no-shadow control.
  uOrbit: { value: new Vector2() },
};

/**
 * Copy position and index alone, once per residency. All the overlapping
 * materials of one piece move as one rigid object. Its current world
 * transform relative to its original world transform fits in one matrix.
 * One instanced draw covers both light directions, independently of the
 * camera frustum. No edits to materials, static caster sets or pick meshes.
 */
export function* prepareForgeCaster(ring: Ring) {
  if (!ring.groups.length || ring.groups.length>12) return null;
  let count=0, elements=0;
  for (const { meshes } of ring.groups) {
    if (!meshes.length) return null;
    for (const { m } of meshes) {
      const g=m.geometry;
      if (!g.attributes.position) return null;
      count+=g.attributes.position.count;
      elements+=g.index?.count ?? g.attributes.position.count;
    }
  }
  const position=new Float32Array(count*3);
  const group=new Uint8Array(count);
  const index=count>65535 ? new Uint32Array(elements) : new Uint16Array(elements);
  const v=new Vector3();
  let start=0, edge=0;
  for (let j=0;j<ring.groups.length;j++) {
    const {meshes}=ring.groups[j];
    for (const {m,base} of meshes) {
      const g=m.geometry, p=g.attributes.position;
      group.fill(j,start,start+p.count);
      for (let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(base).toArray(position,(start+i)*3);
      }
      if (g.index) {
        for (let i=0;i<g.index.count;i++) index[edge++]=start+g.index.getX(i);
      } else {
        for (let i=0;i<p.count;i++) index[edge++]=start+i;
      }
      start+=p.count;
      yield;
    }
  }
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute("position",new BufferAttribute(position,3));
  geometry.setAttribute("groupIndex",new BufferAttribute(group,1));
  geometry.setIndex(new BufferAttribute(index,1));
  geometry.instanceCount=2;
  prepared.set(ring,geometry);
  return geometry;
}

export function forgeCaster(ring: Ring) {
  const geometry=prepared.get(ring);
  if (!geometry) return null;
  const inverse=ring.groups.map(g=>g.meshes[0].base.clone().invert());
  const motion=Array.from({length:12},()=>new Matrix4());
  const material=new ShaderMaterial({
    name:"sect.forge.shadow", vertexShader:FORGE_DEPTH_VERTEX, fragmentShader:FORGE_DEPTH_FRAGMENT,
    side:DoubleSide, toneMapped:false, uniforms:{uMotion:{value:motion}},
  });
  const caster=new Mesh(geometry,material);
  caster.matrixAutoUpdate=false;
  caster.frustumCulled=false;
  const scene=new Scene();
  scene.name="sect.artifacts";
  scene.add(caster);
  function place() {
    for (let i=0;i<ring.groups.length;i++) {
      motion[i].multiplyMatrices(ring.groups[i].meshes[0].m.matrixWorld,inverse[i]);
    }
  }
  return {ring,scene,place,motion,geometry,dispose() { material.dispose();geometry.dispose(); }};
}

export class ForgeShadow {
  readonly resolution: number;
  mode: ForgeMode;
  readonly camera = new OrthographicCamera();
  readonly clearColor = new Color();
  target?: WebGLRenderTarget;
  caster?: NonNullable<ReturnType<typeof forgeCaster>>;
  angle = Infinity;
  clock = Infinity;
  renders = 0;

  constructor(tier: "high" | "mid" | null) {
    this.resolution = tier==="high"?1024:512;
    this.mode = forgeMode(typeof window==="undefined"?"":window.location.search, !!tier);
  }

  update(gl: WebGLRenderer, sets: readonly LoadedSet[], frame: number) {
    const {tOrbit,uOrbit} = ORBIT_VIEW;
    const area = sets.find(s=>s.id==="forge" && !s.dropped && !s.freed);
    if (!area || this.mode!=="moving") {
      if (this.caster) this.dispose();
      uOrbit.value.set(0,this.mode==="disc"?0:-1);
      return;
    }
    uOrbit.value.set(0,-1);
    if (!area.ready || !area.drawn || frame<=234 || frame>=496) return;
    const ring=area.idle?.rigid.find(r=>r.name==="forge.ring");
    if (!ring) return;
    if (this.caster?.ring!==ring) {
      this.dispose();
      const caster=forgeCaster(ring);
      if (!caster) {
        uOrbit.value.y=0;
        return;
      }
      this.caster=caster;
      const n=this.resolution;
      this.target = new WebGLRenderTarget(n,n,{
        depthBuffer:true,stencilBuffer:false,generateMipmaps:true,minFilter:LinearMipmapLinearFilter,
      });
      this.target.texture.name="sect.forge.occlusion";
    }
    if (!this.target) return;
    if (this.angle!==ring.angle || this.clock!==ring.clock) {
      this.caster.place();
      const alpha=gl.getClearAlpha(), old=gl.getRenderTarget(), auto=gl.autoClear;
      gl.getClearColor(this.clearColor);
      try {
        gl.setRenderTarget(this.target);
        gl.autoClear=false;
        gl.setClearColor(0,0);
        gl.clear(true,true,false);
        gl.render(this.caster.scene,this.camera);
      } finally {
        gl.setRenderTarget(old);
        gl.setClearColor(this.clearColor,alpha);
        gl.autoClear=auto;
      }
      this.angle=ring.angle;
      this.clock=ring.clock;
      this.renders++;
    }
    tOrbit.value=this.target.texture;
    uOrbit.value.set(Math.min(1,(frame-234)/23,(496-frame)/24),this.resolution);
  }

  dispose() {
    if (this.target?.texture===ORBIT_VIEW.tOrbit.value) {
      ORBIT_VIEW.uOrbit.value.set(0,0);
      ORBIT_VIEW.tOrbit.value=null;
    }
    this.target?.dispose();
    this.target=undefined;
    this.caster?.dispose();
    this.caster=undefined;
    this.angle=Infinity;
    this.clock=Infinity;
  }
}
