import { InstancedBufferAttribute, type Matrix4, type BufferGeometry } from "three";
import { brackets } from "./scripture-brackets";
import { frame } from "./scripture-frame";
import { sector, storeys } from "./scripture-plan";
import { rooms } from "./scripture-rooms";
import { hip, spire } from "./scripture-spire";
import { roofs } from "./scripture-tiles";
import { Timber } from "./scripture-timber";

export interface PavilionPiece {
  name: string;
  geometry: BufferGeometry;
  matrices: Matrix4[];
  offset: number;
}

/** Make just one octant of all seven storeys. The shared positions are
 * also the sample sites used by scripts/scripture-light.mjs. Interleave
 * yields with construction so the streaming slice can stop at any band. */
export function* pavilionGeometry(low: boolean) {
  const pieces: PavilionPiece[] = [];
  const sides = Array.from({length:8},(_,i)=>sector(i));
  let texels = 0;
  function add(name: string, w: Timber, matrices: Matrix4[]) {
    const geometry = w.finish();
    const offset = texels;
    const stamps = matrices.flatMap((_,i)=>[offset,i]);
    geometry.setAttribute("stamp",new InstancedBufferAttribute(Float32Array.from(stamps),2));
    texels += geometry.attributes.position.count;
    pieces.push({name,geometry,matrices,offset});
  }

  const hall = new Timber(low,low ? 25_500:46_000,low ? 15_500:33_900);
  for (const s of storeys) {
    frame(hall,s);
    yield;
    rooms(hall,s);
    yield;
  }
  add("timber",hall,sides);
  yield;

  const roof = new Timber(low,low ? 22_500:50_000,low ? 19_500:51_500);
  for (const s of storeys) {
    roofs(roof,s);
    yield;
    brackets(roof,s);
    hip(roof,s);
    yield;
  }
  add("skirt",roof,sides);
  yield;

  const crown = new Timber(low,low ? 2_200:6_700,low ? 3_600:10_500);
  spire(crown);
  add("finial",crown,[sides[0]]);
  return { pieces, texels };
}
