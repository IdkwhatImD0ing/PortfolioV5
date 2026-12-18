import { type DataTexture, Group, Mesh, MeshBasicMaterial, ShaderLib, Texture, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { getNoiseTexture, prepareBakedMaterial, SECT_PULL } from "../materials";
import { COURT_TREES } from "../library-trees";
import { pineTrees } from "../pine-trees";
import { centre } from "../scripture-plan";
import { GardenMesh } from "./garden-mesh";
import { gardenContact, seatGarden, studyPaving } from "./library-contact";
import { readingCourts } from "./library-courts";
import { joinLawn } from "./terrace";

function finish<T>(plan: Generator<void,T>) {
  let result = plan.next();
  while (!result.done) result = plan.next();
  return result.value;
}

function compile(mat: MeshBasicMaterial) {
  const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as WebGLRenderer);
  return shader;
}

describe("library reading garden light",()=>{
  it("keeps the five root contacts on the soil and the full crown shade identical on both tiers",()=>{
    const bare = finish(gardenContact([]));
    const full = [false,true].map(low=>{
      const marks = finish(pineTrees(true,false,low,[],[],[],()=>{}));
      return finish(gardenContact([],marks));
    });
    const {data,width,height} = full[0].image;
    if (!data || !bare.image.data) throw Error("Missing soil map");
    expect(data.every((v,i)=>v===full[1].image.data![i])).toBe(true);
    expect(data.every((v,i)=>i%4===3 || v===bare.image.data![i])).toBe(true);
    expect(bare.image.data.every((v,i)=>i%4!==3 || v===255)).toBe(true);
    const alpha = (x:number,z:number)=>{
      const u = Math.floor(width*((x-centre.x)/96+.5));
      const v = Math.floor(height*((z-centre.z)/96+.5));
      return data[4*(u+width*v)+3];
    };
    for (const [x,,z] of COURT_TREES) expect(alpha(x,z)).toBeLessThan(45);
    expect(alpha(centre.x,centre.z)).toBe(255);
    for (const t of [...full,bare]) t.dispose();
  });
  it("uses the original slab coordinates on the low tier without adding a sampler",()=>{
    const m = new MeshBasicMaterial({name:"baked.library_A0.detail.paving"});
    m.userData.detail = "paving";
    prepareBakedMaterial(m);
    const before = compile(m);
    studyPaving(m);
    const shader = compile(m);
    expect(shader.vertexShader).toContain("vSectUv1 = vec2( uv1.x, 1.0 - uv1.y )");
    expect(shader.fragmentShader).toContain("studyPaving(outgoingLight,vSectWorld)");
    expect(shader.fragmentShader).toContain("uniform sampler2D tWetNoise");
    expect(Object.keys(shader.uniforms)).toEqual(Object.keys(before.uniforms));
  });
  it.each([true,false])("keeps the existing pond noise, sampler count and lifetime (low %s)",low=>{
    const root = new Group(), stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    const mats = ["library_A0","library_A1","mirror_A0"].map(id=>{
      const mat = new MeshBasicMaterial({name:"baked."+id+".detail.ground"});
      mat.userData.detail = "ground";
      prepareBakedMaterial(mat);
      const m = new Mesh(undefined,mat);
      m.name = id.replace("_","baked")+"detailgroundc0";
      root.add(m);
      return mat;
    });
    joinLawn(root);
    const original = compile(mats[0]);
    const source = getNoiseTexture();
    expect(original.uniforms.tLotusSoil.value).toBe(source);
    finish(readingCourts(stone,leaves,low));
    finish(seatGarden(root,[stone,leaves].map((m,i)=>({
      mesh:finish(m.build("library",{value:0},low))!,start:0,end:m.count,sprigs:i===1,
    })),low));
    const shader = compile(mats[0]);
    expect(shader.fragmentShader.match(/uniform sampler2D\b/g)?.length).toBe(
      original.fragmentShader.match(/uniform sampler2D\b/g)?.length);
    expect(shader.fragmentShader).toContain("lotusMargin(outgoingLight,vSectWorld)");
    expect(shader.fragmentShader).toContain("gardenFloor(outgoingLight,vSectWorld)");
    expect(shader.uniforms.uBedDay).toBe(SECT_PULL.uSectPullAmount);
    expect(shader.fragmentShader).toContain("openSky = textureLod(tLotusSoil");
    expect(compile(mats[2]).fragmentShader).not.toContain("gardenFloor(");
    const map = shader.uniforms.tLotusSoil.value as DataTexture;
    expect(compile(mats[1]).uniforms.tLotusSoil.value).toBe(map);
    expect(map).not.toBe(source);
    for (const k of ["wrapS","wrapT","magFilter","minFilter","generateMipmaps"] as const) {
      expect(map[k]).toBe(source[k]);
    }
    const {width,height,data} = map.image;
    if (!data || !source.image.data) throw Error("Lost the CPU samples");
    expect([width,height]).toEqual([source.image.width,source.image.height]);
    let changed = 0, contact = 0, key = 0, outside = 0;
    for (let i=0; i<width*height; ++i) {
      if (data[i*4]!==source.image.data[i]) ++changed;
      const x = (i%width+.5)*64/width-32, z = (Math.floor(i/width)+.5)*64/height-20;
      const g = data[4*i+1], b = data[4*i+2];
      if (g>64) ++contact;
      if (b>64) ++key;
      if (Math.hypot(x,z)<9 || z>30) outside += g+b;
    }
    expect(changed).toBe(0);
    expect(contact).toBeGreaterThan(900);
    expect(key).toBeGreaterThan(800);
    expect(outside).toBe(0);
    let releases = 0;
    map.addEventListener("dispose",()=>++releases);
    mats[0].dispose();
    expect(releases).toBe(0);
    mats[1].dispose();
    expect(releases).toBe(1);
  });
});
