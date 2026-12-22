import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { BufferAttribute, InstancedMesh, type Material, Mesh, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { addGateBay, gateJoineryMaterial } from "./gate-bay";
import { getGateBayGeometry } from "./gate-bay-geometry";
import { gateCollars } from "./gate-collars";
import { finishGateStock } from "./gate-finishing";
import { GATE_MEMBERS as g, GATE_OFFSETS as offset, GATE_ROWS, GATE_SITES } from "./gate-member-layout";
import { GATE_PANEL_HEIGHT, GATE_PANEL_WIDTH, gatePanelChart } from "./gate-panel-chart";
import { installGateScreens } from "./gate-screens";
import { joineryFixture } from "./joinery.fixture";
import { disposeObjects } from "./prepare";
import { addRoofCraft } from "./ridge";

describe("gate receiver addresses", () => {
  it.skipIf(statSync("public/sect/full/gate.glb.gz").size < 1024)(
    "matches the order, normals and placements in the fitted packet", async () => {
      const { root, parts } = await joineryFixture("", "gate", (name, count, node) =>
        name === "baked.craft.gate" || (node === "hotspot.gate" && [154593, 143320, 64034].includes(count)));
      const craft = parts.find(p => p.mesh.name === "baked.craft.gate")!.mesh.geometry;
      craft.setIndex(new BufferAttribute(craft.index!.array.subarray(8 * (2436 + 242 * 180)), 1));
      root.add(...gateCollars(false));
      addGateBay(root, false);
      const picks = parts.map(p=>p.mesh);
      addRoofCraft(root, false, picks);
      installGateScreens(root, false, picks);
      const addresses = [
        ["joinery", 0, g.bay, 1],
        ["collar.foot", offset.foot, g.foot, g.shafts],
        ["collar.neck", offset.neck, g.neck, g.shafts],
        ["dougong", offset.brackets, g.brackets, 1],
        ["corner.dougong", offset.corner, g.corner, g.turns],
        ["twin.dragons", offset.screen, g.screen, 2],
        ["lotus", offset.lotus, g.lotus, 2],
        ["landscape", offset.landscape, g.landscape, 1],
      ] as const;
      const digest = createHash("sha256");
      let next = 0;
      for (const [role, start, n, copies] of addresses) {
        const mesh = root.getObjectByName("gate." + role) as Mesh;
        const { position, normal, gateChart } = mesh.geometry.attributes;
        expect(start).toBe(next);
        expect([position.count,normal.count]).toEqual([n,n]);
        expect(mesh instanceof InstancedMesh ? mesh.count : 1).toBe(copies);
        digest.update(Int32Array.from(position.array, x => Math.round(x * 10000)));
        digest.update(Int32Array.from(normal.array, x => Math.round(x * (normal.normalized ? 1 : 32767))));
        digest.update(mesh.geometry.index!.array);
        if (mesh instanceof InstancedMesh) {
          digest.update(Int32Array.from(mesh.instanceMatrix.array, x => Math.round(x * 10000)));
          expect(gateChart).toBeUndefined();
          if (role.startsWith("collar")) for (let i=0; i<copies; i++) {
            expect(mesh.instanceMatrix.array[16*i+13]>44).toBe(role==="collar.neck");
          }
        } else if(role==="landscape") {
          digest.update(Int32Array.from(mesh.matrix.elements, x=>Math.round(x*10000)));
          expect(gateChart).toBeUndefined();
        } else {
          expect([gateChart.itemSize,gateChart.count,gateChart.normalized]).toEqual([2,n,true]);
          expect(gateChart.array.every(x=>role==="dougong" ? x===255 : x<65529)).toBe(true);
          digest.update(gateChart.array);
        }
        next += n * copies;
      }
      expect([next, GATE_SITES, GATE_ROWS]).toEqual([216184, 216184, 423]);
      // Regenerate the render packet and the fitted plates if this changes.
      expect(digest.digest("hex")).toBe("6ff41ed06f7978917419d5de82840f78ecc6d08f12a52347ad011811982f11ab");
      disposeObjects([root]);
    });

  it("fits every curved edge and loose strand to existing samples on the same surface", () => {
    const fine = getGateBayGeometry(false,undefined,finishGateStock);
    const plain = getGateBayGeometry(false);
    const uv = gatePanelChart(fine);
    const { bay, position, normal } = fine.attributes;
    expect(plain.attributes.position.count).toBe(g.bay);
    expect(position.count).toBeLessThan(65536);
    expect(Array.from(uv.array.subarray(0,g.bay*2))).toEqual(Array.from(gatePanelChart(plain).array));
    expect(fine.index!.array).toBeInstanceOf(Uint16Array);
    const a=new Vector3(), b=new Vector3(), c=new Vector3(), q=new Vector3();
    let bad=0, strands=0, mouldings=0, distance=0;
    for (let i=g.bay;i<position.count;i++) {
      const m=Math.round(uv.getX(i)*65535), n=Math.round(uv.getY(i)*65535);
      const t=bay.getX(i);
      if (!(t>=0 && t<=1 && m<g.bay && n<g.bay) ||
        bay.getZ(m)!==bay.getZ(i) || bay.getZ(n)!==bay.getZ(i)) bad++;
      a.fromBufferAttribute(position,i);
      b.fromBufferAttribute(position,m).lerp(c.fromBufferAttribute(position,n),t);
      distance=Math.max(distance,a.distanceTo(b));
      if (Math.abs(q.fromBufferAttribute(normal,i).length()-1)>.0001) bad++;
    }
    const ix=fine.index!.array;
    for (let i=0;i<ix.length;i+=3) {
      const x=ix[i],y=ix[i+1],z=ix[i+2];
      if (Math.max(x,y,z)<g.bay) continue;
      if (Math.min(x,y,z)<g.bay || Math.max(x,y,z)>=position.count) bad++;
      if (bay.getZ(x)===3) strands++;
      else mouldings++;
      a.fromBufferAttribute(position,x);
      b.fromBufferAttribute(position,y).sub(a);
      c.fromBufferAttribute(position,z).sub(a);
      if (!(b.cross(c).dot(q.fromBufferAttribute(normal,x).add(a.fromBufferAttribute(normal,y))
        .add(c.fromBufferAttribute(normal,z)))>0)) bad++;
    }
    expect(distance).toBeLessThan(.18);
    expect([bad,strands,mouldings]).toEqual([0,3360,1440]);
    for(const mesh of [fine,plain])mesh.dispose();
  });

  it("moves loose silk on the shared clock and keeps the shade and anchor still", () => {
    const time={value:1};
    const mat=gateJoineryMaterial(false,false,time);
    const shader={ ...ShaderLib.basic, uniforms:{} as Record<string,unknown> };
    mat.onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0], {} as WebGLRenderer);
    expect(shader.uniforms.uTasselTime).toBe(time);
    expect(shader.vertexShader).toContain("bay.z==3. && bay.y>2.22 && uTasselTime>.0");
    expect(shader.vertexShader).toContain("sectGust(position,t)");
    expect(shader.vertexShader.indexOf("transformed.xz+=reach")).toBeLessThan(shader.vertexShader.indexOf("#include <project_vertex>"));
    mat.dispose();
  });

  it.each([false, true])("leaves low quality without extra shader inputs, collar=%s", collar => {
    for (const low of [true, false]) {
      const mat = gateJoineryMaterial(low, collar);
      const shader = { ...ShaderLib.basic, uniforms: {} };
      mat.onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0], {} as WebGLRenderer);
      const compiled = shader.fragmentShader + shader.vertexShader;
      expect(compiled.includes("texelFetch(tGateMembers")).toBe(!low);
      expect(compiled.includes("textureLod(tGateBoards")).toBe(!low);
      expect(compiled.includes("vMemberAmbient")).toBe(!low);
      if (!low) {
        expect(compiled).toContain(collar ? offset.neck+"+"+g.neck : offset.corner+"+"+g.corner);
        expect(shader.uniforms).toHaveProperty("uGateMembers.value",0);
        expect(shader.uniforms).toHaveProperty("uGateBoards.value",0);
      }
      mat.dispose();
    }
  });

  it("matches the data texture dimensions, encoding and public fingerprints", () => {
    const source = readFileSync("src/app/sect/experience/gate-radiance.ts","utf8");
    for (const [name, width, height] of [
      ["members", g.width, GATE_ROWS * 4],
      ["panels", GATE_PANEL_WIDTH, GATE_PANEL_HEIGHT * 4],
      ["enamel", 320, 160],
      ["lacquer", (288 + 16) * 6, 960 * 4],
    ] as const) {
      const file = "gate-"+name+".webp";
      const data = readFileSync("public/sect/fx/"+file);
      const hash = createHash("sha256").update(data).digest("hex").slice(0,12);
      expect(source).toContain(file+"?v="+hash);
      const lossless = data.toString("ascii",12,16)==="VP8L";
      if (name==="members" || name==="enamel") expect(lossless).toBe(true);
      const size = data.readUInt32LE(21);
      const w = lossless ? 1+(size&16383) : data.readUInt16LE(26)&16383;
      const h = lossless ? 1+((size>>14)&16383) : data.readUInt16LE(28)&16383;
      expect([w,h]).toEqual([width,height]);
    }
  });
});
