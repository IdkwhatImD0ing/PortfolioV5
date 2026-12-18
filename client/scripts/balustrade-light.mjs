/**
 * Rebuild the local sky, sun and second lamp visibility on the stone rails.
 * Requires the same extracted .ref files as causeway-light.mjs. Run with
 * node scripts/balustrade-light.mjs from client/. No browser or GPU.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DoubleSide, Ray, Vector3 } from "three";
import { disk, occluders, sky } from "./causeway-rays.mjs";
import { balustrades, dressedStones } from "../src/lib/sect/balustrade-layout.ts";

const scene = new URL("../public/sect/full/", import.meta.url);
const { rev } = JSON.parse(readFileSync(new URL("manifest.json", scene)));
const world = occluders();
const ray = new Ray();
const output = {};

function secondary({ dir, angleDeg }) {
  const n = new Vector3(...dir).normalize();
  const u = new Vector3(n.z, 0, -n.x).normalize();
  const v = new Vector3().crossVectors(n, u);
  return disk.map((_, i) => {
    const r = Math.sqrt(i/(disk.length-1)) * angleDeg * Math.PI / 360;
    const a = i*2.39996323;
    return n.clone().addScaledVector(u, r*Math.cos(a)).addScaledVector(v, r*Math.sin(a)).normalize();
  });
}

function access(directions, near = .59) {
  let visible = 0;
  for (const dir of directions) {
    ray.direction.copy(dir);
    // The .ref includes the superseded panel. The new model provides
    // its own local shade. Only integrate obstruction outside the bay.
    if (!world.raycastFirst(ray, DoubleSide, near, 210)) visible++;
  }
  return visible/directions.length;
}

// Marble landings at Mirror and Mission throw light up onto the rail.
// Approximate the return at each side of the bay independently. A missing
// floor (water, or the drop outside the terrace) returns no light.
function paving(id, stone, key) {
  const { x, y, z, dx, dz } = stone;
  if (id === "gate" || (id === "mirror" && y < 70)) return 0;
  function side(sign) {
    let total = 0;
    for (const offset of [.34,.58,.91,1.48]) {
      ray.origin.set(x - dz*offset*sign,y+.46,z + dx*offset*sign);
      ray.direction.set(0,-1,0);
      const floor = world.raycastFirst(ray, DoubleSide, .001, .56);
      if (!floor || Math.abs(floor.point.y-y)>.10 || Math.abs(floor.face.normal.y)<.95) continue;
      ray.origin.y = floor.point.y+.025;
      let ambient = 0;
      for (let i = 0; i < sky.length; i+=3) {
        const d = sky[i];
        ray.direction.set(d.z,d.x,d.y);
        const hit = world.raycastFirst(ray, DoubleSide, .012, 50);
        ambient += hit ? 1-Math.exp(-hit.distance/16) : 1;
      }
      total += .48*ambient*3/sky.length + .19*access(disk,.012) + .33*access(key,.012);
    }
    return Math.round(15*total/4);
  }
  return side(-1)+16*side(1);
}

function sample(stone, u, h, key) {
  const { x, y, z, dx, dz, width, scale } = stone;
  ray.origin.set(x + dx*u*width, y + scale*h, z + dz*u*width);
  let ambient = 0;
  for (const d of sky) {
    ray.direction.set(d.z, d.x, d.y);
    const hit = world.raycastFirst(ray, DoubleSide, .58, 50);
    ambient += hit ? 1-Math.exp(-hit.distance/16) : 1;
  }
  return Math.round(7*ambient/sky.length)*32 + Math.round(3*access(key))*8 + Math.round(7*access(disk));
}

for (const [id, plan] of Object.entries(balustrades)) {
  if (plan.high !== rev[id+".glb.gz"] || plan.low !== rev["low/"+id+".glb.gz"]) throw Error("Check "+id+" layout");
  const { light } = JSON.parse(readFileSync(new URL("live/"+id+"/index.json", scene)));
  const key = secondary(light.key);
  const { posts, panels } = dressedStones(plan);
  function encoded(stones, u, top) {
    const a = [];
    for (const stone of stones) {
      for (const h of [.16, top]) for (const v of [-u, u]) a.push(sample(stone,v,h,key));
    }
    return Buffer.from(a).toString("base64");
  }
  const floor = Buffer.from([...posts,...panels].map(stone => paving(id, stone, key)));
  output[id] = { posts: encoded(posts,.078,1.18), panels: encoded(panels,.83,.875), paving: floor.toString("base64") };
  console.log(id, posts.length, "posts,", panels.length, "panels");
}
writeFileSync(new URL("../src/lib/sect/balustrade-light.json", import.meta.url), JSON.stringify(output, null, 2)+"\n");
