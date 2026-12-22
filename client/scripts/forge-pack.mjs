/**
 * Build a small glTF stream without invoking another scene exporter.
 * Positions are local coordinates in a per-piece isotropic box, leaving
 * the full range of a signed short for the individual inscriptions.
 * One meshopt job per buffer, even if there are eleven moving parts.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { MeshoptEncoder } from "meshoptimizer";

const extent = 32767;
function block(src) {
  const padded=Buffer.alloc((src.byteLength+3)&~3);
  padded.set(src);
  return padded;
}

/** position (xyz), data (two byte4 records), index (triangles), transform in extras. */
export async function writeCastings(path, parts) {
  await MeshoptEncoder.ready;
  const nodes=[], meshes=[], accessors=[];
  const count=parts.reduce((s,p)=>s+p.position.length/3,0);
  const elements=parts.reduce((s,p)=>s+p.index.length,0);
  const points=new Int16Array(count*4);
  const labels=new Uint8Array(count*4);
  const data=new Uint8Array(count*4);
  const triangles=new Uint16Array(elements);
  let firstVertex=0, firstFace=0;
  function accessor(body) {
    accessors.push(body);
    return accessors.length-1;
  }
  for (const part of parts) {
    const {name, position, index, extra, scale, origin, spin, record, info, labelsName, infoName}=part;
    const vertices=position.length/3;
    if (!Number.isInteger(vertices) || vertices>65535 || record.length!==vertices*4 ||
        info.length!==vertices*4 || index.length%3 || scale<=0) throw Error("Invalid "+name);
    const l=[extent,extent,extent], h=[-extent,-extent,-extent];
    for(let i=0;i<vertices;i++) {
      for(let k=0;k<3;k++) {
        const q=Math.round(position[i*3+k]*extent/scale);
        if(!Number.isFinite(q)||Math.abs(q)>extent) throw Error("Outside "+name);
        l[k]=Math.min(l[k],q);
        h[k]=Math.max(h[k],q);
        points[(firstVertex+i)*4+k]=q;
      }
    }
    labels.set(record,firstVertex*4);
    data.set(info,firstVertex*4);
    triangles.set(index,firstFace);
    const spec={type:"VEC4",count:vertices,normalized:true,componentType:5121,byteOffset:firstVertex*4};
    const attributes = {
      POSITION:accessor({bufferView:0,type:"VEC3",count:vertices,componentType:5122,normalized:true,byteOffset:firstVertex*8,min:l,max:h}),
      [labelsName]:accessor({...spec,bufferView:1}),
      [infoName]:accessor({...spec,bufferView:2}),
    };
    const indices=accessor({bufferView:3,type:"SCALAR",count:index.length,componentType:5123,byteOffset:firstFace*2});
    nodes.push({name,translation:origin,rotation:spin,scale:[scale,scale,scale],mesh:meshes.length,extras:extra});
    meshes.push({primitives:[{attributes,indices}]});
    firstVertex+=vertices;
    firstFace+=index.length;
  }

  const chunks=[], bufferViews=[];
  let offset=0, fallback=0;
  function channel(typed,stride,mode="ATTRIBUTES") {
    const count=typed.byteLength/stride;
    const packed=MeshoptEncoder.encodeGltfBuffer(
      new Uint8Array(typed.buffer,typed.byteOffset,typed.byteLength),count,stride,mode);
    const chunk=block(packed);
    const attrs=mode==="ATTRIBUTES";
    bufferViews.push({
      buffer:1,byteOffset:fallback,byteLength:typed.byteLength,byteStride:attrs?stride:undefined,
      target:attrs?34962:34963,
      extensions:{EXT_meshopt_compression:{buffer:0,byteOffset:offset,byteLength:packed.byteLength,byteStride:stride,count,mode}},
    });
    offset+=chunk.byteLength;
    fallback+=(typed.byteLength+3)&~3;
    chunks.push(chunk);
  }
  channel(points,8);
  channel(labels,4);
  channel(data,4);
  channel(triangles,2,"TRIANGLES");
  const extensions=["KHR_mesh_quantization","EXT_meshopt_compression"];
  const doc=JSON.stringify({
    asset:{version:"2.0",generator:"forge-pack"},
    scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,
    accessors,bufferViews,extensionsUsed:extensions,extensionsRequired:extensions,
    buffers:[{byteLength:offset},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}],
  });
  const text=Buffer.from(doc);
  const json=Buffer.alloc((text.byteLength+3)&~3,32);
  json.set(text);
  const header=Buffer.alloc(20), bin=Buffer.alloc(8);
  [0x46546c67,2,28+offset+json.length,json.length,0x4e4f534a].forEach((n,i)=>header.writeUInt32LE(n,i*4));
  bin.writeUInt32LE(offset,0);
  bin.writeUInt32LE(0x004e4942,4);
  const compressed=gzipSync(Buffer.concat([header,json,bin,...chunks]),{level:9});
  writeFileSync(path,compressed);
  console.log(count,"verts",elements/3,"faces",compressed.length,"bytes",createHash("sha256").update(compressed).digest("hex").slice(0,12));
}
