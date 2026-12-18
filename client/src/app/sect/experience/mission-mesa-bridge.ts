import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from "three";
import { GAIN, StairBuilder, type Tint } from "@/lib/sect/causeway-stairs";
import { prepareBakedMaterial } from "./materials";
import { shelter } from "./mission-mesa-shelter";

// The lantern crossing runs from the Mission outlier to the high bluff
// in Arena. Distances are from the west pair of 700 mm square posts.
// The existing four iron rails part company with the ends of the 156
// treads by 300 mm. Keep those treads, their 74 bearers and the rail sag.
const west = { x:-343.03875, y:0, z:-433.90775, nx:.95437658, nz:.29860567 };
const length = 109.24776;
const cypress: Tint = [.346,.241,.143];
const timber: Tint = [.242,.144,.081];
const iron: Tint = [.093,.094,.099];
const bronze: Tint = [.331,.173,.061];
const stone: Tint = [.282,.251,.212];

// world._chain_bridge runs from east to west. Reverse its 0.6 m post
// offset and the 2.5 m flat ends from life.py. Sag is 4.5 m. The bottom
// iron is 0.25 m under the walk and the upper iron 1.35 m above it.
function rail(i: number) {
  const d = i * length / 54;
  const t = Math.max(0,Math.min(1,(d-.6-2.5)/(length-5)));
  return 178.452 + 11.189*t - 18*t*(1-t);
}

export function* mesaBridge() {
  if (typeof window !== "undefined" && /[?&]mesaBridge=0\b/.test(window.location?.search ?? "")) return;
  const b = new StairBuilder(3_720,false);

  // Four corners looking east. The top arris catches the sky, the bottom
  // edge is in the shade of the projecting boards. The key is on +u.
  function section(q: number, u: number, width: number, foot: number, top: number, tint: Tint, gain: number) {
    const a = u - width/2, z = u + width/2;
    b.vertex(west,q,foot,a,tint,.23*gain);
    b.vertex(west,q,foot,z,tint,.38*gain);
    b.vertex(west,q,top,z,tint,1.14*gain);
    b.vertex(west,q,top,a,tint,.72*gain);
  }
  function ends(i: number) {
    const j = b.count - 4;
    b.triangle(i,i+1,i+2);
    b.triangle(i,i+2,i+3);
    b.triangle(j,j+2,j+1);
    b.triangle(j,j+3,j+2);
  }
  function beam(q: number, u: number, y: number, depth: number, width: number, height: number,
    tint: Tint, gain = 1, rise = 0) {
    const i = b.count;
    section(q-depth/2,u,width,y-rise/2,y+height-rise/2,tint,1.12*gain);
    section(q+depth/2,u,width,y+rise/2,y+height+rise/2,tint,.82*gain);
    b.join(i,4,true);
    ends(i);
  }

  // Follow the loaded chain between each pair of sampled sections. Two
  // outer stringers bear the stepped floor while the darker centre fills
  // in the underside of the crossing even on the thin distant stand-in.
  for (const side of [-1,0,1]) {
    const start = b.count;
    for (let i=0; i<=54; i++) {
      const q = length*i/54;
      const y = rail(i);
      const weather = .91 + .107*Math.cos(5.09*i) + .052*Math.sin(2.46*i);
      const cover = i < 2 || i > 52 ? .57 : weather;
      if (side) section(q,1.135*side,.516,y-.372,y+.049,cypress,cover);
      else section(q,0,1.81,y-.248,y-.012,timber,.69*cover);
      if (i) b.join(b.count-8,4,true);
    }
    ends(start);
    yield;
  }

  // Through timbers carry the floor out to both lower chains. Each pair
  // of iron straps wraps the projecting ends and meets the two handrails.
  for (let i=1; i<54; i++) {
    const q = length*i/54;
    const y = rail(i);
    const shoe = i <= 2 || i >= 52;
    beam(q,0,y-.49,shoe ? .36 : .255,3.54,.494,timber,.93+.14*Math.sin(1.93*i));
    for (const side of [-1,1]) {
      beam(q,side*1.504,y-.516,shoe ? .267 : .179,.172,1.946,iron,.81);
      if (shoe) beam(q,side*1.504,y-.526,.39,.336,.238,bronze,.76);
    }
    if (i % 9 === 0) yield;
  }

  // Chain shoes straddle the post and enter the masonry beside the clear
  // walk. The east shoulder takes the steeper end of the sag. Give the
  // anchor a longer return there, below the pavilion's front columns.
  for (const east of [false,true]) {
    const q = east ? length : 0, y = rail(east ? 54 : 0);
    const direction = east ? 1 : -1, reach = east ? 1.987 : 1.64;
    if (east) beam(q+.42,0,y-2.45,2.34,4.05,2.1,stone,.62);
    beam(q,0,y-.565,1.024,4.082,.596,stone,.69);
    for (const side of [-1,1]) {
      const u = side*1.5;
      // The steepest joint turns onto the east landing 2.02 m before
      // the post. Brace that first projecting bearer back into the stone.
      if (east) beam(q-1.12,u,188.31,1.95,.443,.327,timber,.82,-1.79);
      else beam(1.135,u,177.445,1.88,.384,.31,timber,.76,1.09);
      // The proxy reduces a four-metre post to as little as one triangle.
      // A narrower core is hidden inside each full timber after streaming.
      beam(q,u,y-.21,.61,.61,3.923,timber,.69);
      beam(q,u,y-.147,.899,.886,.577,stone,.82);
      beam(q,u,y+1.174,.856,.854,.317,bronze);
      // Keep the upper collars below the two sightlines to the lamps.
      beam(q,u,y+2.672,.789,.79,.17,iron);
      beam(q,u,y+2.825,.755,.754,.168,bronze,.85);
      beam(q+direction*reach/2,u,y+.794,reach,.297,.287,iron,.94,-direction*1.188);
      beam(q+direction*reach,u,y-.18,.607,.632,.664,stone,.92);
    }
    yield;
  }
  if (typeof window === "undefined" || !/[?&]mesaShelter=0\b/.test(window.location?.search ?? "")) {
    yield* shelter(b,west,-6.4,true);
    yield* shelter(b,west,length+5.2,false);
  }
  const data = b.finish();
  if (!data) return;
  const g = new BufferGeometry();
  g.setIndex(new BufferAttribute(data.index,1));
  g.setAttribute("position",new BufferAttribute(data.position,3));
  g.setAttribute("color",new BufferAttribute(data.color,3,true));
  g.computeBoundingSphere();
  const material = new MeshBasicMaterial({name:"sect.bridge",vertexColors:true});
  material.color.setScalar(GAIN);
  prepareBakedMaterial(material);
  const mesh = new Mesh(g,material);
  mesh.name = "sect.causeway.mesaBridge";
  mesh.matrixAutoUpdate = false;
  return mesh;
}
