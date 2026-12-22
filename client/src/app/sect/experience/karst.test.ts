import { InstancedMesh, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it, vi } from "vitest";
import { jointRelief, karstRelief } from "@/lib/sect/karst";
import { gatePlums } from "./blossom";
import { pendantShape } from "./island-joints";
import { makeKarst } from "./karst";
import { createDetailUniforms } from "./materials";
import { ridgeGeometry } from "./ridges";

describe("the surrounding mountains", () => {
  it("draws the surveyed islet fractures inward and keeps the shrine sightline", () => {
    const fins = jointRelief();
    expect(fins).toEqual(jointRelief());
    const islets = fins.filter(p => p.pendant);
    expect(islets.length).toBeGreaterThan(120);
    expect(islets.every(p => p.spread < 0 && p.height > p.depth)).toBe(true);
    const shrine = fins.filter(p => Math.hypot(p.x-520,p.z+1050) < 74);
    expect(shrine.length).toBeGreaterThan(0);
    expect(shrine.every(p => p.y <= 272)).toBe(true);
  });

  it.each([false,true])("keeps the fractured island beds closed and lights every ledge on Low=%s", low=>{
    const g=pendantShape(low);
    const {position:p, normal:n}=g.attributes, ix=g.index!.array;
    const edge=new Map<number,number>();
    const a=new Vector3(), b=new Vector3(), c=new Vector3(), average=new Vector3();
    let reversed=0;
    for (let i=0;i<ix.length;i+=3) {
      average.set(0,0,0);
      for (let k=0;k<3;k++) {
        const u=ix[i+k], v=ix[i+(k+1)%3];
        const key=Math.min(u,v)*p.count+Math.max(u,v);
        edge.set(key,(edge.get(key)??0)+(u<v?1:-1));
        average.add(c.fromBufferAttribute(n,u));
      }
      a.fromBufferAttribute(p,ix[i]);
      b.fromBufferAttribute(p,ix[i+1]).sub(a);
      c.fromBufferAttribute(p,ix[i+2]).sub(a);
      if (!(b.cross(c).dot(average)>0)) reversed++;
    }
    expect(reversed).toBe(0);
    expect(edge.size).toBe(ix.length/2);
    expect(new Set(edge.values())).toEqual(new Set([0]));
    g.dispose();
  });

  it.each([false,true])("covers the exposed terrain seam in the gate turn, at a lower triangle count on Low=%s", low=>{
    const atlas=new Texture(), sun=new Vector3(-.944,.122,.307);
    const detail=low ? null : createDetailUniforms(atlas,{time:{value:0},sunDir:sun,rockOctaves:3});
    const baseline=makeKarst(sun,detail,atlas,false);
    const weathered=makeKarst(sun,detail,atlas,true);
    const models=[baseline,weathered].map(m=>m.group.children as Mesh[]);
    const triangles=models.map(meshes=>meshes.reduce((n,m)=>
      n+(m instanceof InstancedMesh ? m.count : 1)*m.geometry.index!.count/3,0));
    expect(models[1].length).toBe(models[0].length);
    expect(triangles[1]).toBeLessThan(triangles[0]);
    // Camera position at 116. Both pointed ends and the gap between
    // them fall within the same broken cell of gate.A1's ground chart.
    const eye=new Vector3(3.335,49.915,29.542);
    const stone=models[1].filter(m=>m instanceof InstancedMesh);
    for (const x of [249,255,260]) for (const y of [12,4,-4]) {
      const dir=new Vector3(x,y,10).sub(eye);
      const far=dir.length();
      const cast=new Raycaster(eye,dir.normalize(),far-36,far);
      expect(cast.intersectObjects(stone).length).toBeGreaterThan(0);
    }
    // Look a further twenty degrees across the east shoulder at 120.
    // Previously a shaft of light split this little island to the tip.
    eye.set(3.65,50.23,23.84);
    for (const z of [57,59,61]) for (const y of [29,33,37,40]) {
      const dir=new Vector3(242.33,y,z).sub(eye).normalize();
      expect(new Raycaster(eye,dir,200,260).intersectObjects(stone).length).toBeGreaterThan(0);
    }
    // At 124 the last exposed face of gate.A1.c3 was a needle under
    // the western grove. The new foot spans both sides of its tip.
    eye.set(3.461,50.92,17.97);
    for (const z of [43.4,44.22,45.1]) {
      const dir=new Vector3(-179.75,97.83,z).sub(eye);
      const far=dir.length();
      const cast=new Raycaster(eye,dir.normalize(),far-20,far);
      expect(cast.intersectObjects(stone).length).toBeGreaterThan(0);
    }
    baseline.dispose();
    weathered.dispose();
    atlas.dispose();
  });

  it.each([false,true])("keeps the mirror island's roots behind stone from both ends of the stair on Low=%s", low=>{
    const noise=new Texture(), sun=new Vector3(-.944,.122,.307);
    const detail=low ? null : createDetailUniforms(noise,{time:{value:0},sunDir:sun,rockOctaves:3});
    const model=makeKarst(sun,detail,null,true);
    // Termini of the old roots on mirror.A0, including the extremities
    // which are exposed against sky as the camera changes direction.
    const roots=[
      [-438.59,88,-207.54],[-436.53,91,-201.98],[-455.81,105,-153.34],
      [-460.77,55.8,-183.68],[-439.67,93,-161.74],[-332.61,123.1,-9.96],
    ];
    for (const eye of [new Vector3(-28.224,75.08,-35.66),new Vector3(-71.137,89.255,-127.763)]) {
      for (const p of roots) {
        const dir=new Vector3(...p).sub(eye);
        const far=dir.length();
        const cast=new Raycaster(eye,dir.normalize(),far-70,far);
        expect(cast.intersectObjects(model.group.children).length).toBeGreaterThan(0);
      }
    }
    model.dispose();
    noise.dispose();
  });

  it("leaves all the near terraces to the Blender packs", () => {
    const profiles = karstRelief();
    expect(profiles).toEqual(karstRelief());
    expect(profiles.length).toBeLessThan(450);
    expect(profiles.every(p => p.z < -150)).toBe(true);
    // At the library the flat-topped shrine is in the permanent backdrop.
    const far = profiles.filter(p => Math.hypot(p.x-520,p.z+1050) < 74);
    expect(far.length).toBeGreaterThan(28);
    expect(far.some(p => p.y > 290)).toBe(true);
    expect(far.some(p => p.y < 250)).toBe(true);
  });

  it("groups indexed faces into bounded sectors and leaves the borrowed atlas intact", () => {
    const atlas = new Texture();
    const release = vi.spyOn(atlas, "dispose");
    const model = makeKarst(new Vector3(0, 1, 0), null, atlas);
    const parts = model.group.children as Mesh[];
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.length).toBeLessThanOrEqual(16);
    let tris = 0;
    for (const m of parts) {
      const g = m.geometry;
      const vertices = g.getAttribute("position");
      expect(vertices.array.every(Number.isFinite)).toBe(true);
      expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
      if (m instanceof InstancedMesh) {
        expect(m.boundingSphere!.radius).toBeLessThan(1000);
        expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
        const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0];
        (m.material as MeshBasicMaterial).onBeforeCompile(shader, {} as WebGLRenderer);
        expect(shader.fragmentShader).not.toContain("#define KARST_SCAN");
        expect(shader.uniforms.uCliffScan).toBeUndefined();
        tris += m.count * g.index!.count / 3;
      } else {
        expect(g.getAttribute("uv").array.every((n) => n > 0 && n < 1)).toBe(true);
        tris += g.index!.count / 3;
      }
    }
    expect(tris).toBeLessThan(500000);
    model.dispose();
    expect(release).not.toHaveBeenCalled();
  });

  it("closes the three ranges with one 16-bit buffer and keeps the gullies below their crests", () => {
    const g = ridgeGeometry();
    const vertices = g.getAttribute("position");
    const shape = g.getAttribute("uv");
    const cuts = g.getAttribute("weathering");
    expect(cuts.count).toBe(vertices.count);
    expect(cuts.array.every(value => value >= 0 && value <= 1)).toBe(true);
    expect(g.getAttribute("normal").array.every(Number.isFinite)).toBe(true);
    expect(vertices.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(90000);
    const length = vertices.count / 3;
    let rows = 1;
    while (rows < length && shape.getY(rows - 1) < 1) rows++;
    expect(rows).toBeGreaterThan(4);
    let stride = rows;
    while (stride < length && shape.getY(stride) === 1) stride++;
    expect(stride).toBe(rows + 2);
    const indices = g.index!.array;
    for (let k = 0; k < 3; k++) {
      const end = indices.length / 3 * (k + 1);
      const seam = end - 6 * rows;
      for (let j = 0; j < rows - 2; j++) {
        expect(indices[seam + j * 6 + 1]).toBe(k * length + j);
        expect(indices[seam + j * 6 + 4]).toBe(k * length + j + 1);
      }
      // Four triangles split the last strip across two intermediate crowns.
      expect(indices[end - 2]).toBe(k * length + rows - 2);
      expect(indices[end - 1]).toBe(k * length + rows - 1);
    }
    let folded = 0;
    for (let i = 1; i < vertices.count; i++) {
      if (i % stride && i % stride < rows && vertices.getY(i) <= vertices.getY(i - 1)) folded++;
    }
    expect(folded).toBe(0);
    g.dispose();
  });

  it.each([true, false])("keeps both the blossoms and the wood outside the rails (low = %s)", (low) => {
    const mesh = gatePlums(low);
    const g = mesh.geometry, p = g.getAttribute("position");
    expect(g.getAttribute("uv").count).toBe(p.count);
    expect(g.getAttribute("color").count).toBe(p.count);
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(p.array.every((v, i) => i % 3 !== 0 || Math.abs(v) > 9.78)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(low ? 10000 : 20000);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(mesh.material.map!.generateMipmaps).toBe(true);
    mesh.material.map!.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
  });
});
